import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';

interface Bucket {
  startedAt: number;
  count: number;
}

@Injectable()
export class RateLimiterService {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly config: AppConfigService) {}

  consume(userId: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const limit = this.config.qa.rateLimitPerMinute;
    const now = Date.now();
    const current = this.buckets.get(userId);
    if (!current || now - current.startedAt >= 60_000) {
      this.buckets.set(userId, { startedAt: now, count: 1 });
      return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
    }
    if (current.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((60_000 - (now - current.startedAt)) / 1000)),
      };
    }
    current.count += 1;
    return { allowed: true, remaining: limit - current.count, retryAfterSeconds: 0 };
  }

  describe(): { limitPerMinute: number; activeBuckets: number } {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.startedAt >= 60_000) this.buckets.delete(key);
    }
    return { limitPerMinute: this.config.qa.rateLimitPerMinute, activeBuckets: this.buckets.size };
  }
}
