package com.zhice.policy.dashboard;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.common.Times;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.mapper.ReadMapper;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class DashboardService {
  private static final String[] WEEKDAYS = {"日", "一", "二", "三", "四", "五", "六"};

  private final ReadMapper readMapper;
  private final AnswerCacheService cache;
  private final KnowledgeEventBus events;
  private final ObjectMapper objectMapper;

  public DashboardService(ReadMapper readMapper, AnswerCacheService cache, KnowledgeEventBus events,
                          ObjectMapper objectMapper) {
    this.readMapper = readMapper;
    this.cache = cache;
    this.events = events;
    this.objectMapper = objectMapper;
  }

  public Map<String, Object> overview(AuthUser user) {
    LocalDate today = Times.today();
    Map<String, Object> countRow = readMapper.dashboardCounts(user.id(),
        Times.startOfDayUtc(today), Times.startOfDayUtc(today.plusDays(1)));
    Map<String, Object> counts = new LinkedHashMap<>();
    for (String key : List.of("published", "drafts", "myQuestions", "myConversations",
        "totalQuestions", "answered", "conversations", "todayQuestions")) {
      counts.put(key, number(countRow.get(key)));
    }

    Map<String, Object> feedback = readMapper.feedbackCounts();
    int up = number(feedback.get("up"));
    int down = number(feedback.get("down"));
    Map<String, Object> satisfaction = new LinkedHashMap<>();
    satisfaction.put("up", up);
    satisfaction.put("down", down);
    satisfaction.put("rate", up + down == 0 ? null : Math.round((up * 100.0) / (up + down)));

    LocalDate firstDay = today.minusDays(6);
    Map<LocalDate, Integer> countsByDay = new HashMap<>();
    for (String timestamp : readMapper.questionTimesSince(Times.startOfDayUtc(firstDay))) {
      LocalDate day = Times.localDate(timestamp);
      countsByDay.merge(day, 1, Integer::sum);
    }
    List<Map<String, Object>> trend = new ArrayList<>();
    for (int i = 0; i < 7; i++) {
      LocalDate day = firstDay.plusDays(i);
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("date", day.format(DateTimeFormatter.ISO_LOCAL_DATE));
      item.put("label", WEEKDAYS[day.getDayOfWeek().getValue() % 7]);
      item.put("questions", countsByDay.getOrDefault(day, 0));
      trend.add(item);
    }

    List<Map<String, Object>> categoryDistribution = new ArrayList<>();
    for (Map<String, Object> row : readMapper.listCategories()) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("name", row.get("name"));
      item.put("accent", row.get("accent"));
      item.put("count", number(row.get("publishedCount")));
      categoryDistribution.add(item);
    }

    Map<String, Map<String, Object>> docCounter = new LinkedHashMap<>();
    for (String raw : readMapper.citationRows()) {
      try {
        JsonNode parsed = objectMapper.readTree(raw);
        if (parsed == null || !parsed.isArray()) continue;
        for (JsonNode citation : parsed) {
          String documentId = citation.path("documentId").asText("");
          String documentTitle = citation.path("documentTitle").asText("");
          if (documentId.isEmpty() || documentTitle.isEmpty()) continue;
          Map<String, Object> current = docCounter.computeIfAbsent(documentId, key -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("documentId", key);
            item.put("title", documentTitle);
            item.put("count", 0);
            return item;
          });
          current.put("count", number(current.get("count")) + 1);
        }
      } catch (Exception ignored) {
        // 忽略历史数据中损坏的引用快照。
      }
    }
    List<Map<String, Object>> topDocuments = new ArrayList<>(docCounter.values());
    topDocuments.sort((a, b) -> Integer.compare(number(b.get("count")), number(a.get("count"))));
    if (topDocuments.size() > 4) topDocuments = new ArrayList<>(topDocuments.subList(0, 4));

    List<Map<String, Object>> recentAudit = new ArrayList<>();
    if ("admin".equals(user.role())) recentAudit = readMapper.auditLogs(6);

    Map<String, Object> runtime = new LinkedHashMap<>();
    runtime.put("cache", cache.stats());
    runtime.put("events", events.describe());

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("counts", counts);
    result.put("satisfaction", satisfaction);
    result.put("trend", trend);
    result.put("categoryDistribution", categoryDistribution);
    result.put("topDocuments", topDocuments);
    result.put("recentAudit", recentAudit);
    result.put("runtime", runtime);
    return result;
  }

  private static int number(Object value) {
    return value == null ? 0 : ((Number) value).intValue();
  }
}
