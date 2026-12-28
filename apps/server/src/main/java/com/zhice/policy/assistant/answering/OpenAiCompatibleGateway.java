package com.zhice.policy.assistant.answering;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.config.AppConfig;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;

/** 适配任意 OpenAI-compatible /chat/completions 流式接口。 */
public class OpenAiCompatibleGateway implements AnswerGateway {
  private static final ParameterizedTypeReference<ServerSentEvent<String>> SSE_TYPE =
      new ParameterizedTypeReference<>() {};

  private final AppConfig.Llm llm;
  private final ObjectMapper mapper;
  private final WebClient client;

  public OpenAiCompatibleGateway(AppConfig.Llm llm, ObjectMapper mapper, WebClient.Builder builder) {
    this.llm = llm;
    this.mapper = mapper;
    String baseUrl = llm.baseUrl().endsWith("/") && llm.baseUrl().length() > 1
        ? llm.baseUrl().substring(0, llm.baseUrl().length() - 1) : llm.baseUrl();
    this.client = builder.clone()
        .baseUrl(baseUrl)
        .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + llm.apiKey())
        .build();
  }

  @Override
  public String name() {
    return llm.model();
  }

  @Override
  public void stream(AnswerRequest request, Consumer<GatewayChunk> emit) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("model", llm.model());
    body.put("stream", true);
    body.put("temperature", 0.2);
    List<Map<String, String>> messages = new ArrayList<>();
    for (LlmMessage message : PromptBuilder.buildPrompt(request)) {
      Map<String, String> item = new LinkedHashMap<>();
      item.put("role", message.role());
      item.put("content", message.content());
      messages.add(item);
    }
    body.put("messages", messages);
    Flux<ServerSentEvent<String>> events = client.post()
        .uri("/chat/completions")
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.TEXT_EVENT_STREAM)
        .bodyValue(mapper.writeValueAsString(body))
        .exchangeToFlux(response -> {
          if (response.statusCode().is2xxSuccessful()) {
            return response.bodyToFlux(SSE_TYPE);
          }
          return response.bodyToMono(String.class).defaultIfEmpty("")
              .flatMapMany(detail -> Flux.error(failure(response.statusCode().value(), detail)));
        })
        .timeout(Duration.ofMillis(llm.timeoutMs()));

    AtomicBoolean metaSent = new AtomicBoolean(false);
    boolean produced = false;
    for (ServerSentEvent<String> event : events.toIterable()) {
      if (metaSent.compareAndSet(false, true)) {
        emit.accept(GatewayChunk.meta(name(), false, null, null));
      }
      String data = event.data();
      if (data == null || data.isBlank() || "[DONE]".equals(data.trim())) continue;
      JsonNode payload;
      try {
        payload = mapper.readTree(data);
      } catch (Exception ignored) {
        continue;
      }
      JsonNode error = payload.path("error").path("message");
      if (!error.isMissingNode() && !error.isNull() && !error.asText().isEmpty()) {
        throw new RuntimeException(error.asText());
      }
      JsonNode content = payload.path("choices").path(0).path("delta").path("content");
      if (!content.isMissingNode() && !content.isNull() && !content.asText().isEmpty()) {
        produced = true;
        emit.accept(GatewayChunk.delta(content.asText()));
      }
    }
    if (!metaSent.get()) {
      emit.accept(GatewayChunk.meta(name(), false, null, null));
    }
    if (!produced) throw new RuntimeException("LLM returned an empty stream");
  }

  private static RuntimeException failure(int status, String rawDetail) {
    String detail = rawDetail == null ? "" : rawDetail.trim();
    if (detail.length() > 300) detail = detail.substring(0, 300);
    return new RuntimeException("LLM request failed (" + status + "): " + detail);
  }
}
