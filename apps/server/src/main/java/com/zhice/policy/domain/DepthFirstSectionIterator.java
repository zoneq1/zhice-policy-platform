package com.zhice.policy.domain;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;

/** 迭代器模式：调用方只通过 hasNext/next 访问章节，不需要接触 children。 */
public class DepthFirstSectionIterator {
  private final Deque<SectionNode> stack = new ArrayDeque<>();

  public DepthFirstSectionIterator(SectionNode root) {
    pushReversed(root.getSectionChildren());
  }

  private void pushReversed(List<SectionNode> nodes) {
    for (int i = nodes.size() - 1; i >= 0; i--) stack.push(nodes.get(i));
  }

  public boolean hasNext() {
    return !stack.isEmpty();
  }

  public SectionNode next() {
    if (stack.isEmpty()) throw new IllegalStateException("章节迭代器已到末尾");
    SectionNode node = stack.pop();
    pushReversed(node.getSectionChildren());
    return node;
  }

  public static List<SectionNode> collectSections(SectionNode root) {
    List<SectionNode> result = new java.util.ArrayList<>();
    DepthFirstSectionIterator iterator = new DepthFirstSectionIterator(root);
    while (iterator.hasNext()) result.add(iterator.next());
    return result;
  }
}
