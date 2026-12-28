package com.zhice.policy.assistant.answering;

import com.zhice.policy.config.AppConfig;
import com.zhice.policy.search.SearchHit;
import com.zhice.policy.search.TextTokenizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;
import org.springframework.stereotype.Component;

@Component
public class LocalExtractiveGateway implements AnswerGateway {
  private final AppConfig config = AppConfig.getInstance();

  @Override
  public String name() {
    return "local-extractive";
  }

  @Override
  public void stream(AnswerRequest request, Consumer<GatewayChunk> emit) {
    emit.accept(GatewayChunk.meta(name(), false, null, null));
    String text = buildExtractiveAnswer(request);
    for (int index = 0; index < text.length(); index += 10) {
      emit.accept(GatewayChunk.delta(text.substring(index, Math.min(text.length(), index + 10))));
      if (config.qa().streamDelayMs() > 0) {
        try {
          Thread.sleep(config.qa().streamDelayMs());
        } catch (InterruptedException ex) {
          Thread.currentThread().interrupt();
          throw new RuntimeException("回答流被中断", ex);
        }
      }
    }
  }

  private record Chosen(String sentence, int index, int score) {}

  public static String buildExtractiveAnswer(AnswerRequest request) {
    if (request.citations().isEmpty()) return PromptBuilder.NO_CONTEXT_ANSWER;
    List<String> queryTokens = TextTokenizer.uniqueTokens(request.question());
    List<Chosen> chosen = new ArrayList<>();
    Set<String> seen = new LinkedHashSet<>();
    int max = Math.min(3, request.citations().size());
    for (int index = 0; index < max; index++) {
      SearchHit hit = request.citations().get(index);
      String normalized = hit.content().replaceAll("\\s+", " ");
      String[] sentences = normalized.split("(?<=[。！？；])|\\n+");
      record Ranked(String sentence, int score) {}
      List<Ranked> ranked = new ArrayList<>();
      for (String rawSentence : sentences) {
        String sentence = rawSentence.trim();
        if (sentence.codePointCount(0, sentence.length()) < 6) continue;
        String lower = sentence.toLowerCase();
        int score = 0;
        for (String token : queryTokens) if (lower.contains(token)) score++;
        ranked.add(new Ranked(sentence, score));
      }
      ranked.sort(Comparator.comparingInt(Ranked::score).reversed());
      List<Ranked> eligible = new ArrayList<>();
      for (Ranked item : ranked) {
        if (index == 0 || item.score() > 0) eligible.add(item);
      }
      int take = index == 0 ? 2 : 1;
      for (int i = 0; i < Math.min(take, eligible.size()); i++) {
        Ranked item = eligible.get(i);
        String key = item.sentence().length() > 36 ? item.sentence().substring(0, 36) : item.sentence();
        if (!seen.add(key)) continue;
        String sentence = item.sentence().length() > 180
            ? item.sentence().substring(0, 178) + "…" : item.sentence();
        chosen.add(new Chosen(sentence, index + 1, item.score()));
      }
    }
    if (chosen.isEmpty()) {
      SearchHit first = request.citations().get(0);
      String excerpt = first.content().length() > 200 ? first.content().substring(0, 200) : first.content();
      return String.join("\n",
          "检索到《" + first.documentTitle() + "》中的相关章节，但摘要句与问题的重合度较低。建议直接阅读原文：",
          "",
          "《" + first.documentTitle() + "》 · " + String.join(" / ", first.path()),
          "[" + excerpt + "…]",
          "",
          "以上内容来自知识库原文 [1]。如果这不是你要找的制度，请补充具体场景后再提问。");
    }
    chosen.sort(Comparator.comparingInt(Chosen::score).reversed());
    List<String> lines = new ArrayList<>();
    for (int i = 0; i < Math.min(4, chosen.size()); i++) {
      Chosen item = chosen.get(i);
      lines.add("- " + item.sentence() + " [" + item.index() + "]");
    }
    List<String> answer = new ArrayList<>();
    answer.add("根据已发布的制度，可以确认以下要点：");
    answer.add("");
    answer.addAll(lines);
    answer.add("");
    answer.add("以上为知识库原文摘录。具体办理条件与流程以所引用的完整章节为准。");
    return String.join("\n", answer);
  }
}
