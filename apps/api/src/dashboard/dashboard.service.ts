import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../common/auth-user';
import { AnswerCacheService } from '../core/answer-cache.service';
import { DatabaseService } from '../database/database.service';
import { KnowledgeEventBus } from '../knowledge/knowledge-events';

@Injectable()
export class DashboardService {
  constructor(
    private readonly db: DatabaseService,
    private readonly cache: AnswerCacheService,
    private readonly events: KnowledgeEventBus,
  ) {}

  overview(user: AuthUser) {
    const count = (sql: string, ...params: string[]): number => {
      const row = this.db.get<{ total: number }>(sql, ...params);
      return Number(row?.total ?? 0);
    };
    const published = count("SELECT COUNT(*) AS total FROM documents WHERE status = 'published'");
    const drafts = count("SELECT COUNT(*) AS total FROM documents WHERE status = 'draft'");
    const myQuestions = count(
      `SELECT COUNT(*) AS total FROM messages m JOIN conversations c ON c.id = m.conversation_id
       WHERE c.user_id = ? AND m.role = 'user'`,
      user.id,
    );
    const totalQuestions = count("SELECT COUNT(*) AS total FROM messages WHERE role = 'user'");
    const answered = count("SELECT COUNT(*) AS total FROM messages WHERE role = 'assistant'");
    const conversations = count('SELECT COUNT(*) AS total FROM conversations');
    const myConversations = count('SELECT COUNT(*) AS total FROM conversations WHERE user_id = ?', user.id);
    const todayQuestions = count(
      "SELECT COUNT(*) AS total FROM messages WHERE role = 'user' AND date(created_at) = date('now', 'localtime')",
    );

    const trend = Array.from({ length: 7 }, (_, offset) => {
      const day = new Date();
      day.setHours(12, 0, 0, 0);
      day.setDate(day.getDate() - (6 - offset));
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      return {
        date: iso,
        label: ['日', '一', '二', '三', '四', '五', '六'][day.getDay()],
        questions: count(
          "SELECT COUNT(*) AS total FROM messages WHERE role = 'user' AND date(created_at) = ?",
          iso,
        ),
      };
    });

    const categoryRows = this.db.all<{ name: string; accent: string; total: number }>(
      `SELECT c.name, c.accent, COUNT(d.id) AS total FROM categories c
       LEFT JOIN documents d ON d.category_id = c.id AND d.status = 'published'
       GROUP BY c.id ORDER BY c.sort_order`,
    );
    const categoryDistribution = categoryRows.map((row) => ({
      name: row.name,
      accent: row.accent,
      count: Number(row.total),
    }));

    const citations = this.db.all<{ citations: string }>(
      "SELECT citations FROM messages WHERE role = 'assistant' AND citations <> '[]' ORDER BY created_at DESC LIMIT 200",
    );
    const docCounter = new Map<string, { documentId: string; title: string; count: number }>();
    for (const item of citations) {
      try {
        const parsed: unknown = JSON.parse(item.citations);
        if (!Array.isArray(parsed)) continue;
        for (const citation of parsed as { documentId?: string; documentTitle?: string }[]) {
          if (!citation.documentId || !citation.documentTitle) continue;
          const current = docCounter.get(citation.documentId) ?? {
            documentId: citation.documentId,
            title: citation.documentTitle,
            count: 0,
          };
          current.count += 1;
          docCounter.set(citation.documentId, current);
        }
      } catch {
        // Ignore a malformed historical citation snapshot.
      }
    }
    const topDocuments = [...docCounter.values()].sort((a, b) => b.count - a.count).slice(0, 4);

    const feedback = this.db.get<{ up: number; down: number }>(
      `SELECT SUM(CASE WHEN feedback = 'up' THEN 1 ELSE 0 END) AS up,
              SUM(CASE WHEN feedback = 'down' THEN 1 ELSE 0 END) AS down
       FROM messages WHERE role = 'assistant'`,
    );
    const up = Number(feedback?.up ?? 0);
    const down = Number(feedback?.down ?? 0);

    return {
      counts: {
        published,
        drafts,
        myQuestions,
        myConversations,
        totalQuestions,
        answered,
        conversations,
        todayQuestions,
      },
      satisfaction: {
        up,
        down,
        rate: up + down === 0 ? null : Math.round((up / (up + down)) * 100),
      },
      trend,
      categoryDistribution,
      topDocuments,
      recentAudit:
        user.role === 'admin'
          ? this.db.all<{ id: string; action: string; entity_id: string; detail: string; created_at: string }>(
              'SELECT id, action, entity_id, detail, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 6',
            )
          : [],
      runtime: {
        cache: this.cache.stats(),
        events: this.events.describe(),
      },
    };
  }
}
