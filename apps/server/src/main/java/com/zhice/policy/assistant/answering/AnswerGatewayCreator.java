package com.zhice.policy.assistant.answering;

/** GoF Factory Method：Creator 定义如何生产网关，由子类决定实例化哪一种 AnswerGateway。 */
public abstract class AnswerGatewayCreator {
  public abstract AnswerGateway createGateway();
}
