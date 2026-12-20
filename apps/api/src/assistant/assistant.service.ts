import {
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { AuthUser } from '../common/auth-user';
import { AppConfigService } from '../config/app-config.service';
import { AnswerCacheService } from '../core/answer-cache.service';
import { RateLimiterService } from '../core/rate-limiter.service';
import { DatabaseService } from '../database/database.service';
import { SearchIndexService, type SearchHit } from '../search/search-index.service';
import {
  LlmGatewayCreator,
  LocalGatewayCreator,
} from './answering/answer-gateway.creator';
import { GuardedAnswerGatewayProxy } from './answering/guarded-answer-gateway.proxy';
import { LocalExtractiveGateway } from './answering/local.gateway';
import { NO_CONTEXT_ANSWER } from './answering/prompt-builder';
import type { LlmMessage } from './answering/types';
import { AskDto, FeedbackDto } from './assistant.dto';

type Mode = 'local' | 'llm';

interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: string;
  provider: string | null;
  mode: string | null;
  latency_ms: number | null;
  feedback: 'up' | 'down' | null;
  feedback_note: string | null;
  created_at: string;
}

export interface Citation {
  index: number;
  sectionId: string;
  documentId: string;
  documentTitle: string;
  sectionTitle: string;
  categoryName: string;
  path: string[];
  excerpt: string;
  score: number;
}

export type AskEvent =
  | {
      type: 'start';
      conversationId: string;
      conversationTitle: string;
      userMessage: PublicMessage;
      citations: Citation[];
      mode: Mode;
      provider: string;
    }
  | { type: 'meta'; provider: string; cached: boolean; fallback?: boolean; message?: string }
  | { type: 'delta'; text: string }
  | { type: 'reset'; message: string }
  | { type: 'done'; message: PublicMessage; cached: boolean; fallback: boolean; latencyMs: number }
  | { type: 'error'; message: string };

export interface PublicMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  provider: string | null;
  mode: string | null;
  latencyMs: number | null;
  feedback: 'up' | 'down' | null;
  feedbackNote: string | null;
  createdAt: string;
}

@Injectable()
export class AssistantService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
    private readonly search: SearchIndexService,
    private readonly cache: AnswerCacheService,
    private readonly limiter: RateLimiterService,
    private readonly localCreator: LocalGatewayCreator,
    private readonly llmCreator: LlmGatewayCreator,
    private readonly localGateway: LocalExtractiveGateway,
  ) {}

  status() {
    return {
      configured: this.config.llm.configured,
      mode: this.config.llm.configured ? 'llm' : 'local',
      model: this.config.llm.configured ? this.config.llm.model : this.localGateway.name,
      baseUrl: this.config.llm.configured ? this.config.llm.baseUrl : null,
      topK: this.config.qa.topK,
      rateLimitPerMinute: this.config.qa.rateLimitPerMinute,
      cacheTtlSeconds: Math.round(this.config.qa.cacheTtlMs / 1000),
    };
  }

  listConversations(user: AuthUser) {
    const rows = this.db.all<ConversationRow & { message_count: number; last_message: string | null }>(
      `SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
        (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message
       FROM conversations c WHERE c.user_id = ? ORDER BY c.updated_at DESC`,
      user.id,
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      messageCount: Number(row.message_count),
      lastMessage: row.last_message ? row.last_message.slice(0, 90) : '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  getConversation(id: string, user: AuthUser) {
    const conversation = this.requireConversation(id, user.id);
    const messages = this.db
      .all<MessageRow>(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC',
        id,
      )
      .map((row) => this.toPublicMessage(row));
    return {
      conversation: {
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.created_at,
        updatedAt: conversation.updated_at,
      },
      messages,
    };
  }

  deleteConversation(id: string, user: AuthUser): { id: string; deleted: boolean } {
    this.requireConversation(id, user.id);
    this.db.run('DELETE FROM conversations WHERE id = ? AND user_id = ?', id, user.id);
    return { id, deleted: true };
  }

  setFeedback(messageId: string, dto: FeedbackDto, user: AuthUser): PublicMessage {
    const row = this.db.get<MessageRow>(
      `SELECT m.* FROM messages m JOIN conversations c ON c.id = m.conversation_id
       WHERE m.id = ? AND c.user_id = ? AND m.role = 'assistant'`,
      messageId,
      user.id,
    );
    if (!row) throw new NotFoundException('回答不存在或无权评价');
    this.db.run(
      'UPDATE messages SET feedback = ?, feedback_note = ? WHERE id = ?',
      dto.value,
      dto.value ? (dto.note?.trim() || null) : null,
      messageId,
    );
    return this.toPublicMessage({
      ...row,
      feedback: dto.value,
      feedback_note: dto.value ? (dto.note?.trim() || null) : null,
    });
  }

  async *streamAnswer(user: AuthUser, dto: AskDto): AsyncGenerator<AskEvent> {
    const question = dto.question.trim();
    let conversation: ConversationRow;
    if (dto.conversationId) {
      conversation = this.requireConversation(dto.conversationId, user.id);
    } else {
      conversation = {
        id: randomUUID(),
        user_id: user.id,
        title: question.length > 26 ? `${question.slice(0, 26)}…` : question,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      this.db.run(
        'INSERT INTO conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        conversation.id,
        conversation.user_id,
        conversation.title,
        conversation.created_at,
        conversation.updated_at,
      );
    }

    const historyRows = this.db
      .all<MessageRow>(
        `SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 6`,
        conversation.id,
      )
      .reverse();
    const history: LlmMessage[] = historyRows
      .filter((row) => row.role === 'user' || row.role === 'assistant')
      .map((row) => ({ role: row.role, content: row.content }));

    const userMessage: PublicMessage = {
      id: randomUUID(),
      conversationId: conversation.id,
      role: 'user',
      content: question,
      citations: [],
      provider: null,
      mode: null,
      latencyMs: null,
      feedback: null,
      feedbackNote: null,
      createdAt: new Date().toISOString(),
    };
    this.db.run(
      `INSERT INTO messages (id, conversation_id, role, content, citations, created_at)
       VALUES (?, ?, 'user', ?, '[]', ?)`,
      userMessage.id,
      conversation.id,
      question,
      userMessage.createdAt,
    );
    this.db.run(
      'UPDATE conversations SET updated_at = ?, title = ? WHERE id = ?',
      userMessage.createdAt,
      conversation.title,
      conversation.id,
    );

    const hits = this.search.search(question, this.config.qa.topK, dto.categoryId);
    const citations: Citation[] = hits.map((hit: SearchHit, index) => ({
      index: index + 1,
      sectionId: hit.sectionId,
      documentId: hit.documentId,
      documentTitle: hit.documentTitle,
      sectionTitle: hit.sectionTitle,
      categoryName: hit.categoryName,
      path: hit.path,
      excerpt: hit.content.length > 320 ? `${hit.content.slice(0, 318)}…` : hit.content,
      score: hit.score,
    }));
    const primaryMode: Mode = this.config.llm.configured ? 'llm' : 'local';
    const primary =
      primaryMode === 'llm' ? this.llmCreator.createGateway() : this.localCreator.createGateway();
    const cacheKey = createHash('sha256')
      .update(JSON.stringify({ question: question.replace(/\s+/g, ' '), history, citations: citations.map((c) => c.sectionId) }))
      .digest('hex');
    const proxy = new GuardedAnswerGatewayProxy(primary, this.localGateway, this.cache, this.limiter, this.db, {
      userId: user.id,
      conversationId: conversation.id,
    });
    const messages: LlmMessage[] = [...history, { role: 'user', content: question }];
    const startedAt = Date.now();

    yield {
      type: 'start',
      conversationId: conversation.id,
      conversationTitle: conversation.title,
      userMessage,
      citations,
      mode: primaryMode,
      provider: primary.name,
    };

    let text = '';
    let provider = primary.name;
    let cached = false;
    let fallback = false;
    try {
      for await (const event of proxy.stream({
        question,
        messages,
        citations: hits,
        userId: user.id,
        conversationId: conversation.id,
        cacheKey,
      })) {
        if (event.type === 'meta') {
          provider = event.provider;
          cached = event.cached;
          fallback = event.fallback ?? fallback;
          yield event;
        } else if (event.type === 'delta') {
          text += event.text;
          yield event;
        } else {
          text = '';
          yield event;
        }
      }
    } catch (error) {
      let message = '回答生成失败，请稍后重试';
      if (error instanceof HttpException) {
        const response = error.getResponse();
        if (typeof response === 'string') message = response;
        else if (response && typeof response === 'object' && 'message' in response) {
          const raw = (response as { message?: unknown }).message;
          if (typeof raw === 'string') message = raw;
        }
      }
      yield { type: 'error', message };
      return;
    }

    if (!text.trim()) {
      text = NO_CONTEXT_ANSWER;
      yield { type: 'delta', text };
    }
    const latencyMs = Date.now() - startedAt;
    const now = new Date().toISOString();
    const assistantMessage: PublicMessage = {
      id: randomUUID(),
      conversationId: conversation.id,
      role: 'assistant',
      content: text,
      citations,
      provider,
      mode: fallback ? 'local' : primaryMode,
      latencyMs,
      feedback: null,
      feedbackNote: null,
      createdAt: now,
    };
    this.db.run(
      `INSERT INTO messages (id, conversation_id, role, content, citations, provider, mode, latency_ms, created_at)
       VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?, ?)`,
      assistantMessage.id,
      conversation.id,
      assistantMessage.content,
      JSON.stringify(citations),
      assistantMessage.provider,
      assistantMessage.mode,
      latencyMs,
      now,
    );
    this.db.run('UPDATE conversations SET updated_at = ? WHERE id = ?', now, conversation.id);
    yield { type: 'done', message: assistantMessage, cached, fallback, latencyMs };
  }

  private requireConversation(id: string, userId: string): ConversationRow {
    const row = this.db.get<ConversationRow>(
      'SELECT * FROM conversations WHERE id = ? AND user_id = ?',
      id,
      userId,
    );
    if (!row) throw new NotFoundException('对话不存在或无权访问');
    return row;
  }

  private toPublicMessage(row: MessageRow): PublicMessage {
    let citations: Citation[] = [];
    try {
      const parsed: unknown = JSON.parse(row.citations);
      if (Array.isArray(parsed)) citations = parsed as Citation[];
    } catch {
      citations = [];
    }
    return {
      id: row.id,
      conversationId: row.conversation_id,
      role: row.role,
      content: row.content,
      citations,
      provider: row.provider,
      mode: row.mode,
      latencyMs: row.latency_ms === null ? null : Number(row.latency_ms),
      feedback: row.feedback,
      feedbackNote: row.feedback_note,
      createdAt: row.created_at,
    };
  }
}
