package com.zhice.policy.assistant.answering;

import java.util.function.Consumer;

/** 本地抽取器与在线大模型适配器实现同一接口，调用方无需区分具体提供者。 */
public interface AnswerGateway {
  String name();
  void stream(AnswerRequest request, Consumer<GatewayChunk> emit) throws Exception;
}
