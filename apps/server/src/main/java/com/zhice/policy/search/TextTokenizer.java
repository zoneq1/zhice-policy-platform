package com.zhice.policy.search;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class TextTokenizer {
  private static final Pattern RUN = Pattern.compile("\\p{IsHan}+|[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*");
  private static final Set<String> STOP_TOKENS =
      Set.of("什么", "怎么", "如何", "可以", "是否", "请问", "一下", "这个", "那个", "以及", "哪些", "多少", "需要", "必须", "关于");

  private TextTokenizer() {}

  public static List<String> tokenize(String raw) {
    if (raw == null || raw.isBlank()) return List.of();
    List<String> tokens = new ArrayList<>();
    Matcher matcher = RUN.matcher(raw.toLowerCase());
    while (matcher.find()) {
      String chunk = matcher.group();
      boolean han = Character.UnicodeScript.of(chunk.codePointAt(0)) == Character.UnicodeScript.HAN;
      if (han) {
        int[] points = chunk.codePoints().toArray();
        if (points.length == 1) {
          String token = new String(points, 0, 1);
          if (!STOP_TOKENS.contains(token)) tokens.add(token);
        } else {
          for (int i = 0; i < points.length - 1; i++) {
            String token = new String(points, i, 2);
            if (!STOP_TOKENS.contains(token)) tokens.add(token);
          }
        }
      } else if (chunk.length() >= 2) {
        tokens.add(chunk);
      }
    }
    return tokens;
  }

  public static List<String> uniqueTokens(String raw) {
    return new ArrayList<>(new LinkedHashSet<>(tokenize(raw)));
  }

  public static int countOccurrences(String text, String token) {
    if (text == null || token == null || token.isEmpty()) return 0;
    int count = 0;
    int index = 0;
    while ((index = text.indexOf(token, index)) >= 0) {
      count++;
      index += token.length();
    }
    return count;
  }
}
