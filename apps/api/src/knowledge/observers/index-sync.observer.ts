import { Injectable, OnModuleInit } from '@nestjs/common';
import { SearchIndexService } from '../../search/search-index.service';
import { KnowledgeEventBus } from '../knowledge-events';

@Injectable()
export class IndexSyncObserver implements OnModuleInit {
  constructor(
    private readonly events: KnowledgeEventBus,
    private readonly index: SearchIndexService,
  ) {}

  onModuleInit(): void {
    this.index.rebuild();
    for (const type of ['published', 'updated', 'unpublished', 'deleted'] as const) {
      this.events.subscribe(type, () => this.index.rebuild());
    }
  }
}
