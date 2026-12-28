package com.zhice.policy.domain;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

/** 组合模式中的 Composite：一个章节既有自己的文本，也可以继续包含子章节。 */
public class SectionNode extends SectionComponent {
  private String id;
  private final String title;
  private final int level;
  private final List<SectionComponent> children = new ArrayList<>();
  private SectionNode parent;

  public SectionNode(String title, int level) {
    this.title = title;
    this.level = level;
  }

  public void add(SectionComponent component) {
    if (component == null) return;
    if (component instanceof SectionNode child) child.parent = this;
    children.add(component);
  }

  public String getId() { return id; }
  public void setId(String id) { this.id = id; }
  public String getTitle() { return title; }
  public int getLevel() { return level; }
  public SectionNode getParent() { return parent; }
  public List<SectionComponent> getChildren() { return Collections.unmodifiableList(children); }

  public List<TextBlock> getTextBlocks() {
    return children.stream().filter(TextBlock.class::isInstance).map(TextBlock.class::cast).toList();
  }

  public List<SectionNode> getSectionChildren() {
    return children.stream().filter(SectionNode.class::isInstance).map(SectionNode.class::cast).toList();
  }

  /** 当前章节直接拥有的正文，不包含子章节。 */
  public String getOwnText() {
    return getTextBlocks().stream().map(TextBlock::getPlainText).filter(t -> !t.isBlank())
        .collect(Collectors.joining("\n\n"));
  }

  public List<String> sectionPath() {
    List<String> path = new ArrayList<>();
    SectionNode cursor = this;
    while (cursor != null) {
      if (cursor.level >= 2) path.add(cursor.title);
      cursor = cursor.parent;
    }
    Collections.reverse(path);
    return path;
  }

  @Override
  public String getPlainText() {
    return children.stream()
        .map(child -> child instanceof SectionNode node
            ? node.title + (node.getPlainText().isBlank() ? "" : "\n" + node.getPlainText())
            : child.getPlainText())
        .filter(text -> text != null && !text.isBlank())
        .collect(Collectors.joining("\n\n"));
  }

  @Override
  public int getWordCount() {
    return children.stream().mapToInt(SectionComponent::getWordCount).sum();
  }
}
