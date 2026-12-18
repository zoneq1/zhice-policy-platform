import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from '../database/database.service';
import { SectionNode, TextBlock } from '../knowledge/domain/section-composite';
import { DepthFirstSectionIterator } from '../knowledge/domain/section-iterator';

interface IndexedSection {
  id: string;
  documentId: string;
  docTitle: string;
  categoryId: string;
  categoryName: string;
  title: string;
  path: string[];
  content: string;
  wordCount: number;
  tokens: string[];
}

export interface SearchHit {
  sectionId: string;
  documentId: string;
  documentTitle: string;
  categoryId: string;
  categoryName: string;
  sectionTitle: string;
  path: string[];
  content: string;
  wordCount: number;
  score: number;
}

export interface SearchIndexStats {
  documents: number;
  sections: number;
  terms: number;
  lastIndexedAt: string | null;
}

interface SectionRow {
  id: string;
  document_id: string;
  parent_id: string | null;
  title: string;
  level: number;
  content: string;
  word_count: number;
  version: number;
}

interface PublishedDocumentRow {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  current_version: number;
}

/** 基于章节切的轻量倒排索引；不需要向量数据库，也不需要额外服务。 */
@Injectable()
export class SearchIndexService {
  private sections: IndexedSection[] = [];
  private inverted = new Map<string, Set<number>>();
  private lastIndexedAt: string | null = null;
  private documentCount = 0;

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {}

  ensureReady(): void {
    if (this.lastIndexedAt === null) this.rebuild();
  }

  rebuild(): void {
    const docs = this.db.all<PublishedDocumentRow>(
      `SELECT d.id, d.title, d.category_id, c.name AS category_name, d.current_version
       FROM documents d JOIN categories c ON c.id = d.category_id
       WHERE d.status = 'published' ORDER BY d.published_at DESC`,
    );

    const indexed: IndexedSection[] = [];
    for (const doc of docs) {
      const rows = this.db.all<SectionRow>(
        `SELECT id, document_id, parent_id, title, level, content, word_count, version
         FROM document_sections WHERE document_id = ? AND version = ? ORDER BY order_index`,
        doc.id,
        doc.current_version,
      );
      if (rows.length === 0) continue;

      // 重新组装 Composite 树，再通过 Iterator 读出每一个章节。
      // 这样索引器面对的是“可遍历的层级结构”，不直接读取扁平数组碰运气。
      const root = new SectionNode(doc.title, 1);
      const nodes = new Map<string, SectionNode>();
      for (const row of rows) {
        const node = new SectionNode(row.title, row.level);
        nodes.set(row.id, node);
        const parent = row.parent_id ? nodes.get(row.parent_id) : undefined;
        (parent ?? root).add(node);
        if (row.content) node.add(new TextBlock(row.content));
      }

      const iterator = new DepthFirstSectionIterator(root);
      while (iterator.hasNext()) {
        const node = iterator.next();
        const path: string[] = [];
        let cursor: SectionNode | null = node;
        while (cursor && cursor.level >= 2) {
          path.unshift(cursor.title);
          cursor = cursor.parent;
        }
        const content = node.ownText;
        const tokenSource = `${doc.title} ${path.join(' ')} ${content}`;
        indexed.push({
          id: rows.find((row) => nodes.get(row.id) === node)?.id ?? `${doc.id}:${indexed.length}`,
          documentId: doc.id,
          docTitle: doc.title,
          categoryId: doc.category_id,
          categoryName: doc.category_name,
          title: node.title,
          path,
          content,
          wordCount: node.getWordCount(),
          tokens: tokenize(tokenSource),
        });
      }
    }

    const inverted = new Map<string, Set<number>>();
    indexed.forEach((section, index) => {
      for (const token of new Set(section.tokens)) {
        const bucket = inverted.get(token) ?? new Set<number>();
        bucket.add(index);
        inverted.set(token, bucket);
      }
    });
    this.sections = indexed;
    this.inverted = inverted;
    this.documentCount = docs.length;
    this.lastIndexedAt = new Date().toISOString();
  }

  search(query: string, limit = this.config.qa.topK, categoryId?: string): SearchHit[] {
    this.ensureReady();
    const queryTokens = [...new Set(tokenize(query))];
    if (queryTokens.length === 0) return [];

    const candidates = new Set<number>();
    for (const token of queryTokens) {
      for (const index of this.inverted.get(token) ?? []) candidates.add(index);
    }

    const scored: SearchHit[] = [];
    const totalSections = Math.max(1, this.sections.length);
    for (const index of candidates) {
      const section = this.sections[index];
      if (categoryId && section.categoryId !== categoryId) continue;
      const titleText = `${section.docTitle} ${section.path.join(' ')}`.toLowerCase();
      const bodyText = section.content.toLowerCase();
      let score = 0;
      for (const token of queryTokens) {
        const titleHits = countOccurrences(titleText, token);
        const bodyHits = countOccurrences(bodyText, token);
        // 逆文档频率：越稀有的词越能区分制度；“管理”“学生”这类处处出现的词
        // 权重更低，避免问题里带上高频词就把无关制度顶进引用列表。
        const documentFrequency = this.inverted.get(token)?.size ?? 0;
        const inverseDocumentFrequency = Math.log(
          1 + (totalSections - documentFrequency + 0.5) / (documentFrequency + 0.5),
        );
        score += (Math.min(titleHits, 3) * 3 + Math.min(bodyHits, 5)) * inverseDocumentFrequency;
      }
      // 长章节做轻度降权，避免一个章节因为篇幅长而垄断全部引用。
      score /= 1 + Math.log10(Math.max(10, section.wordCount)) / 10;
      if (score <= 0) continue;
      scored.push({
        sectionId: section.id,
        documentId: section.documentId,
        documentTitle: section.docTitle,
        categoryId: section.categoryId,
        categoryName: section.categoryName,
        sectionTitle: section.title,
        path: section.path,
        content: section.content,
        wordCount: section.wordCount,
        score: Math.round(score * 10) / 10,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    if (scored.length === 0) return [];
    // 低于最佳命中 22% 的章节只是共享了常见词，作为引用会稀释证据。
    const minimumScore = scored[0].score * 0.22;
    return scored.filter((hit) => hit.score >= minimumScore).slice(0, limit);
  }

  stats(): SearchIndexStats {
    this.ensureReady();
    return {
      documents: this.documentCount,
      sections: this.sections.length,
      terms: this.inverted.size,
      lastIndexedAt: this.lastIndexedAt,
    };
  }
}

const STOP_TOKENS = new Set(['什么', '怎么', '如何', '可以', '是否', '请问', '一下', '这个', '那个', '以及']);

/** 中文按二元组切词，英文/数字按单词；适配无词典的轻量检索。 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const normalized = text.toLowerCase();
  for (const match of normalized.matchAll(/[\p{Script=Han}]+|[a-z0-9]+(?:[.-][a-z0-9]+)*/gu)) {
    const chunk = match[0];
    if (/^[a-z0-9]/.test(chunk)) {
      if (chunk.length >= 2) tokens.push(chunk);
      continue;
    }
    if (chunk.length === 1) {
      if (!STOP_TOKENS.has(chunk)) tokens.push(chunk);
      continue;
    }
    for (let index = 0; index < chunk.length - 1; index += 1) {
      const bigram = chunk.slice(index, index + 2);
      if (!STOP_TOKENS.has(bigram)) tokens.push(bigram);
    }
  }
  return tokens;
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const index = haystack.indexOf(needle, from);
    if (index === -1) return count;
    count += 1;
    from = index + Math.max(1, needle.length);
  }
}
