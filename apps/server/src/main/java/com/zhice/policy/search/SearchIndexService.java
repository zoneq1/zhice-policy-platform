package com.zhice.policy.search;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.Times;
import com.zhice.policy.domain.DepthFirstSectionIterator;
import com.zhice.policy.domain.SectionNode;
import com.zhice.policy.domain.TextBlock;
import com.zhice.policy.mapper.ReadMapper;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * 倒排索引。索引构建只通过 Iterator 读取组合树，不直接遍历 SectionNode.children。
 */
@Service
public class SearchIndexService {
  private record IndexedSection(String sectionId, String documentId, String documentTitle,
      String categoryId, String categoryName, String sectionTitle, List<String> path, String content,
      int wordCount) {}

  private record Position(List<IndexedSection> sections) {}

  private final ReadMapper readMapper;
  private final ObjectMapper objectMapper;
  private final Map<String, Set<String>> postings = new HashMap<>();
  private final Map<String, IndexedSection> byId = new HashMap<>();
  private List<IndexedSection> sections = List.of();
  private int documentCount;
  private String lastIndexedAt;
  private boolean built;

  public SearchIndexService(ReadMapper readMapper, ObjectMapper objectMapper) {
    this.readMapper = readMapper;
    this.objectMapper = objectMapper;
  }

  public synchronized void ensureReady() {
    if (!built) rebuild();
  }

  /**
   * 从已发布制度的当前版本读取章节记录，还原成一棵组合树，再通过迭代器逐章写入倒排表。
   */
  public synchronized void rebuild() {
    postings.clear();
    byId.clear();
    List<IndexedSection> indexed = new ArrayList<>();
    List<Map<String, Object>> docs = readMapper.listPublishedDocuments();
    for (Map<String, Object> doc : docs) {
      String documentId = str(doc.get("documentId"));
      int version = number(doc.get("version"));
      Map<String, DocumentSection> sections = new LinkedHashMap<>();
      Map<String, SectionNode> nodesById = new HashMap<>();
      List<Map<String, Object>> rows = readMapper.listSections(documentId, version);
      for (Map<String, Object> row : rows) sections.put(str(row.get("id")), mapSection(row));

      // 先组树，之后只让迭代器遍历树。根节点是虚拟的 level=1 容器。
      SectionNode root = new SectionNode("", 1);
      for (var entry : sections.entrySet()) {
        DocumentSection row = entry.getValue();
        SectionNode node = new SectionNode(row.title(), row.level());
        node.setId(row.id());
        if (!row.content().isBlank()) node.add(new TextBlock(row.content()));
        nodesById.put(entry.getKey(), node);
      }
      for (var entry : sections.entrySet()) {
        DocumentSection row = entry.getValue();
        SectionNode node = nodesById.get(entry.getKey());
        if (row.parentId() != null && sections.containsKey(row.parentId())
            && nodesById.get(row.parentId()) != null) {
          nodesById.get(row.parentId()).add(node);
        } else if (row.level() > 1) {
          root.add(node);
        }
      }

      DepthFirstSectionIterator iterator = new DepthFirstSectionIterator(root);
      while (iterator.hasNext()) {
        SectionNode node = iterator.next();
        DocumentSection stored = sections.get(node.getId());
        String title = node.getTitle();
        List<String> path = node.sectionPath();
        IndexedSection section = new IndexedSection(node.getId(), documentId,
            str(doc.get("documentTitle")), str(doc.get("categoryId")), str(doc.get("categoryName")),
            title, path, node.getOwnText(), stored == null ? 0 : stored.wordCount());
        indexed.add(section);
        byId.put(section.sectionId(), section);
        String titleArea = (section.documentTitle() + " " + String.join(" ", path)).toLowerCase();
        String body = section.content().toLowerCase();
        Set<String> tokens = new HashSet<>(TextTokenizer.tokenize(titleArea + " " + body));
        for (String token : tokens) {
          postings.computeIfAbsent(token, key -> new HashSet<>()).add(section.sectionId());
        }
      }
    }
    this.sections = indexed;
    this.documentCount = docs.size();
    this.lastIndexedAt = Times.now();
    this.built = true;
  }

  public synchronized List<SearchHit> search(String question, int limit, String categoryId) {
    ensureReady();
    List<String> queryTokens = TextTokenizer.uniqueTokens(question);
    if (queryTokens.isEmpty() || sections.isEmpty()) return List.of();
    Set<String> candidateIds = new HashSet<>();
    for (String token : queryTokens) candidateIds.addAll(postings.getOrDefault(token, Set.of()));

    List<SearchHit> hits = new ArrayList<>();
    int totalSections = sections.size();
    for (String id : candidateIds) {
      IndexedSection section = byId.get(id);
      if (section == null) continue;
      if (categoryId != null && !categoryId.isBlank() && !section.categoryId().equals(categoryId)) continue;
      String titleArea = (section.documentTitle() + " " + String.join(" ", section.path())).toLowerCase();
      String body = section.content().toLowerCase();
      double score = 0;
      for (String token : queryTokens) {
        int titleHits = TextTokenizer.countOccurrences(titleArea, token);
        int bodyHits = TextTokenizer.countOccurrences(body, token);
        int df = postings.getOrDefault(token, Set.of()).size();
        double idf = Math.log(1 + (totalSections - df + 0.5) / (df + 0.5));
        score += (Math.min(titleHits, 3) * 3.0 + Math.min(bodyHits, 5)) * idf;
      }
      if (score <= 0) continue;
      score = score / (1 + Math.log10(Math.max(10, section.wordCount())) / 10.0);
      score = Math.round(score * 10) / 10.0;
      if (score <= 0) continue;
      hits.add(new SearchHit(section.sectionId(), section.documentId(), section.documentTitle(),
          section.categoryId(), section.categoryName(), section.sectionTitle(), section.path(),
          section.content(), section.wordCount(), score));
    }
    hits.sort(Comparator.comparingDouble(SearchHit::score).reversed());
    if (hits.isEmpty()) return List.of();
    double cutoff = hits.get(0).score() * 0.22;
    List<SearchHit> result = new ArrayList<>();
    for (SearchHit hit : hits) {
      if (hit.score() < cutoff || result.size() >= limit) break;
      result.add(hit);
    }
    return result;
  }

  public synchronized Map<String, Object> stats() {
    ensureReady();
    Map<String, Object> stats = new LinkedHashMap<>();
    stats.put("documents", documentCount);
    stats.put("sections", sections.size());
    stats.put("terms", postings.size());
    stats.put("lastIndexedAt", lastIndexedAt);
    return stats;
  }

  private record DocumentSection(String id, String parentId, String title, int level, String content,
      int wordCount) {}

  private DocumentSection mapSection(Map<String, Object> row) {
    return new DocumentSection(str(row.get("id")), nullable(row.get("parentId")), str(row.get("title")),
        number(row.get("level")), str(row.get("content")), number(row.get("wordCount")));
  }

  private static String str(Object value) {
    return value == null ? "" : String.valueOf(value);
  }

  private static String nullable(Object value) {
    return value == null ? null : String.valueOf(value);
  }

  private static int number(Object value) {
    return value == null ? 0 : ((Number) value).intValue();
  }
}
