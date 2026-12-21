import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../common/auth-user';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from '../database/database.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { SEED_CATEGORIES, SEED_DOCUMENTS } from './seed-data';

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly knowledge: KnowledgeService,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.seedDemo) return;
    const existing = this.db.get<{ total: number }>('SELECT COUNT(*) AS total FROM users');
    if (Number(existing?.total ?? 0) > 0) return;

    const now = new Date().toISOString();
    const admin: AuthUser = {
      id: randomUUID(),
      email: 'admin@zhice.local',
      name: '知策管理员',
      role: 'admin',
    };
    const student: AuthUser = {
      id: randomUUID(),
      email: 'student@zhice.local',
      name: '林同学',
      role: 'member',
    };
    this.db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      admin.id,
      admin.email,
      admin.name,
      await hash('Zhice@2026', 10),
      'admin',
      now,
    );
    this.db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      student.id,
      student.email,
      student.name,
      await hash('Student@2026', 10),
      'member',
      now,
    );

    const categoryIds = new Map<string, string>();
    for (const category of SEED_CATEGORIES) {
      const id = randomUUID();
      categoryIds.set(category.name, id);
      this.db.run(
        'INSERT INTO categories (id, name, description, accent, sort_order) VALUES (?, ?, ?, ?, ?)',
        id,
        category.name,
        category.description,
        category.accent,
        category.sortOrder,
      );
    }

    for (const seed of SEED_DOCUMENTS) {
      const created = this.knowledge.createDocument(
        {
          title: seed.title,
          categoryId: categoryIds.get(seed.category)!,
          summary: seed.summary,
          tags: seed.tags,
          content: seed.content,
          changeNote: '初始化示例制度',
        },
        admin,
      );
      this.knowledge.publishDocument(created.id, '示例制度首次发布', admin);
    }
    this.logger.log(`Seeded ${SEED_DOCUMENTS.length} published documents and 2 demo accounts.`);
  }
}
