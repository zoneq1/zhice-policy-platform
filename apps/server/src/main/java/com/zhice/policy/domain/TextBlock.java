package com.zhice.policy.domain;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 组合模式中的叶子节点。 */
public class TextBlock extends SectionComponent {
  private static final Pattern HAN = Pattern.compile("\\p{IsHan}");
  private static final Pattern ASCII_WORD = Pattern.compile("[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*");

  private final String text;

  public TextBlock(String text) {
    this.text = text == null ? "" : text;
  }

  public String getText() {
    return text;
  }

  @Override
  public String getPlainText() {
    return text;
  }

  @Override
  public int getWordCount() {
    int count = 0;
    Matcher han = HAN.matcher(text);
    while (han.find()) count++;
    Matcher word = ASCII_WORD.matcher(text);
    while (word.find()) count++;
    return count;
  }
}
