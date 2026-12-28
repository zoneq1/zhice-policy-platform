package com.zhice.policy.assistant.answering;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.core.RateLimiterService;
import com.zhice.policy.entity.AuditLog;
import com.zhice.policy.mapper.AuditLogMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * GoF Proxy：与真实 AnswerGateway 实现同一接口，在其外层附加限流、缓存、审计与降级，
 * 调用方 AssistantService 不需要知道这些横切策略。
 */
public class GuardedAnswerGatewayProxy implements AnswerGateway {
  private static final Logger log = LoggerFactory.getLogger(GuardedAnswerGatewayProxy.class);
  private final AnswerGateway real;
  private final AnswerGateway fallback;
  private final AnswerCacheService cache;
  private final RateLimiterService limiter;
  private final AuditLogMapper auditLogs;
  private final ObjectMapper objectMapper;
  private final String userId;
  private final String conversationId;

  public GuardedAnswerGatewayProxy(AnswerGateway real, AnswerGateway fallback, AnswerCacheService cache,
                                   RateLimiterService limiter, AuditLogMapper auditLogs, ObjectMapper objectMapper,
                                   String userId, String conversationId) {
    this.real = real;
    this.fallback = fallback;
    this.cache = cache;
    this.limiter = limiter;
    this.auditLogs = auditLogs;
    this.objectMapper = objectMapper;
    this.userId = userId;
    this.conversationId = conversationId;
  }

  @Override
  public String name() {
    return "guarded-proxy";
  }

  @Override
  public void stream(AnswerRequest request, Consumer<GatewayChunk> emit) throws Exception {
    RateLimiterService.Decision quota = limiter.consume(request.userId());
    if (!quota.allowed()) {
      Map<String, Object> detail = qaDetail(request);
      detail.put("retryAfterSeconds", quota.retryAfterSeconds());
      audit("qa.rate_limited", detail);
      throw new ApiException(429, "提问太频繁了，请在 " + quota.retryAfterSeconds() + " 秒后再试");
    }
    String cached = cache.get(request.cacheKey());
    if (cached != null) {
      emit.accept(GatewayChunk.meta(real.name(), true, null, null));
      for (int index = 0; index < cached.length(); index += 18) {
        emit.accept(GatewayChunk.delta(cached.substring(index, Math.min(cached.length(), index + 18))));
      }
      Map<String, Object> detail = qaDetail(request);
      detail.put("provider", real.name());
      detail.put("answer", cached);
      detail.put("cached", true);
      audit("qa.cached", detail);
      return;
    }

    long startedAt = System.currentTimeMillis();
    StringBuilder text = new StringBuilder();
    String usedProvider = real.name();
    boolean fallbackUsed = false;
    boolean[] metaSent = {false};
    boolean succeeded = false;
    try {
      try {
        real.stream(request, event -> {
          if ("meta".equals(event.type())) {
            metaSent[0] = true;
            emit.accept(event);
          } else if ("delta".equals(event.type())) {
            text.append(event.text());
            emit.accept(event);
          }
        });
        if (text.toString().trim().isEmpty()) throw new RuntimeException("Primary gateway produced an empty answer");
        succeeded = true;
      } catch (Exception primaryError) {
        log.warn("Primary answer gateway failed: {}", String.valueOf(primaryError));
        fallbackUsed = true;
        usedProvider = fallback.name();
        if (metaSent[0]) emit.accept(GatewayChunk.reset("在线回答中断，正在切换为本地制度摘录…"));
        emit.accept(GatewayChunk.meta(fallback.name(), false, true,
            "在线大模型暂不可用，已切换为本地检索回答。"));
        text.setLength(0);
        fallback.stream(request, event -> {
          if ("delta".equals(event.type())) {
            text.append(event.text());
            emit.accept(event);
          }
        });
        succeeded = true;
      }
      if (!text.toString().trim().isEmpty()) cache.set(request.cacheKey(), text.toString());
    } catch (Exception error) {
      Map<String, Object> detail = qaDetail(request);
      detail.put("provider", usedProvider);
      detail.put("latencyMs", System.currentTimeMillis() - startedAt);
      String message = String.valueOf(error);
      detail.put("error", message.length() > 300 ? message.substring(0, 300) : message);
      audit("qa.failed", detail);
      throw error;
    } finally {
      if (succeeded) {
        Map<String, Object> detail = qaDetail(request);
        detail.put("provider", usedProvider);
        detail.put("fallbackUsed", fallbackUsed);
        detail.put("latencyMs", System.currentTimeMillis() - startedAt);
        detail.put("answer", text.toString());
        List<String> cited = new ArrayList<>();
        for (var hit : request.citations()) cited.add(hit.sectionId());
        detail.put("citations", cited);
        audit("qa.answered", detail);
      }
    }
  }

  /**
   * 管理员审计需要能看懂“谁问了什么、系统回答了什么”。问答快照只保存在审计详情中，
   * 通过管理员接口返回，不进入应用日志；来源同时写入可读的文档和章节信息。
   */
  private Map<String, Object> qaDetail(AnswerRequest request) {
    Map<String, Object> detail = new LinkedHashMap<>();
    detail.put("question", request.question());
    List<Map<String, Object>> sources = new ArrayList<>();
    for (var hit : request.citations()) {
      Map<String, Object> source = new LinkedHashMap<>();
      source.put("sectionId", hit.sectionId());
      source.put("documentId", hit.documentId());
      source.put("documentTitle", hit.documentTitle());
      source.put("sectionTitle", hit.sectionTitle());
      sources.add(source);
    }
    detail.put("sources", sources);
    return detail;
  }

  private void audit(String action, Map<String, Object> detail) {
    try {
      AuditLog logEntry = new AuditLog();
      logEntry.setId(UUID.randomUUID().toString());
      logEntry.setActorId(userId);
      logEntry.setAction(action);
      logEntry.setEntityType("conversation");
      logEntry.setEntityId(conversationId);
      logEntry.setDetail(objectMapper.writeValueAsString(detail));
      logEntry.setCreatedAt(Times.now());
      auditLogs.insert(logEntry);
    } catch (Exception ex) {
      log.error("Audit write failed: {}", String.valueOf(ex));
    }
  }
}
