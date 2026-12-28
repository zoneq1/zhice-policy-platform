package com.zhice.policy.knowledge.observers;

import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.knowledge.KnowledgeEventBus.ChangeType;
import com.zhice.policy.search.SearchIndexService;
import jakarta.annotation.PostConstruct;
import org.springframework.stereotype.Component;

@Component
public class IndexSyncObserver {
  private final KnowledgeEventBus events;
  private final SearchIndexService index;

  public IndexSyncObserver(KnowledgeEventBus events, SearchIndexService index) {
    this.events = events;
    this.index = index;
  }

  @PostConstruct
  void subscribe() {
    for (ChangeType type : ChangeType.values()) events.subscribe(type, event -> index.rebuild());
  }
}
