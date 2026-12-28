package com.zhice.policy.assistant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AssistantDtos {
  private AssistantDtos() {}

  public record Ask(
      @NotBlank(message = "请输入问题")
      @Size(min = 2, max = 500, message = "问题长度应为 2–500 个字符") String question,
      String conversationId,
      String categoryId) {}

  public record Feedback(
      String value,
      @Size(max = 300, message = "补充说明不能超过 300 个字符") String note) {}
}
