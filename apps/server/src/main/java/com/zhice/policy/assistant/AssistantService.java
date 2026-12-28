package com.zhice.policy.assistant;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.assistant.answering.AnswerGateway;
import com.zhice.policy.assistant.answering.AnswerRequest;
import com.zhice.policy.assistant.answering.GatewayChunk;
import com.zhice.policy.assistant.answering.GuardedAnswerGatewayProxy;
import com.zhice.policy.assistant.answering.LlmGatewayCreator;
import com.zhice.policy.assistant.answering.LlmMessage;
import com.zhice.policy.assistant.answering.LocalExtractiveGateway;
import com.zhice.policy.assistant.answering.LocalGatewayCreator;
import com.zhice.policy.assistant.answering.PromptBuilder;
import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.config.AppConfig;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.core.RateLimiterService;
import com.zhice.policy.entity.Conversation;
import com.zhice.policy.entity.Message;
import com.zhice.policy.mapper.AuditLogMapper;
import com.zhice.policy.mapper.ConversationMapper;
import com.zhice.policy.mapper.MessageMapper;
import com.zhice.policy.mapper.ReadMapper;
import com.zhice.policy.search.SearchHit;
import com.zhice.policy.search.SearchIndexService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import org.springframework.stereotype.Service;

@Service
public class AssistantService {
  public record Citation(int index, String sectionId, String documentId, String documentTitle,
                         String sectionTitle, String categoryName, List<String> path, String excerpt,
                         double score) {}

  private final ReadMapper readMapper;
  private final ConversationMapper conversations;
  private final MessageMapper messages;
  private final SearchIndexService search;
  private final AnswerCacheService cache;
  private final RateLimiterService limiter;
  private final LocalGatewayCreator localCreator;
  private final LlmGatewayCreator llmCreator;
  private final LocalExtractiveGateway localGateway;
  private final AuditLogMapper auditLogs;
  private final ObjectMapper objectMapper;
  private final AppConfig config = AppConfig.getInstance();

  public AssistantService(ReadMapper readMapper, ConversationMapper conversations, MessageMapper messages,
                          SearchIndexService search, AnswerCacheService cache, RateLimiterService limiter,
                          LocalGatewayCreator localCreator, LlmGatewayCreator llmCreator,
                          LocalExtractiveGateway localGateway, AuditLogMapper auditLogs,
                          ObjectMapper objectMapper) {
    this.readMapper = readMapper;
    this.conversations = conversations;
    this.messages = messages;
    this.search = search;
    this.cache = cache;
    this.limiter = limiter;
    this.localCreator = localCreator;
    this.llmCreator = llmCreator;
    this.localGateway = localGateway;
    this.auditLogs = auditLogs;
    this.objectMapper = objectMapper;
  }

  public Map<String, Object> status() {
    boolean configured = config.llm().configured();
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("configured", configured);
    result.put("mode", configured ? "llm" : "local");
    result.put("model", configured ? config.llm().model() : localGateway.name());
    result.put("baseUrl", configured ? config.llm().baseUrl() : null);
    result.put("topK", config.qa().topK());
    result.put("rateLimitPerMinute", config.qa().rateLimitPerMinute());
    result.put("cacheTtlSeconds", Math.round(config.qa().cacheTtlMs() / 1000.0));
    return result;
  }

  public List<Map<String, Object>> listConversations(AuthUser user) {
    List<Map<String, Object>> result = new ArrayList<>();
    for (Map<String, Object> row : readMapper.listConversations(user.id())) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("id", row.get("id"));
      item.put("title", row.get("title"));
      item.put("messageCount", number(row.get("messageCount")));
      Object last = row.get("lastMessage");
      item.put("lastMessage", last == null ? "" : shorten(String.valueOf(last), 90));
      item.put("createdAt", row.get("createdAt"));
      item.put("updatedAt", row.get("updatedAt"));
      result.add(item);
    }
    return result;
  }

  public Map<String, Object> getConversation(String id, AuthUser user) {
    Conversation conversation = requireConversation(id, user.id());
    List<Map<String, Object>> publicMessages = new ArrayList<>();
    for (Map<String, Object> row : readMapper.listMessages(id)) publicMessages.add(toPublicMessage(row));
    Map<String, Object> summary = new LinkedHashMap<>();
    summary.put("id", conversation.getId());
    summary.put("title", conversation.getTitle());
    summary.put("createdAt", conversation.getCreatedAt());
    summary.put("updatedAt", conversation.getUpdatedAt());
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("conversation", summary);
    result.put("messages", publicMessages);
    return result;
  }

  public Map<String, Object> deleteConversation(String id, AuthUser user) {
    requireConversation(id, user.id());
    conversations.deleteById(id);
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("deleted", true);
    return result;
  }

  public Map<String, Object> setFeedback(String messageId, AssistantDtos.Feedback dto, AuthUser user) {
    String value = dto.value();
    if (value != null && !value.equals("up") && !value.equals("down")) {
      throw new ApiException(400, "反馈类型无效");
    }
    Map<String, Object> row = readMapper.findAnswerForFeedback(messageId, user.id());
    if (row == null) throw new ApiException(404, "回答不存在或无权评价");
    String note = value != null && dto.note() != null && !dto.note().trim().isEmpty()
        ? dto.note().trim() : null;
    messages.update(null, new LambdaUpdateWrapper<Message>()
        .eq(Message::getId, messageId)
        .set(Message::getFeedback, value)
        .set(Message::getFeedbackNote, note));
    Map<String, Object> updated = new LinkedHashMap<>(row);
    updated.put("feedback", value);
    updated.put("feedbackNote", note);
    return toPublicMessage(updated);
  }

  /**
   * 同步地把 SSE 事件交给 emit。控制器在工作线程中调用此方法并立即 flush。
   */
  public void streamAnswer(AuthUser user, AssistantDtos.Ask dto, Consumer<Map<String, Object>> emit) {
    String question = dto.question().trim();
    String initialNow = Times.now();
    Conversation conversation;
    if (dto.conversationId() != null && !dto.conversationId().isBlank()) {
      conversation = requireConversation(dto.conversationId(), user.id());
    } else {
      conversation = new Conversation();
      conversation.setId(UUID.randomUUID().toString());
      conversation.setUserId(user.id());
      conversation.setTitle(question.length() > 26 ? question.substring(0, 26) + "…" : question);
      conversation.setCreatedAt(initialNow);
      conversation.setUpdatedAt(initialNow);
      conversations.insert(conversation);
    }

    List<Map<String, Object>> recentRows = new ArrayList<>(readMapper.listMessages(conversation.getId()));
    if (recentRows.size() > 6) recentRows = recentRows.subList(recentRows.size() - 6, recentRows.size());
    List<LlmMessage> history = new ArrayList<>();
    for (Map<String, Object> row : recentRows) {
      String role = String.valueOf(row.get("role"));
      if ("user".equals(role) || "assistant".equals(role)) {
        history.add(new LlmMessage(role, String.valueOf(row.get("content"))));
      }
    }

    String userMessageId = UUID.randomUUID().toString();
    Map<String, Object> userMessage = publicMessage(userMessageId, conversation.getId(), "user", question,
        List.of(), null, null, null, null, null, initialNow);
    Message userEntity = new Message();
    userEntity.setId(userMessageId);
    userEntity.setConversationId(conversation.getId());
    userEntity.setRole("user");
    userEntity.setContent(question);
    userEntity.setCitations("[]");
    userEntity.setCreatedAt(initialNow);
    messages.insert(userEntity);
    conversations.update(null, new LambdaUpdateWrapper<Conversation>()
        .eq(Conversation::getId, conversation.getId())
        .set(Conversation::getUpdatedAt, initialNow)
        .set(Conversation::getTitle, conversation.getTitle()));

    List<SearchHit> hits = search.search(question, config.qa().topK(), dto.categoryId());
    List<Citation> citations = new ArrayList<>();
    for (int i = 0; i < hits.size(); i++) {
      SearchHit hit = hits.get(i);
      String excerpt = hit.content().length() > 320
          ? hit.content().substring(0, 318) + "…" : hit.content();
      citations.add(new Citation(i + 1, hit.sectionId(), hit.documentId(), hit.documentTitle(),
          hit.sectionTitle(), hit.categoryName(), hit.path(), excerpt, hit.score()));
    }
    boolean llmMode = config.llm().configured();
    String primaryMode = llmMode ? "llm" : "local";
    AnswerGateway primary = llmMode ? llmCreator.createGateway() : localCreator.createGateway();
    String cacheKey = cacheKey(question, history, citations);
    GuardedAnswerGatewayProxy proxy = new GuardedAnswerGatewayProxy(primary, localGateway, cache, limiter,
        auditLogs, objectMapper, user.id(), conversation.getId());

    List<LlmMessage> messageHistory = new ArrayList<>(history);
    messageHistory.add(new LlmMessage("user", question));
    AnswerRequest answerRequest = new AnswerRequest(question, messageHistory, hits, user.id(),
        conversation.getId(), cacheKey);

    long startedAt = System.currentTimeMillis();
    Map<String, Object> start = new LinkedHashMap<>();
    start.put("type", "start");
    start.put("conversationId", conversation.getId());
    start.put("conversationTitle", conversation.getTitle());
    start.put("userMessage", userMessage);
    start.put("citations", citations);
    start.put("mode", primaryMode);
    start.put("provider", primary.name());
    emit.accept(start);

    StringBuilder text = new StringBuilder();
    String[] provider = {primary.name()};
    boolean[] cached = {false};
    boolean[] fallback = {false};
    try {
      proxy.stream(answerRequest, chunk -> {
        if ("meta".equals(chunk.type())) {
          provider[0] = chunk.provider();
          cached[0] = chunk.cached();
          if (chunk.fallback() != null) fallback[0] = chunk.fallback();
          Map<String, Object> meta = new LinkedHashMap<>();
          meta.put("type", "meta");
          meta.put("provider", chunk.provider());
          meta.put("cached", chunk.cached());
          if (chunk.fallback() != null) meta.put("fallback", chunk.fallback());
          if (chunk.message() != null) meta.put("message", chunk.message());
          emit.accept(meta);
        } else if ("delta".equals(chunk.type())) {
          text.append(chunk.text());
          Map<String, Object> delta = new LinkedHashMap<>();
          delta.put("type", "delta");
          delta.put("text", chunk.text());
          emit.accept(delta);
        } else {
          text.setLength(0);
          Map<String, Object> reset = new LinkedHashMap<>();
          reset.put("type", "reset");
          reset.put("message", chunk.message());
          emit.accept(reset);
        }
      });
    } catch (Exception error) {
      String message = error instanceof ApiException ? error.getMessage() : "回答生成失败，请稍后重试";
      Map<String, Object> errorEvent = new LinkedHashMap<>();
      errorEvent.put("type", "error");
      errorEvent.put("message", message);
      emit.accept(errorEvent);
      return;
    }

    if (text.toString().trim().isEmpty()) {
      text.append(PromptBuilder.NO_CONTEXT_ANSWER);
      Map<String, Object> delta = new LinkedHashMap<>();
      delta.put("type", "delta");
      delta.put("text", PromptBuilder.NO_CONTEXT_ANSWER);
      emit.accept(delta);
    }
    long latencyMs = System.currentTimeMillis() - startedAt;
    String now = Times.now();
    String mode = fallback[0] ? "local" : primaryMode;
    Map<String, Object> assistantMessage = publicMessage(UUID.randomUUID().toString(),
        conversation.getId(), "assistant", text.toString(), citations, provider[0], mode,
        (int) Math.min(Integer.MAX_VALUE, latencyMs), null, null, now);
    Message assistantEntity = new Message();
    assistantEntity.setId(String.valueOf(assistantMessage.get("id")));
    assistantEntity.setConversationId(conversation.getId());
    assistantEntity.setRole("assistant");
    assistantEntity.setContent(text.toString());
    try {
      assistantEntity.setCitations(objectMapper.writeValueAsString(citations));
    } catch (Exception ex) {
      assistantEntity.setCitations("[]");
    }
    assistantEntity.setProvider(provider[0]);
    assistantEntity.setMode(mode);
    assistantEntity.setLatencyMs((int) Math.min(Integer.MAX_VALUE, latencyMs));
    assistantEntity.setCreatedAt(now);
    messages.insert(assistantEntity);
    conversations.update(null, new LambdaUpdateWrapper<Conversation>()
        .eq(Conversation::getId, conversation.getId()).set(Conversation::getUpdatedAt, now));

    Map<String, Object> done = new LinkedHashMap<>();
    done.put("type", "done");
    done.put("message", assistantMessage);
    done.put("cached", cached[0]);
    done.put("fallback", fallback[0]);
    done.put("latencyMs", latencyMs);
    emit.accept(done);
  }

  private Conversation requireConversation(String id, String userId) {
    Conversation conversation = conversations.selectById(id);
    if (conversation == null || !conversation.getUserId().equals(userId)) {
      throw new ApiException(404, "对话不存在或无权访问");
    }
    return conversation;
  }

  private Map<String, Object> toPublicMessage(Map<String, Object> row) {
    return publicMessage(String.valueOf(row.get("id")), String.valueOf(row.get("conversationId")),
        String.valueOf(row.get("role")), String.valueOf(row.get("content")), parseCitations(row.get("citations")),
        nullableString(row.get("provider")), nullableString(row.get("mode")),
        row.get("latencyMs") == null ? null : number(row.get("latencyMs")),
        nullableString(row.get("feedback")), nullableString(row.get("feedbackNote")),
        String.valueOf(row.get("createdAt")));
  }

  private Map<String, Object> publicMessage(String id, String conversationId, String role, String content,
                                            List<?> citations, String provider, String mode, Integer latencyMs,
                                            String feedback, String feedbackNote, String createdAt) {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("conversationId", conversationId);
    result.put("role", role);
    result.put("content", content);
    result.put("citations", citations);
    result.put("provider", provider);
    result.put("mode", mode);
    result.put("latencyMs", latencyMs);
    result.put("feedback", feedback);
    result.put("feedbackNote", feedbackNote);
    result.put("createdAt", createdAt);
    return result;
  }

  private List<Object> parseCitations(Object raw) {
    if (raw == null) return List.of();
    try {
      List<Object> parsed = objectMapper.readValue(String.valueOf(raw), new TypeReference<List<Object>>() {});
      return parsed == null ? List.of() : parsed;
    } catch (Exception ex) {
      return List.of();
    }
  }

  private String cacheKey(String question, List<LlmMessage> history, List<Citation> citations) {
    try {
      Map<String, Object> payload = new LinkedHashMap<>();
      payload.put("question", question.replaceAll("\\s+", " "));
      payload.put("history", history);
      List<String> ids = new ArrayList<>();
      for (Citation citation : citations) ids.add(citation.sectionId());
      payload.put("citations", ids);
      byte[] digest = MessageDigest.getInstance("SHA-256")
          .digest(objectMapper.writeValueAsString(payload).getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (Exception ex) {
      return UUID.randomUUID().toString();
    }
  }

  private static int number(Object value) {
    return value == null ? 0 : ((Number) value).intValue();
  }

  private static String nullableString(Object value) {
    return value == null ? null : String.valueOf(value);
  }

  private static String shorten(String value, int max) {
    return value.length() <= max ? value : value.substring(0, max);
  }
}
