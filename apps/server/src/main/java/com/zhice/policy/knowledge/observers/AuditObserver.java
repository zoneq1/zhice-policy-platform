package com.zhice.policy.knowledge.observers;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.entity.AuditLog;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.knowledge.KnowledgeEventBus.ChangeType;
import com.zhice.policy.knowledge.KnowledgeEventBus.KnowledgeChangedEvent;
import com.zhice.policy.mapper.AuditLogMapper;
import jakarta.annotation.PostConstruct;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class AuditObserver {
  private final KnowledgeEventBus events;
  private final AuditLogMapper auditLogs;
  private final ObjectMapper objectMapper;

  public AuditObserver(KnowledgeEventBus events, AuditLogMapper auditLogs, ObjectMapper objectMapper) {
    this.events = events;
    this.auditLogs = auditLogs;
    this.objectMapper = objectMapper;
  }

  @PostConstruct
  void subscribe() {
    for (ChangeType type : ChangeType.values()) events.subscribe(type, this::audit);
  }

  private void audit(KnowledgeChangedEvent event) {
    AuditLog log = new AuditLog();
    log.setId(UUID.randomUUID().toString());
    log.setActorId(event.actorId());
    log.setAction("knowledge." + event.type().name());
    log.setEntityType("document");
    log.setEntityId(event.documentId());
    Map<String, Object> detail = new LinkedHashMap<>();
    detail.put("title", event.title());
    detail.put("version", event.version());
    detail.put("source", "KnowledgeEventBus");
    try {
      log.setDetail(objectMapper.writeValueAsString(detail));
    } catch (Exception ex) {
      log.setDetail("{\"source\":\"KnowledgeEventBus\"}");
    }
    log.setCreatedAt(event.occurredAt());
    auditLogs.insert(log);
  }
}
