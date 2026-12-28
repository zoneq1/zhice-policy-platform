package com.zhice.policy.community;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.entity.Notification;
import com.zhice.policy.mapper.NotificationMapper;
import com.zhice.policy.mapper.ReadMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class CommunityService {
  private final ReadMapper readMapper;
  private final NotificationMapper notifications;
  private final ObjectMapper objectMapper;

  public CommunityService(ReadMapper readMapper, NotificationMapper notifications, ObjectMapper objectMapper) {
    this.readMapper = readMapper;
    this.notifications = notifications;
    this.objectMapper = objectMapper;
  }

  public Map<String, Object> notifications() {
    List<Map<String, Object>> items = new ArrayList<>();
    int unread = 0;
    for (Map<String, Object> row : readMapper.recentNotifications()) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("id", row.get("id"));
      item.put("type", row.get("type"));
      item.put("title", row.get("title"));
      item.put("body", row.get("body"));
      item.put("link", row.get("link"));
      boolean read = row.get("readAt") != null;
      item.put("read", read);
      item.put("createdAt", row.get("createdAt"));
      if (!read) unread++;
      items.add(item);
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("items", items);
    result.put("unreadCount", unread);
    return result;
  }

  public Map<String, Object> markRead(String id) {
    Notification existing = notifications.selectById(id);
    if (existing == null) throw new ApiException(404, "通知不存在");
    if (existing.getReadAt() == null) {
      notifications.update(null, new LambdaUpdateWrapper<Notification>()
          .eq(Notification::getId, id).isNull(Notification::getReadAt)
          .set(Notification::getReadAt, Times.now()));
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("read", true);
    return result;
  }

  public Map<String, Object> markAllRead() {
    int updated = notifications.update(null, new LambdaUpdateWrapper<Notification>()
        .isNull(Notification::getReadAt).set(Notification::getReadAt, Times.now()));
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("updated", updated);
    return result;
  }

  public Map<String, Object> auditLogs() {
    List<Map<String, Object>> items = new ArrayList<>();
    Map<String, Map<String, Object>> transcripts = new HashMap<>();
    for (Map<String, Object> row : readMapper.auditLogs(50)) {
      Map<String, Object> item = new LinkedHashMap<>(row);
      Map<String, Object> detail = parseDetail(row.get("detail"));
      fillLegacyQaSnapshot(row, detail, transcripts);
      item.put("detail", detail);
      items.add(item);
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("items", items);
    return result;
  }

  /**
   * 旧版本审计只保存问答元数据。读取时为这些记录补齐当时会话的提问和回答，
   * 让管理员看到的仍是可读的问答详情；新写入的问答事件已自带完整快照，不依赖会话是否还在。
   */
  private void fillLegacyQaSnapshot(Map<String, Object> row, Map<String, Object> detail,
                                    Map<String, Map<String, Object>> transcripts) {
    String action = String.valueOf(row.get("action"));
    Object entityId = row.get("entityId");
    if (!action.startsWith("qa.") || entityId == null) return;
    if (!(detail.get("question") instanceof String)) {
      Map<String, Object> transcript = transcripts.computeIfAbsent(String.valueOf(entityId),
          id -> readMapper.findConversationSnapshot(id));
      if (transcript != null) {
        Object question = transcript.get("question");
        if (question != null) detail.put("question", question);
        if (("qa.answered".equals(action) || "qa.cached".equals(action)) && transcript.get("answer") != null) {
          detail.put("answer", transcript.get("answer"));
        }
        if (transcript.get("studentName") != null) detail.put("studentName", transcript.get("studentName"));
        detail.put("legacySnapshot", true);
      }
    }
    if (detail.get("sources") == null && detail.get("citations") instanceof List<?> citations) {
      List<String> sectionIds = citations.stream()
          .filter(String.class::isInstance).map(String.class::cast).toList();
      if (!sectionIds.isEmpty()) detail.put("sources", readMapper.findSectionSources(sectionIds));
    }
  }

  private Map<String, Object> parseDetail(Object raw) {
    if (raw == null) return new LinkedHashMap<>();
    try {
      return objectMapper.readValue(String.valueOf(raw), Map.class);
    } catch (Exception ex) {
      return new LinkedHashMap<>();
    }
  }
}
