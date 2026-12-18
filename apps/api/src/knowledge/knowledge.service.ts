import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../common/auth-user';
import { DatabaseService } from '../database/database.service';
import { collectSections } from './domain/section-iterator';
import { parseDocument } from './domain/section-parser';
import type { SectionNode } from './domain/section-composite';
import {
  CreateCategoryDto,
  CreateDocumentDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
} from './knowledge.dto';
import { KnowledgeEventBus } from './knowledge-events';

interface DocumentRow {
  id: string;
  title: string;
  category_id: string;
  summary: string;
  tags: string;
  status: 'draft' | 'published';
  owner_id: string;
  current_version: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  category_name: string;
  category_accent: string;
  owner_name: string;
  word_count: number;
  section_count: number;
}

interface VersionRow {
  id: string;
  document_id: string;
  version: number;
  content: string;
  word_count: number;
  change_note: string;
  created_by: string;
  created_at: string;
  author_name: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  categoryAccent: string;
  summary: string;
  tags: string[];
  status: 'draft' | 'published';
  ownerId: string;
  ownerName: string;
  version: number;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  sectionCount: number;
}

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly db: DatabaseService,
    private readonly events: KnowledgeEventBus,
  ) {}

  listCategories() {
    return this.db.all<{
      id: string;
      name: string;
      description: string;
      accent: string;
      documentCount: number;
      publishedCount: number;
    }>(
      `SELECT c.id, c.name, c.description, c.accent,
        COUNT(d.id) AS documentCount,
        SUM(CASE WHEN d.status = 'published' THEN 1 ELSE 0 END) AS publishedCount
       FROM categories c LEFT JOIN documents d ON d.category_id = c.id
       GROUP BY c.id ORDER BY c.sort_order, c.name`,
    ).map((row) => ({
      ...row,
      documentCount: Number(row.documentCount),
      publishedCount: Number(row.publishedCount ?? 0),
    }));
  }

  createCategory(dto: CreateCategoryDto) {
    const existing = this.db.get<{ id: string }>('SELECT id FROM categories WHERE name = ?', dto.name.trim());
    if (existing) throw new BadRequestException('已存在同名分类');
    const id = randomUUID();
    this.db.run(
      'INSERT INTO categories (id, name, description, accent, sort_order) VALUES (?, ?, ?, ?, ?)',
      id,
      dto.name.trim(),
      dto.description.trim(),
      dto.accent ?? '#356859',
      Date.now(),
    );
    return this.listCategories().find((item) => item.id === id);
  }

  listDocuments(query: ListDocumentsQueryDto, user: AuthUser): DocumentSummary[] {
    const where: string[] = [];
    const params: string[] = [];
    if (user.role !== 'admin') {
      where.push("d.status = 'published'");
    } else if (query.status) {
      where.push('d.status = ?');
      params.push(query.status);
    }
    if (query.categoryId) {
      where.push('d.category_id = ?');
      params.push(query.categoryId);
    }
    if (query.keyword?.trim()) {
      where.push('(d.title LIKE ? OR d.summary LIKE ? OR d.tags LIKE ?)');
      const term = `%${query.keyword.trim()}%`;
      params.push(term, term, term);
    }
    const rows = this.db.all<DocumentRow>(
      `SELECT d.*, c.name AS category_name, c.accent AS category_accent,
              u.name AS owner_name, COALESCE(v.word_count, 0) AS word_count,
              (SELECT COUNT(*) FROM document_sections s
               WHERE s.document_id = d.id AND s.version = d.current_version) AS section_count
       FROM documents d
       JOIN categories c ON c.id = d.category_id
       JOIN users u ON u.id = d.owner_id
       LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY d.updated_at DESC`,
      ...params,
    );
    return rows.map((row) => this.toSummary(row));
  }

  getDocument(id: string, user: AuthUser) {
    const row = this.baseQuery('WHERE d.id = ?', id);
    if (!row || (row.status !== 'published' && user.role !== 'admin')) {
      throw new NotFoundException('制度不存在，或尚未发布');
    }
    const version = this.db.get<VersionRow>(
      `SELECT v.*, u.name AS author_name FROM document_versions v
       JOIN users u ON u.id = v.created_by WHERE v.document_id = ? AND v.version = ?`,
      id,
      row.current_version,
    );
    return {
      ...this.toSummary(row),
      content: version?.content ?? '',
      canEdit: user.role === 'admin',
      versions: user.role === 'admin' ? this.listVersions(id) : [],
    };
  }

  listVersions(documentId: string) {
    return this.db
      .all<Omit<VersionRow, 'content'>>(
        `SELECT v.id, v.document_id, v.version, v.word_count, v.change_note,
                v.created_by, v.created_at, u.name AS author_name
         FROM document_versions v JOIN users u ON u.id = v.created_by
         WHERE v.document_id = ? ORDER BY v.version DESC`,
        documentId,
      )
      .map((row) => ({
        id: row.id,
        version: row.version,
        wordCount: Number(row.word_count),
        changeNote: row.change_note,
        authorName: row.author_name,
        createdAt: row.created_at,
      }));
  }

  getVersion(documentId: string, version: number) {
    const row = this.db.get<VersionRow>(
      `SELECT v.*, u.name AS author_name FROM document_versions v
       JOIN users u ON u.id = v.created_by WHERE v.document_id = ? AND v.version = ?`,
      documentId,
      version,
    );
    if (!row) throw new NotFoundException('该版本不存在');
    return {
      version: row.version,
      content: row.content,
      wordCount: Number(row.word_count),
      changeNote: row.change_note,
      authorName: row.author_name,
      createdAt: row.created_at,
    };
  }

  createDocument(dto: CreateDocumentDto, user: AuthUser) {
    this.requireCategory(dto.categoryId);
    const id = randomUUID();
    const now = new Date().toISOString();
    const { root } = parseDocument(dto.content, dto.title.trim());
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO documents (id, title, category_id, summary, tags, status, owner_id, current_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'draft', ?, 1, ?, ?)`,
        id,
        dto.title.trim(),
        dto.categoryId,
        dto.summary?.trim() ?? '',
        JSON.stringify(cleanTags(dto.tags)),
        user.id,
        now,
        now,
      );
      this.insertVersion(id, 1, dto.content, root, dto.changeNote ?? '创建制度初稿', user.id, now);
    });
    return this.getDocument(id, user);
  }

  updateDocument(id: string, dto: UpdateDocumentDto, user: AuthUser) {
    const existing = this.requireDocument(id);
    if (dto.categoryId) this.requireCategory(dto.categoryId);
    const current = this.db.get<{ content: string }>(
      'SELECT content FROM document_versions WHERE document_id = ? AND version = ?',
      id,
      existing.current_version,
    );
    const content = dto.content ?? current?.content ?? '';
    const title = dto.title?.trim() || existing.title;
    const version = existing.current_version + 1;
    const now = new Date().toISOString();
    const { root } = parseDocument(content, title);
    this.db.transaction(() => {
      this.db.run(
        `UPDATE documents SET title = ?, category_id = ?, summary = ?, tags = ?,
          current_version = ?, updated_at = ? WHERE id = ?`,
        title,
        dto.categoryId ?? existing.category_id,
        dto.summary === undefined ? existing.summary : dto.summary.trim(),
        dto.tags === undefined ? existing.tags : JSON.stringify(cleanTags(dto.tags)),
        version,
        now,
        id,
      );
      this.insertVersion(id, version, content, root, dto.changeNote ?? '更新制度内容', user.id, now);
    });
    if (existing.status === 'published') {
      this.events.publish({
        type: 'updated',
        documentId: id,
        title,
        actorId: user.id,
        version,
        occurredAt: now,
      });
    }
    return this.getDocument(id, user);
  }

  publishDocument(id: string, changeNote: string | undefined, user: AuthUser) {
    const existing = this.requireDocument(id);
    if (existing.status === 'published') return this.getDocument(id, user);
    const now = new Date().toISOString();
    this.db.transaction(() => {
      if (changeNote?.trim()) {
        this.db.run(
          'UPDATE document_versions SET change_note = ? WHERE document_id = ? AND version = ?',
          changeNote.trim(),
          id,
          existing.current_version,
        );
      }
      this.db.run(
        "UPDATE documents SET status = 'published', published_at = ?, updated_at = ? WHERE id = ?",
        now,
        now,
        id,
      );
    });
    this.events.publish({
      type: 'published',
      documentId: id,
      title: existing.title,
      actorId: user.id,
      version: existing.current_version,
      occurredAt: now,
    });
    return this.getDocument(id, user);
  }

  unpublishDocument(id: string, user: AuthUser) {
    const existing = this.requireDocument(id);
    if (existing.status !== 'published') throw new BadRequestException('该制度当前未发布');
    const now = new Date().toISOString();
    this.db.run("UPDATE documents SET status = 'draft', updated_at = ? WHERE id = ?", now, id);
    this.events.publish({
      type: 'unpublished',
      documentId: id,
      title: existing.title,
      actorId: user.id,
      version: existing.current_version,
      occurredAt: now,
    });
    return { id, status: 'draft' };
  }

  deleteDocument(id: string, user: AuthUser) {
    const existing = this.requireDocument(id);
    this.db.run('DELETE FROM documents WHERE id = ?', id);
    this.events.publish({
      type: 'deleted',
      documentId: id,
      title: existing.title,
      actorId: user.id,
      version: existing.current_version,
      occurredAt: new Date().toISOString(),
    });
    return { id, deleted: true };
  }

  private insertVersion(
    documentId: string,
    version: number,
    content: string,
    root: SectionNode,
    changeNote: string,
    userId: string,
    createdAt: string,
  ): void {
    const nodes = collectSections(root);
    this.db.run(
      `INSERT INTO document_versions (id, document_id, version, content, word_count, change_note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      documentId,
      version,
      content,
      root.getWordCount(),
      changeNote.slice(0, 200),
      userId,
      createdAt,
    );
    const idMap = new Map<SectionNode, string>();
    nodes.forEach((node, index) => {
      const sectionId = randomUUID();
      idMap.set(node, sectionId);
      const path: string[] = [];
      let cursor: SectionNode | null = node;
      while (cursor && cursor.level >= 2) {
        path.unshift(cursor.title);
        cursor = cursor.parent;
      }
      this.db.run(
        `INSERT INTO document_sections (id, document_id, version, parent_id, title, level, path, order_index, content, word_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        sectionId,
        documentId,
        version,
        node.parent && idMap.get(node.parent) ? idMap.get(node.parent)! : null,
        node.title,
        node.level,
        JSON.stringify(path),
        index,
        node.ownText,
        node.getWordCount(),
      );
    });
  }

  private requireDocument(id: string): DocumentRow {
    const row = this.baseQuery('WHERE d.id = ?', id);
    if (!row) throw new NotFoundException('制度不存在');
    return row;
  }

  private requireCategory(id: string): void {
    if (!this.db.get('SELECT id FROM categories WHERE id = ?', id)) {
      throw new BadRequestException('所选知识分类不存在');
    }
  }

  private baseQuery(whereClause: string, ...params: string[]): DocumentRow | undefined {
    return this.db.get<DocumentRow>(
      `SELECT d.*, c.name AS category_name, c.accent AS category_accent,
              u.name AS owner_name, COALESCE(v.word_count, 0) AS word_count,
              (SELECT COUNT(*) FROM document_sections s
               WHERE s.document_id = d.id AND s.version = d.current_version) AS section_count
       FROM documents d
       JOIN categories c ON c.id = d.category_id
       JOIN users u ON u.id = d.owner_id
       LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
       ${whereClause}`,
      ...params,
    );
  }

  private toSummary(row: DocumentRow): DocumentSummary {
    let tags: string[] = [];
    try {
      const parsed: unknown = JSON.parse(row.tags);
      if (Array.isArray(parsed)) tags = parsed.filter((tag): tag is string => typeof tag === 'string');
    } catch {
      tags = [];
    }
    return {
      id: row.id,
      title: row.title,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryAccent: row.category_accent,
      summary: row.summary,
      tags,
      status: row.status,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      version: Number(row.current_version),
      wordCount: Number(row.word_count),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      publishedAt: row.published_at,
      sectionCount: Number(row.section_count),
    };
  }
}

function cleanTags(tags?: string[]): string[] {
  if (!tags) return [];
  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 8);
}
