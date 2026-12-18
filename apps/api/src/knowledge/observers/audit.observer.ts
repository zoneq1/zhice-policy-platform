import { Injectable, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.service';
import { KnowledgeChangedEvent, KnowledgeEventBus, KnowledgeChangeType } from '../knowledge-events';

interface AuditAction {
  action: string;
  entityType: string;
}

const ACTIONS: Record<KnowledgeChangeType, AuditAction> = {
  published: { action: 'knowledge.published', entityType: 'document' },
  updated: { action: 'knowledge.updated', entityType: 'document' },
  unpublished: { action: 'knowledge.unpublished', entityType: 'document' },
  deleted: { action: 'knowledge.deleted', entityType: 'document' },
};

@Injectable()
export class AuditObserver implements OnModuleInit {
  constructor(
    private readonly events: KnowledgeEventBus,
    private readonly db: DatabaseService,
  ) {}

  onModuleInit(): void {
    for (const type of ['published', 'updated', 'unpublished', 'deleted'] as const) {
      this.events.subscribe(type, (event) => this.audit(event));
    }
  }

  private audit(event: KnowledgeChangedEvent): void {
    const { action, entityType } = ACTIONS[event.type];
    this.db.run(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      event.actorId,
      action,
      entityType,
      event.documentId,
      JSON.stringify({ title: event.title, version: event.version, source: 'KnowledgeEventBus' }),
      event.occurredAt,
    );
  }
}
