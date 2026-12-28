package com.zhice.policy.assistant.answering;

import org.springframework.stereotype.Component;

@Component
public class LocalGatewayCreator extends AnswerGatewayCreator {
  private final LocalExtractiveGateway local;

  public LocalGatewayCreator(LocalExtractiveGateway local) {
    this.local = local;
  }

  @Override
  public AnswerGateway createGateway() {
    return local;
  }
}
