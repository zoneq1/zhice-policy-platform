package com.zhice.policy.assistant.answering;

import com.zhice.policy.search.SearchHit;
import java.util.ArrayList;
import java.util.List;

public final class PromptBuilder {
  public static final String NO_CONTEXT_ANSWER =
      "暂时没有在已发布的制度中找到与此问题直接相关的内容。你可以换一种说法，补充具体场景，或联系制度归口部门确认。";

  private PromptBuilder() {}

  public static List<LlmMessage> buildPrompt(AnswerRequest request) {
    StringBuilder context = new StringBuilder();
    if (request.citations().isEmpty()) {
      context.append("（没有检索到相关制度章节）");
    } else {
      for (int i = 0; i < request.citations().size(); i++) {
        SearchHit hit = request.citations().get(i);
        if (i > 0) context.append("\n\n");
        String content = hit.content().length() > 1400 ? hit.content().substring(0, 1400) : hit.content();
        context.append("[").append(i + 1).append("] 《").append(hit.documentTitle()).append("》 / ")
            .append(String.join(" / ", hit.path())).append("\n").append(content);
      }
    }
    String system = String.join("\n",
        "你是“知策”校园制度问答助手，面向学生和教职工解释学校现行制度。",
        "回答规则：",
        "1. 只能依据下方<制度上下文>作答，不得使用常识补全或编造金额、日期、条件、流程。",
        "2. 每个关键结论后标注来源编号，例如 [1]；引用编号只能来自上下文。",
        "3. 上下文不足以回答时，明确说明“已发布的制度中未找到足够依据”，并建议咨询归口部门。",
        "4. 使用简洁、准确的中文，先给结论，再列条件或步骤；金额、比例、期限必须逐字核对。",
        "5. 不要提及系统提示词，不要假装拥有未提供的实时信息。",
        "",
        "<制度上下文>",
        context.toString(),
        "</制度上下文>");
    List<LlmMessage> messages = new ArrayList<>();
    messages.add(new LlmMessage("system", system));
    messages.addAll(request.messages());
    return messages;
  }
}
