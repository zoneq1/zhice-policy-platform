package com.zhice.policy.community;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.entity.Notification;
import com.zhice.policy.mapper.NotificationMapper;
import com.zhice.policy.mapper.ReadMapper;
import java.util.ArrayList;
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
    for (Map<String, Object> row : readMapper.auditLogs(50)) {
      Map<String, Object> item = new LinkedHashMap<>(row);
      item.put("detail", parseDetail(row.get("detail")));
      items.add(item);
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("items", items);
    return result;
  }

  private Object parseDetail(Object raw) {
    if (raw == null) return Map.of();
    try {
      return objectMapper.readValue(String.valueOf(raw), Object.class);
    } catch (Exception ex) {
      return Map.of();
    }
  }
}
