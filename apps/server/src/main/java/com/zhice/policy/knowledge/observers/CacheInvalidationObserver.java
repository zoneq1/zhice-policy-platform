package com.zhice.policy.knowledge.observers;

import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.knowledge.KnowledgeEventBus.ChangeType;
import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Component;

@Component
public class CacheInvalidationObserver {
  private final KnowledgeEventBus events;
  private final AnswerCacheService cache;

  public CacheInvalidationObserver(KnowledgeEventBus events, AnswerCacheService cache) {
    this.events = events;
    this.cache = cache;
  }

  @PostConstruct
  void subscribe() {
    for (ChangeType type : ChangeType.values()) events.subscribe(type, event -> cache.clear());
  }
}
