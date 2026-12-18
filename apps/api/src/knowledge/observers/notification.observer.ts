import { Injectable, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.service';
import { KnowledgeChangedEvent, KnowledgeEventBus, KnowledgeChangeType } from '../knowledge-events';

const COPY: Record<KnowledgeChangeType, { title: string; body: string }> = {
  published: { title: '新制度发布', body: '《{title}》已纳入知识库，现在可以在线检索与问答。' },
  updated: { title: '制度内容更新', body: '《{title}》已修订并重新发布，请留意最新要求。' },
  unpublished: { title: '制度暂时下架', body: '《{title}》已下架，涉及该制度的问答结果将不再引用它。' },
  deleted: { title: '制度已移除', body: '《{title}》已从知识库移除，历史引用可能不再有效。' },
};

@Injectable()
export class NotificationObserver implements OnModuleInit {
  constructor(
    private readonly events: KnowledgeEventBus,
    private readonly db: DatabaseService,
  ) {}

  onModuleInit(): void {
    for (const type of ['published', 'updated', 'unpublished', 'deleted'] as const) {
      this.events.subscribe(type, (event) => this.notify(event));
    }
  }

  private notify(event: KnowledgeChangedEvent): void {
    const copy = COPY[event.type];
    this.db.run(
      'INSERT INTO notifications (id, type, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      randomUUID(),
      event.type,
      copy.title,
      copy.body.replace('{title}', event.title),
      event.type === 'unpublished' || event.type === 'deleted' ? null : `/knowledge/${event.documentId}`,
      event.occurredAt,
    );
  }
}
