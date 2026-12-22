import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppConfigService } from '../src/config/app-config.service';
import { AnswerCacheService } from '../src/core/answer-cache.service';
import { RateLimiterService } from '../src/core/rate-limiter.service';

describe('进程级配置、回答缓存与提问限流', () => {
  let config: AppConfigService;

  beforeEach(() => {
    process.env.QA_CACHE_TTL_MS = '60000';
    process.env.QA_RATE_LIMIT_PER_MINUTE = '2';
    process.env.QA_STREAM_DELAY_MS = '0';
    AppConfigService.resetForTests();
    config = AppConfigService.getInstance();
  });

  afterEach(() => {
    AppConfigService.resetForTests();
    delete process.env.QA_CACHE_TTL_MS;
    delete process.env.QA_RATE_LIMIT_PER_MINUTE;
    delete process.env.QA_STREAM_DELAY_MS;
  });

  it('配置服务始终返回进程内同一实例', () => {
    expect(AppConfigService.getInstance()).toBe(config);
    expect(config.qa.rateLimitPerMinute).toBe(2);
  });

  it('回答缓存命中、失效与清空统计', () => {
    const cache = new AnswerCacheService(config);
    expect(cache.get('question')).toBeUndefined();
    cache.set('question', '可以确认以下要点');

    expect(cache.get('question')).toBe('可以确认以下要点');
    expect(cache.stats()).toMatchObject({ entries: 1, hits: 1, misses: 1 });

    cache.clear();
    expect(cache.get('question')).toBeUndefined();
    expect(cache.stats()).toMatchObject({ entries: 0, invalidations: 1 });
  });

  it('限流按用户隔离，超过配额时返回重试秒数', () => {
    const limiter = new RateLimiterService(config);
    expect(limiter.consume('student-a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.consume('student-a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(limiter.consume('student-a').allowed).toBe(false);
    expect(limiter.consume('student-a').retryAfterSeconds).toBeGreaterThan(0);
    expect(limiter.consume('student-b').allowed).toBe(true);
    expect(limiter.describe().limitPerMinute).toBe(2);
  });
});
