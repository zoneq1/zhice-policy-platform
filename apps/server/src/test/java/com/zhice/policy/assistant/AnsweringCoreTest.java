package com.zhice.policy.assistant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.assistant.answering.AnswerGateway;
import com.zhice.policy.assistant.answering.AnswerRequest;
import com.zhice.policy.assistant.answering.GatewayChunk;
import com.zhice.policy.assistant.answering.GuardedAnswerGatewayProxy;
import com.zhice.policy.assistant.answering.LocalExtractiveGateway;
import com.zhice.policy.assistant.answering.PromptBuilder;
import com.zhice.policy.config.AppConfig;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.core.RateLimiterService;
import com.zhice.policy.entity.AuditLog;
import com.zhice.policy.mapper.AuditLogMapper;
import com.zhice.policy.search.SearchHit;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class AnsweringCoreTest {
  private static final SearchHit HIT = new SearchHit(
      "section-1", "doc-1", "本科生转专业实施办法", "cat-1", "学籍与学业",
      "申请条件", List.of("本科生转专业实施办法", "申请条件"),
      "本科生申请转专业应当提交书面申请。学院审核后公示结果。", 28, 9.0);

  private static final AnswerRequest REQUEST = new AnswerRequest(
      "本科生转专业需要提交哪些申请材料？", List.of(), List.of(HIT),
      "student-1", "conversation-1", "cache-key-1");

  @Test
  void localGatewayExtractsAnswerFromTheTopCitation() {
    String answer = LocalExtractiveGateway.buildExtractiveAnswer(REQUEST);

    assertTrue(answer.contains("根据已发布的制度"));
    assertTrue(answer.contains("本科生申请转专业应当提交书面申请"));
    assertTrue(answer.contains("[1]"));
  }

  @Test
  void localGatewayDoesNotInventAnAnswerWithoutCitations() {
    AnswerRequest noContext = new AnswerRequest(
        REQUEST.question(), List.of(), List.of(), REQUEST.userId(), REQUEST.conversationId(), "k");

    assertEquals(PromptBuilder.NO_CONTEXT_ANSWER, LocalExtractiveGateway.buildExtractiveAnswer(noContext));
  }

  @Test
  void cacheReturnsStoredValuesUntilItIsExplicitlyCleared() {
    AnswerCacheService cache = new AnswerCacheService();
    cache.clear();
    assertNull(cache.get("missing"));

    cache.set("question-a", "answer-a");
    assertEquals("answer-a", cache.get("question-a"));
    assertNotNull(cache.stats().get("hits"));
    assertTrue((long) cache.stats().get("hits") >= 1);

    cache.clear();
    assertNull(cache.get("question-a"));
  }

  @Test
  void rateLimiterAllowsTheConfiguredQuotaThenRejects() {
    RateLimiterService limiter = new RateLimiterService();
    int limit = AppConfig.getInstance().qa().rateLimitPerMinute();

    for (int i = 0; i < limit; i++) {
      assertTrue(limiter.consume("rate-test-user").allowed());
    }
    RateLimiterService.Decision blocked = limiter.consume("rate-test-user");
    assertFalse(blocked.allowed());
    assertTrue(blocked.retryAfterSeconds() >= 1);
  }

  @Test
  void proxyCachesThePrimaryAnswerAndReplaysItOnTheSecondCall() throws Exception {
    ScriptedGateway primary = new ScriptedGateway("online-model", false);
    ScriptedGateway fallback = new ScriptedGateway("local-extractive", false);
    AnswerCacheService cache = new AnswerCacheService();
    cache.clear();
    AuditLogMapper auditLogs = mock(AuditLogMapper.class);
    GuardedAnswerGatewayProxy proxy = new GuardedAnswerGatewayProxy(
        primary, fallback, cache, new RateLimiterService(), auditLogs, new ObjectMapper(),
        REQUEST.userId(), REQUEST.conversationId());

    List<GatewayChunk> first = collect(proxy, REQUEST);
    List<GatewayChunk> second = collect(proxy, REQUEST);

    assertEquals(1, primary.calls);
    assertEquals(0, fallback.calls);
    assertTrue(deltaText(first).equals(deltaText(second)));
    assertTrue(second.stream().anyMatch(chunk -> "meta".equals(chunk.type()) && chunk.cached()));
    verify(auditLogs, atLeastOnce()).insert(any(AuditLog.class));
    ArgumentCaptor<AuditLog> captured = ArgumentCaptor.forClass(AuditLog.class);
    verify(auditLogs, atLeastOnce()).insert(captured.capture());
    assertTrue(captured.getAllValues().stream().anyMatch(entry ->
        entry.getDetail().contains(REQUEST.question()) && entry.getDetail().contains("online-model回答")));
  }

  @Test
  void proxyFallsBackToLocalGatewayWhenPrimaryFails() throws Exception {
    ScriptedGateway primary = new ScriptedGateway("online-model", true);
    ScriptedGateway fallback = new ScriptedGateway("local-extractive", false);
    AnswerCacheService cache = new AnswerCacheService();
    cache.clear();
    AuditLogMapper auditLogs = mock(AuditLogMapper.class);
    GuardedAnswerGatewayProxy proxy = new GuardedAnswerGatewayProxy(
        primary, fallback, cache, new RateLimiterService(), auditLogs, new ObjectMapper(),
        "fallback-user", "fallback-conversation");
    AnswerRequest request = new AnswerRequest(
        REQUEST.question(), List.of(), REQUEST.citations(), "fallback-user", "fallback-conversation", "fallback-key");

    List<GatewayChunk> events = collect(proxy, request);

    assertEquals(1, primary.calls);
    assertEquals(1, fallback.calls);
    assertTrue(events.stream().anyMatch(chunk -> "reset".equals(chunk.type())));
    assertTrue(events.stream().anyMatch(chunk -> "meta".equals(chunk.type())
        && Boolean.TRUE.equals(chunk.fallback())));
    assertEquals("local-extractive回答", deltaText(events));
  }

  private static List<GatewayChunk> collect(AnswerGateway gateway, AnswerRequest request) throws Exception {
    List<GatewayChunk> events = new ArrayList<>();
    gateway.stream(request, events::add);
    return events;
  }

  private static String deltaText(List<GatewayChunk> events) {
    return events.stream()
        .filter(chunk -> "delta".equals(chunk.type()))
        .map(GatewayChunk::text)
        .reduce("", String::concat);
  }

  private static final class ScriptedGateway implements AnswerGateway {
    private final String provider;
    private final boolean failsAfterMeta;
    private int calls;

    private ScriptedGateway(String provider, boolean failsAfterMeta) {
      this.provider = provider;
      this.failsAfterMeta = failsAfterMeta;
    }

    @Override
    public String name() {
      return provider;
    }

    @Override
    public void stream(AnswerRequest request, Consumer<GatewayChunk> emit) {
      calls++;
      emit.accept(GatewayChunk.meta(provider, false, null, null));
      if (failsAfterMeta) throw new IllegalStateException("simulated upstream failure");
      emit.accept(GatewayChunk.delta(provider + "回答"));
    }
  }
}
