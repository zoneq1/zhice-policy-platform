import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';

interface CacheEntry {
  value: string;
  expiresAt: number;
}

export interface CacheStats {
  entries: number;
  hits: number;
  misses: number;
  invalidations: number;
  ttlSeconds: number;
}

@Injectable()
export class AnswerCacheService {
  private readonly entries = new Map<string, CacheEntry>();
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  constructor(private readonly config: AppConfigService) {}

  get(key: string): string | undefined {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      this.misses += 1;
      return undefined;
    }
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: string): void {
    if (this.config.qa.cacheTtlMs <= 0) return;
    this.entries.set(key, { value, expiresAt: Date.now() + this.config.qa.cacheTtlMs });
    if (this.entries.size > 200) {
      this.prune();
    }
  }

  clear(): void {
    this.entries.clear();
    this.invalidations += 1;
  }

  stats(): CacheStats {
    this.prune();
    return {
      entries: this.entries.size,
      hits: this.hits,
      misses: this.misses,
      invalidations: this.invalidations,
      ttlSeconds: Math.round(this.config.qa.cacheTtlMs / 1000),
    };
  }

  private prune(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
  }
}
