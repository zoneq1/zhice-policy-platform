import { HttpException, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AnswerCacheService } from '../../core/answer-cache.service';
import { RateLimiterService } from '../../core/rate-limiter.service';
import { DatabaseService } from '../../database/database.service';
import { splitForStreaming, type AnswerGateway, type AnswerRequest, type GatewayChunk } from './types';

interface ProxyContext {
  userId: string;
  conversationId: string;
}

/**
 * GoF Proxy：与真实 AnswerGateway 实现同一接口，在其外层附加
 * 提问频率限制、精确答案缓存、调用审计与在线模型失败降级。
 * 调用方（AssistantService）不知道这些横切策略的存在。
 */
export class GuardedAnswerGatewayProxy implements AnswerGateway {
  readonly name = 'guarded-proxy';
  private readonly logger = new Logger(GuardedAnswerGatewayProxy.name);

  constructor(
    private readonly real: AnswerGateway,
    private readonly fallback: AnswerGateway,
    private readonly cache: AnswerCacheService,
    private readonly limiter: RateLimiterService,
    private readonly db: DatabaseService,
    private readonly context: ProxyContext,
  ) {}

  async *stream(request: AnswerRequest): AsyncGenerator<GatewayChunk> {
    const quota = this.limiter.consume(request.userId);
    if (!quota.allowed) {
      this.audit('qa.rate_limited', request, { retryAfterSeconds: quota.retryAfterSeconds });
      throw new HttpException(
        `提问太频繁了，请在 ${quota.retryAfterSeconds} 秒后再试`,
        429,
      );
    }

    const cached = this.cache.get(request.cacheKey);
    if (cached !== undefined) {
      yield { type: 'meta', provider: this.real.name, cached: true };
      for (const chunk of splitForStreaming(cached, 18)) yield { type: 'delta', text: chunk };
      this.audit('qa.cached', request, { provider: this.real.name });
      return;
    }

    const startedAt = Date.now();
    let text = '';
    let usedProvider = this.real.name;
    let fallbackUsed = false;
    let metaSent = false;
    let succeeded = false;

    try {
      try {
        for await (const event of this.real.stream(request)) {
          if (event.type === 'meta') {
            metaSent = true;
            yield event;
          } else if (event.type === 'delta') {
            text += event.text;
            yield event;
          }
        }
        if (!text.trim()) throw new Error('Primary gateway produced an empty answer');
        succeeded = true;
      } catch (primaryError) {
        this.logger.warn(`Primary answer gateway failed: ${String(primaryError)}`);
        fallbackUsed = true;
        usedProvider = this.fallback.name;
        if (metaSent) yield { type: 'reset', message: '在线回答中断，正在切换为本地制度摘录…' };
        yield {
          type: 'meta',
          provider: this.fallback.name,
          cached: false,
          fallback: true,
          message: '在线大模型暂不可用，已切换为本地检索回答。',
        };
        text = '';
        for await (const event of this.fallback.stream(request)) {
          if (event.type === 'delta') {
            text += event.text;
            yield event;
          }
        }
        succeeded = true;
      }
      if (text.trim()) {
        this.cache.set(request.cacheKey, text);
      }
    } catch (error) {
      this.audit('qa.failed', request, {
        provider: usedProvider,
        latencyMs: Date.now() - startedAt,
        error: String(error).slice(0, 300),
      });
      throw error;
    } finally {
      if (succeeded) {
        this.audit('qa.answered', request, {
          provider: usedProvider,
          fallbackUsed,
          latencyMs: Date.now() - startedAt,
          citations: request.citations.map((hit) => hit.sectionId),
        });
      }
    }
  }

  private audit(action: string, request: AnswerRequest, detail: Record<string, unknown>): void {
    try {
      this.db.run(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail, created_at)
         VALUES (?, ?, ?, 'conversation', ?, ?, ?)`,
        randomUUID(),
        this.context.userId,
        action,
        this.context.conversationId,
        JSON.stringify(detail),
        new Date().toISOString(),
      );
    } catch (error) {
      this.logger.error(`Audit write failed: ${String(error)}`);
    }
  }
}
