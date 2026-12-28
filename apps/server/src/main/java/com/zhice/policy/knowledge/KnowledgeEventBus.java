package com.zhice.policy.knowledge;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * GoF Observer 的 Subject：知识库只广播“发生了什么”，
 * 索引、缓存、通知、审计四个观察者各自决定如何响应。
 */
@Component
public class KnowledgeEventBus {
  public enum ChangeType { published, updated, unpublished, deleted }

  public record KnowledgeChangedEvent(ChangeType type, String documentId, String title,
                                      String actorId, Integer version, String occurredAt) {}

  @FunctionalInterface
  public interface KnowledgeListener {
    void onChange(KnowledgeChangedEvent event);
  }

  private static final Logger log = LoggerFactory.getLogger(KnowledgeEventBus.class);
  private final Map<ChangeType, Set<KnowledgeListener>> listeners = new EnumMap<>(ChangeType.class);

  public KnowledgeEventBus() {
    for (ChangeType type : ChangeType.values()) listeners.put(type, new CopyOnWriteArraySet<>());
  }

  public void subscribe(ChangeType type, KnowledgeListener listener) {
    listeners.get(type).add(listener);
  }

  public void publish(KnowledgeChangedEvent event) {
    List<KnowledgeListener> snapshot = new ArrayList<>(listeners.get(event.type()));
    for (KnowledgeListener listener : snapshot) {
      try {
        listener.onChange(event);
      } catch (RuntimeException ex) {
        log.error("Observer failed for {}: {}", event.type(), ex.toString());
      }
    }
  }

  public Map<String, Object> describe() {
    Map<String, Object> subscribers = new LinkedHashMap<>();
    int total = 0;
    for (ChangeType type : ChangeType.values()) {
      int count = listeners.get(type).size();
      subscribers.put(type.name(), count);
      total += count;
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("eventTypes", List.of("published", "updated", "unpublished", "deleted"));
    result.put("subscriberCount", total);
    result.put("subscribers", subscribers);
    return result;
  }
}
