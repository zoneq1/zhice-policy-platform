import { Injectable, Logger } from '@nestjs/common';

export type KnowledgeChangeType = 'published' | 'updated' | 'unpublished' | 'deleted';

export interface KnowledgeChangedEvent {
  type: KnowledgeChangeType;
  documentId: string;
  title: string;
  actorId: string | null;
  version: number | null;
  occurredAt: string;
}

export type KnowledgeListener = (event: KnowledgeChangedEvent) => void;

/**
 * GoF Observer 的 Subject：知识库只负责广播“发生了什么”，
 * 索引、缓存、通知、审计四个观察者各自决定如何响应。
 * 新增订阅者无需修改发布制度的代码。
 */
@Injectable()
export class KnowledgeEventBus {
  private readonly logger = new Logger(KnowledgeEventBus.name);
  private readonly listeners = new Map<KnowledgeChangeType, Set<KnowledgeListener>>();

  subscribe(type: KnowledgeChangeType, listener: KnowledgeListener): () => void {
    const bucket = this.listeners.get(type) ?? new Set<KnowledgeListener>();
    bucket.add(listener);
    this.listeners.set(type, bucket);
    return () => bucket.delete(listener);
  }

  publish(event: KnowledgeChangedEvent): void {
    for (const listener of this.listeners.get(event.type) ?? []) {
      try {
        listener(event);
      } catch (error) {
        this.logger.error(`Observer failed for ${event.type}: ${String(error)}`);
      }
    }
  }

  describe(): { eventTypes: KnowledgeChangeType[]; subscriberCount: number; subscribers: Record<string, number> } {
    const types: KnowledgeChangeType[] = ['published', 'updated', 'unpublished', 'deleted'];
    const subscribers = Object.fromEntries(types.map((type) => [type, this.listeners.get(type)?.size ?? 0]));
    return {
      eventTypes: types,
      subscriberCount: Object.values(subscribers).reduce((sum, count) => sum + count, 0),
      subscribers,
    };
  }
}
