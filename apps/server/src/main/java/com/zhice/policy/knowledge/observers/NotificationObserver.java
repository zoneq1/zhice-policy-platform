package com.zhice.policy.knowledge.observers;

import com.zhice.policy.entity.Notification;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.knowledge.KnowledgeEventBus.ChangeType;
import com.zhice.policy.knowledge.KnowledgeEventBus.KnowledgeChangedEvent;
import com.zhice.policy.mapper.NotificationMapper;
import jakarta.annotation.PostConstruct;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class NotificationObserver {
  private record Copy(String title, String body) {}

  private final KnowledgeEventBus events;
  private final NotificationMapper notifications;
  private final Map<ChangeType, Copy> copies = new EnumMap<>(ChangeType.class);

  public NotificationObserver(KnowledgeEventBus events, NotificationMapper notifications) {
    this.events = events;
    this.notifications = notifications;
    copies.put(ChangeType.published, new Copy("新制度发布", "《{title}》已纳入知识库，现在可以在线检索与问答。"));
    copies.put(ChangeType.updated, new Copy("制度内容更新", "《{title}》已修订并重新发布，请留意最新要求。"));
    copies.put(ChangeType.unpublished, new Copy("制度暂时下架", "《{title}》已下架，涉及该制度的问答结果将不再引用它。"));
    copies.put(ChangeType.deleted, new Copy("制度已移除", "《{title}》已从知识库移除，历史引用可能不再有效。"));
  }

  @PostConstruct
  void subscribe() {
    for (ChangeType type : ChangeType.values()) events.subscribe(type, this::notify);
  }

  private void notify(KnowledgeChangedEvent event) {
    Copy copy = copies.get(event.type());
    Notification notification = new Notification();
    notification.setId(UUID.randomUUID().toString());
    notification.setType(event.type().name());
    notification.setTitle(copy.title());
    notification.setBody(copy.body().replace("{title}", event.title()));
    notification.setLink(event.type() == ChangeType.unpublished || event.type() == ChangeType.deleted
        ? null : "/knowledge/" + event.documentId());
    notification.setCreatedAt(event.occurredAt());
    notifications.insert(notification);
  }
}
