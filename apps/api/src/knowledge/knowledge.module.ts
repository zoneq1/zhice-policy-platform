import { Module } from '@nestjs/common';
import { SearchIndexService } from '../search/search-index.service';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeEventBus } from './knowledge-events';
import { KnowledgeService } from './knowledge.service';
import { AuditObserver } from './observers/audit.observer';
import { CacheInvalidationObserver } from './observers/cache-invalidation.observer';
import { IndexSyncObserver } from './observers/index-sync.observer';
import { NotificationObserver } from './observers/notification.observer';

@Module({
  controllers: [KnowledgeController],
  providers: [
    KnowledgeService,
    KnowledgeEventBus,
    SearchIndexService,
    IndexSyncObserver,
    CacheInvalidationObserver,
    NotificationObserver,
    AuditObserver,
  ],
  exports: [KnowledgeService, KnowledgeEventBus, SearchIndexService],
})
export class KnowledgeModule {}
