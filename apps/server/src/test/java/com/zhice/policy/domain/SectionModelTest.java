package com.zhice.policy.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

class SectionModelTest {
  private static final String SAMPLE = """
      ## 总则
      第一条 为规范管理，制定本办法。
      ### 适用范围
      本条例适用于全体在校学生。
      ## 办理流程
      学生提交申请，学院审核后公示。
      """;

  @Test
  void compositeTreatsSectionsAndParagraphsUniformly() {
    SectionParser.ParsedDocument parsed = SectionParser.parse(SAMPLE);
    List<SectionNode> top = parsed.root().getSectionChildren();

    assertEquals(2, top.size());
    assertEquals("总则", top.get(0).getTitle());
    assertEquals(1, top.get(0).getSectionChildren().size());
    assertEquals("本条例适用于全体在校学生。", top.get(0).getSectionChildren().get(0).getOwnText());
    assertTrue(top.get(1).getPlainText().contains("学院审核后公示"));
    assertEquals(
        top.get(0).getWordCount() + top.get(1).getWordCount(),
        parsed.root().getWordCount());
  }

  @Test
  void iteratorVisitsSectionsInDepthFirstDocumentOrder() {
    SectionParser.ParsedDocument parsed = SectionParser.parse(SAMPLE);
    List<String> paths = DepthFirstSectionIterator.collectSections(parsed.root()).stream()
        .map(node -> String.join(" / ", node.sectionPath()))
        .toList();

    assertEquals(List.of("总则", "总则 / 适用范围", "办理流程"), paths);
  }

  @Test
  void plainParagraphsStillBecomeAReadableFullTextSection() {
    SectionParser.ParsedDocument parsed = SectionParser.parse("没有 Markdown 标题的一段制度正文。");

    assertEquals(1, parsed.root().getSectionChildren().size());
    assertEquals("全文", parsed.root().getSectionChildren().get(0).getTitle());
    assertTrue(parsed.root().getPlainText().contains("没有 Markdown 标题"));
  }

  @Test
  void iteratorRejectsReadingPastTheEnd() {
    SectionParser.ParsedDocument parsed = SectionParser.parse(SAMPLE);
    DepthFirstSectionIterator iterator = new DepthFirstSectionIterator(parsed.root());
    while (iterator.hasNext()) iterator.next();

    assertThrows(IllegalStateException.class, iterator::next);
  }
}
