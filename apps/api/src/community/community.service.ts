import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

@Injectable()
export class CommunityService {
  constructor(private readonly db: DatabaseService) {}

  notifications() {
    const items = this.db
      .all<NotificationRow>('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 30')
      .map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        link: row.link,
        read: row.read_at !== null,
        createdAt: row.created_at,
      }));
    return { items, unreadCount: items.filter((item) => !item.read).length };
  }

  markRead(id: string) {
    const existing = this.db.get<{ id: string }>('SELECT id FROM notifications WHERE id = ?', id);
    if (!existing) throw new NotFoundException('通知不存在');
    this.db.run('UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE id = ?', new Date().toISOString(), id);
    return { id, read: true };
  }

  markAllRead() {
    const now = new Date().toISOString();
    const result = this.db.run('UPDATE notifications SET read_at = ? WHERE read_at IS NULL', now);
    return { updated: Number(result.changes) };
  }

  auditLogs() {
    return {
      items: this.db
        .all<{
          id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          detail: string;
          created_at: string;
          actor_name: string | null;
        }>(
          `SELECT a.id, a.action, a.entity_type, a.entity_id, a.detail, a.created_at, u.name AS actor_name
           FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
           ORDER BY a.created_at DESC LIMIT 50`,
        )
        .map((row) => {
          let detail: unknown = {};
          try {
            detail = JSON.parse(row.detail);
          } catch {
            detail = {};
          }
          return {
            id: row.id,
            action: row.action,
            entityType: row.entity_type,
            entityId: row.entity_id,
            detail,
            actorName: row.actor_name ?? '系统',
            createdAt: row.created_at,
          };
        }),
    };
  }

  logManual(action: string, actorId: string | null, entityId: string, detail: Record<string, unknown>): void {
    this.db.run(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail, created_at)
       VALUES (?, ?, ?, 'system', ?, ?, ?)`,
      randomUUID(),
      actorId,
      action,
      entityId,
      JSON.stringify(detail),
      new Date().toISOString(),
    );
  }
}
