package com.zhice.policy.domain;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 把 Markdown 制度正文编译为“章节—子章节—段落”的组合树。 */
public final class SectionParser {
  private static final Pattern HEADING = Pattern.compile("^(#{2,6})\\s+(.+?)\\s*#*\\s*$");
  private static final Pattern DIVIDER = Pattern.compile("^\\s*(?:---+|\\*\\*\\*+|___+)\\s*$");

  private SectionParser() {}

  public record ParsedDocument(SectionNode root, int wordCount) {}

  public static ParsedDocument parse(String content) {
    String normalized = (content == null ? "" : content).replace("\uFEFF", "").replace("\r\n", "\n").replace('\r', '\n');
    SectionNode root = new SectionNode("", 1);
    Deque<SectionNode> stack = new ArrayDeque<>();
    stack.push(root);
    List<String> paragraph = new ArrayList<>();
    boolean sawHeading = false;

    String[] lines = normalized.split("\n", -1);
    for (String rawLine : lines) {
      String line = rawLine.stripTrailing();
      Matcher heading = HEADING.matcher(line.trim());
      if (heading.matches()) {
        flush(root, stack, paragraph);
        int level = heading.group(1).length();
        String title = heading.group(2).trim();
        while (stack.size() > 1 && stack.peek().getLevel() >= level) stack.pop();
        SectionNode node = new SectionNode(title, level);
        stack.peek().add(node);
        stack.push(node);
        sawHeading = true;
        continue;
      }
      if (DIVIDER.matcher(line).matches() || line.isBlank()) {
        flush(root, stack, paragraph);
        continue;
      }
      if (!sawHeading) ensureContainer(root, stack);
      paragraph.add(line);
    }
    flush(root, stack, paragraph);

    if (!sawHeading && !normalized.isBlank()) {
      // 没有 Markdown 标题时，把整篇正文视为唯一的“全文”章节。
      SectionNode full = new SectionNode("全文", 2);
      full.add(new TextBlock(normalized.trim()));
      root = new SectionNode("", 1);
      root.add(full);
    }
    return new ParsedDocument(root, root.getWordCount());
  }

  private static void ensureContainer(SectionNode root, Deque<SectionNode> stack) {
    if (stack.size() == 1) {
      SectionNode full = new SectionNode("全文", 2);
      root.add(full);
      stack.push(full);
    }
  }

  private static void flush(SectionNode root, Deque<SectionNode> stack, List<String> paragraph) {
    if (paragraph.isEmpty()) return;
    String text = String.join("\n", paragraph).trim();
    paragraph.clear();
    if (text.isEmpty()) return;
    ensureContainer(root, stack);
    stack.peek().add(new TextBlock(text));
  }
}
