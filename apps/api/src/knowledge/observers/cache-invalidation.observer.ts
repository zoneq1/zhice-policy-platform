import { Injectable, OnModuleInit } from '@nestjs/common';
import { AnswerCacheService } from '../../core/answer-cache.service';
import { KnowledgeEventBus } from '../knowledge-events';

@Injectable()
export class CacheInvalidationObserver implements OnModuleInit {
  constructor(
    private readonly events: KnowledgeEventBus,
    private readonly cache: AnswerCacheService,
  ) {}

  onModuleInit(): void {
    for (const type of ['published', 'updated', 'unpublished', 'deleted'] as const) {
      this.events.subscribe(type, () => this.cache.clear());
    }
  }
}
