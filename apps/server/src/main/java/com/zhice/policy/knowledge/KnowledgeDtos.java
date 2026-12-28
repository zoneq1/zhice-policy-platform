package com.zhice.policy.knowledge;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class KnowledgeDtos {
  private KnowledgeDtos() {}

  public record CreateDocument(
      @NotBlank(message = "请输入制度标题")
      @Size(min = 2, max = 80, message = "制度标题长度应为 2–80 个字符") String title,
      @NotBlank(message = "请选择知识分类") String categoryId,
      @Size(max = 220, message = "摘要不能超过 220 个字符") String summary,
      @Size(max = 8, message = "最多添加 8 个标签") List<String> tags,
      @NotBlank(message = "请输入制度正文")
      @Size(min = 20, max = 100000, message = "制度正文至少需要 20 个字符") String content,
      @Size(max = 200, message = "修订说明不能超过 200 个字符") String changeNote) {}

  public record UpdateDocument(
      @Size(min = 2, max = 80, message = "制度标题长度应为 2–80 个字符") String title,
      String categoryId,
      @Size(max = 220, message = "摘要不能超过 220 个字符") String summary,
      @Size(max = 8, message = "最多添加 8 个标签") List<String> tags,
      @Size(min = 20, max = 100000, message = "制度正文至少需要 20 个字符") String content,
      @Size(max = 200, message = "修订说明不能超过 200 个字符") String changeNote) {}

  public record PublishDocument(@Size(max = 200, message = "修订说明不能超过 200 个字符") String changeNote) {}

  public record CreateCategory(
      @NotBlank(message = "请输入分类名称")
      @Size(min = 2, max = 20, message = "分类名称长度应为 2–20 个字符") String name,
      @NotBlank(message = "请输入分类说明")
      @Size(min = 2, max = 60, message = "分类说明长度应为 2–60 个字符") String description,
      @Size(min = 2, max = 30, message = "主题色应为 2–30 个字符") String accent) {}
}
