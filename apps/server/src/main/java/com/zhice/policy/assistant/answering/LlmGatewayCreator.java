package com.zhice.policy.assistant.answering;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.config.AppConfig;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

@Component
public class LlmGatewayCreator extends AnswerGatewayCreator {
  private final AppConfig config = AppConfig.getInstance();
  private final ObjectMapper mapper;
  private final WebClient.Builder webClientBuilder;

  public LlmGatewayCreator(ObjectMapper mapper, WebClient.Builder webClientBuilder) {
    this.mapper = mapper;
    this.webClientBuilder = webClientBuilder;
  }

  @Override
  public AnswerGateway createGateway() {
    if (!config.llm().configured()) throw new IllegalStateException("LLM_API_KEY is not configured");
    return new OpenAiCompatibleGateway(config.llm(), mapper, webClientBuilder);
  }
}
