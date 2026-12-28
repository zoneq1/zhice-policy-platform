package com.zhice.policy.domain;

/** 组合模式中的 Component：章节容器与文本段落共享同一套接口。 */
public abstract class SectionComponent {
  public abstract String getPlainText();
  public abstract int getWordCount();
}
