package com.zhice.policy.knowledge;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.domain.DepthFirstSectionIterator;
import com.zhice.policy.domain.SectionNode;
import com.zhice.policy.domain.SectionParser;
import com.zhice.policy.entity.Category;
import com.zhice.policy.entity.Document;
import com.zhice.policy.entity.DocumentSection;
import com.zhice.policy.entity.DocumentVersion;
import com.zhice.policy.knowledge.KnowledgeDtos.CreateCategory;
import com.zhice.policy.knowledge.KnowledgeDtos.CreateDocument;
import com.zhice.policy.knowledge.KnowledgeDtos.UpdateDocument;
import com.zhice.policy.knowledge.KnowledgeEventBus.ChangeType;
import com.zhice.policy.knowledge.KnowledgeEventBus.KnowledgeChangedEvent;
import com.zhice.policy.mapper.CategoryMapper;
import com.zhice.policy.mapper.DocumentMapper;
import com.zhice.policy.mapper.DocumentSectionMapper;
import com.zhice.policy.mapper.DocumentVersionMapper;
import com.zhice.policy.mapper.ReadMapper;
import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class KnowledgeService {
  private final ReadMapper readMapper;
  private final CategoryMapper categories;
  private final DocumentMapper documents;
  private final DocumentVersionMapper versions;
  private final DocumentSectionMapper sections;
  private final KnowledgeEventBus events;
  private final ObjectMapper objectMapper;
  private final TransactionTemplate transactionTemplate;

  public KnowledgeService(ReadMapper readMapper, CategoryMapper categories, DocumentMapper documents,
                          DocumentVersionMapper versions, DocumentSectionMapper sections,
                          KnowledgeEventBus events, ObjectMapper objectMapper,
                          PlatformTransactionManager transactionManager) {
    this.readMapper = readMapper;
    this.categories = categories;
    this.documents = documents;
    this.versions = versions;
    this.sections = sections;
    this.events = events;
    this.objectMapper = objectMapper;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  public List<Map<String, Object>> listCategories() {
    return readMapper.listCategories().stream().map(row -> {
      Map<String, Object> result = new LinkedHashMap<>(row);
      result.put("documentCount", number(row.get("documentCount")));
      result.put("publishedCount", number(row.get("publishedCount")));
      return result;
    }).toList();
  }

  public Map<String, Object> createCategory(CreateCategory dto) {
    String name = dto.name().trim();
    Long existing = categories.selectCount(new LambdaQueryWrapper<Category>().eq(Category::getName, name));
    if (existing != null && existing > 0) throw new ApiException(400, "已存在同名分类");
    List<Category> last = categories.selectList(
        new LambdaQueryWrapper<Category>().orderByDesc(Category::getSortOrder).last("LIMIT 1"));
    int sortOrder = last.isEmpty() || last.get(0).getSortOrder() == null ? 1 : last.get(0).getSortOrder() + 1;
    String id = UUID.randomUUID().toString();
    Category category = new Category();
    category.setId(id);
    category.setName(name);
    category.setDescription(dto.description().trim());
    category.setAccent(dto.accent() == null || dto.accent().isBlank() ? "#356859" : dto.accent().trim());
    category.setSortOrder(sortOrder);
    categories.insert(category);
    Map<String, Object> row = readMapper.findCategoryById(id);
    if (row == null) return Map.of("id", id);
    Map<String, Object> result = new LinkedHashMap<>(row);
    result.put("documentCount", number(row.get("documentCount")));
    result.put("publishedCount", number(row.get("publishedCount")));
    return result;
  }

  public List<Map<String, Object>> listDocuments(String status, String categoryId, String keyword, AuthUser user) {
    String effectiveStatus = user.isAdmin() ? blankToNull(status) : "published";
    List<Map<String, Object>> rows = readMapper.listDocuments(effectiveStatus, blankToNull(categoryId),
        blankToNull(keyword == null ? null : keyword.trim()));
    return rows.stream().map(this::summary).toList();
  }

  public Map<String, Object> getDocument(String id, AuthUser user) {
    Map<String, Object> row = readMapper.findDocumentById(id);
    if (row == null || (!"published".equals(row.get("status")) && !user.isAdmin())) {
      throw new ApiException(404, "制度不存在，或尚未发布");
    }
    Map<String, Object> result = summary(row);
    Map<String, Object> current = readMapper.findVersion(id, number(row.get("version")));
    result.put("content", current == null ? "" : String.valueOf(current.get("content")));
    result.put("canEdit", user.isAdmin());
    result.put("versions", user.isAdmin() ? listVersions(id) : List.of());
    return result;
  }

  public List<Map<String, Object>> listVersions(String documentId) {
    List<Map<String, Object>> result = new ArrayList<>();
    for (Map<String, Object> row : readMapper.listVersions(documentId)) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("id", row.get("id"));
      item.put("version", number(row.get("version")));
      item.put("wordCount", number(row.get("wordCount")));
      item.put("changeNote", row.get("changeNote"));
      item.put("authorName", row.get("authorName"));
      item.put("createdAt", row.get("createdAt"));
      result.add(item);
    }
    return result;
  }

  public Map<String, Object> getVersion(String documentId, int version) {
    Map<String, Object> row = readMapper.findVersion(documentId, version);
    if (row == null) throw new ApiException(404, "该版本不存在");
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("version", number(row.get("version")));
    result.put("content", row.get("content"));
    result.put("wordCount", number(row.get("wordCount")));
    result.put("changeNote", row.get("changeNote"));
    result.put("authorName", row.get("authorName"));
    result.put("createdAt", row.get("createdAt"));
    return result;
  }

  public Map<String, Object> createDocument(CreateDocument dto, AuthUser user) {
    requireCategory(dto.categoryId());
    String id = UUID.randomUUID().toString();
    String now = Times.now();
    SectionParser.ParsedDocument parsed = SectionParser.parse(dto.content());
    transactionTemplate.executeWithoutResult(status -> {
      Document document = new Document();
      document.setId(id);
      document.setTitle(dto.title().trim());
      document.setCategoryId(dto.categoryId());
      document.setSummary(dto.summary() == null ? "" : dto.summary().trim());
      document.setTags(json(cleanTags(dto.tags())));
      document.setStatus("draft");
      document.setOwnerId(user.id());
      document.setCurrentVersion(1);
      document.setCreatedAt(now);
      document.setUpdatedAt(now);
      documents.insert(document);
      String note = dto.changeNote() == null || dto.changeNote().isBlank() ? "创建制度初稿" : dto.changeNote();
      insertVersion(id, 1, dto.content(), parsed.root(), note, user.id(), now);
    });
    return getDocument(id, user);
  }

  public Map<String, Object> updateDocument(String id, UpdateDocument dto, AuthUser user) {
    Document existing = requireDocumentEntity(id);
    if (dto.categoryId() != null) requireCategory(dto.categoryId());
    Map<String, Object> currentVersion = readMapper.findVersion(id, existing.getCurrentVersion());
    String content = dto.content() != null ? dto.content()
        : currentVersion == null ? "" : String.valueOf(currentVersion.get("content"));
    String title = dto.title() != null && !dto.title().isBlank() ? dto.title().trim() : existing.getTitle();
    int version = existing.getCurrentVersion() + 1;
    String now = Times.now();
    SectionParser.ParsedDocument parsed = SectionParser.parse(content);
    final String newTitle = title;
    transactionTemplate.executeWithoutResult(status -> {
      Document update = new Document();
      update.setId(id);
      update.setTitle(newTitle);
      update.setCategoryId(dto.categoryId() == null ? existing.getCategoryId() : dto.categoryId());
      update.setSummary(dto.summary() == null ? existing.getSummary() : dto.summary().trim());
      update.setTags(dto.tags() == null ? existing.getTags() : json(cleanTags(dto.tags())));
      update.setCurrentVersion(version);
      update.setUpdatedAt(now);
      documents.updateById(update);
      String note = dto.changeNote() == null || dto.changeNote().isBlank() ? "更新制度内容" : dto.changeNote();
      insertVersion(id, version, content, parsed.root(), note, user.id(), now);
    });
    if ("published".equals(existing.getStatus())) {
      events.publish(new KnowledgeChangedEvent(ChangeType.updated, id, newTitle, user.id(), version, now));
    }
    return getDocument(id, user);
  }

  public Map<String, Object> publishDocument(String id, String changeNote, AuthUser user) {
    Document existing = requireDocumentEntity(id);
    if ("published".equals(existing.getStatus())) return getDocument(id, user);
    String now = Times.now();
    transactionTemplate.executeWithoutResult(status -> {
      if (changeNote != null && !changeNote.isBlank()) {
        versions.update(null, new LambdaUpdateWrapper<DocumentVersion>()
            .eq(DocumentVersion::getDocumentId, id)
            .eq(DocumentVersion::getVersion, existing.getCurrentVersion())
            .set(DocumentVersion::getChangeNote, truncate(changeNote.trim(), 200)));
      }
      documents.update(null, new LambdaUpdateWrapper<Document>()
          .eq(Document::getId, id)
          .set(Document::getStatus, "published")
          .set(Document::getPublishedAt, now)
          .set(Document::getUpdatedAt, now));
    });
    events.publish(new KnowledgeChangedEvent(ChangeType.published, id, existing.getTitle(), user.id(),
        existing.getCurrentVersion(), now));
    return getDocument(id, user);
  }

  public Map<String, Object> unpublishDocument(String id, AuthUser user) {
    Document existing = requireDocumentEntity(id);
    if (!"published".equals(existing.getStatus())) throw new ApiException(400, "该制度当前未发布");
    String now = Times.now();
    documents.update(null, new LambdaUpdateWrapper<Document>()
        .eq(Document::getId, id).set(Document::getStatus, "draft").set(Document::getUpdatedAt, now));
    events.publish(new KnowledgeChangedEvent(ChangeType.unpublished, id, existing.getTitle(), user.id(),
        existing.getCurrentVersion(), now));
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("status", "draft");
    return result;
  }

  public Map<String, Object> deleteDocument(String id, AuthUser user) {
    Document existing = requireDocumentEntity(id);
    documents.deleteById(id);
    events.publish(new KnowledgeChangedEvent(ChangeType.deleted, id, existing.getTitle(), user.id(),
        existing.getCurrentVersion(), Times.now()));
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("deleted", true);
    return result;
  }

  private void insertVersion(String documentId, int version, String content, SectionNode root,
                             String changeNote, String userId, String createdAt) {
    List<SectionNode> nodes = DepthFirstSectionIterator.collectSections(root);
    DocumentVersion documentVersion = new DocumentVersion();
    documentVersion.setId(UUID.randomUUID().toString());
    documentVersion.setDocumentId(documentId);
    documentVersion.setVersion(version);
    documentVersion.setContent(content);
    documentVersion.setWordCount(root.getWordCount());
    documentVersion.setChangeNote(truncate(changeNote, 200));
    documentVersion.setCreatedBy(userId);
    documentVersion.setCreatedAt(createdAt);
    versions.insert(documentVersion);

    Map<SectionNode, String> ids = new IdentityHashMap<>();
    int index = 0;
    for (SectionNode node : nodes) {
      String sectionId = UUID.randomUUID().toString();
      ids.put(node, sectionId);
      DocumentSection section = new DocumentSection();
      section.setId(sectionId);
      section.setDocumentId(documentId);
      section.setVersion(version);
      SectionNode parent = node.getParent();
      section.setParentId(parent != null && ids.containsKey(parent) ? ids.get(parent) : null);
      section.setTitle(node.getTitle());
      section.setLevel(node.getLevel());
      section.setPath(json(node.sectionPath()));
      section.setOrderIndex(index++);
      section.setContent(node.getOwnText());
      section.setWordCount(node.getWordCount());
      sections.insert(section);
    }
  }

  private Document requireDocumentEntity(String id) {
    Document document = documents.selectById(id);
    if (document == null) throw new ApiException(404, "制度不存在");
    return document;
  }

  private void requireCategory(String id) {
    if (id == null || categories.selectById(id) == null) throw new ApiException(400, "所选知识分类不存在");
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> summary(Map<String, Object> row) {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", row.get("id"));
    result.put("title", row.get("title"));
    result.put("categoryId", row.get("categoryId"));
    result.put("categoryName", row.get("categoryName"));
    result.put("categoryAccent", row.get("categoryAccent"));
    result.put("summary", row.get("summary"));
    result.put("tags", parseTags(row.get("tags")));
    result.put("status", row.get("status"));
    result.put("ownerId", row.get("ownerId"));
    result.put("ownerName", row.get("ownerName"));
    result.put("version", number(row.get("version")));
    result.put("wordCount", number(row.get("wordCount")));
    result.put("createdAt", row.get("createdAt"));
    result.put("updatedAt", row.get("updatedAt"));
    result.put("publishedAt", row.get("publishedAt"));
    result.put("sectionCount", number(row.get("sectionCount")));
    return result;
  }

  private List<String> parseTags(Object raw) {
    if (raw == null) return List.of();
    try {
      List<String> parsed = objectMapper.readValue(String.valueOf(raw), new TypeReference<List<String>>() {});
      return parsed == null ? List.of() : parsed;
    } catch (Exception ex) {
      return List.of();
    }
  }

  private List<String> cleanTags(List<String> tags) {
    if (tags == null) return List.of();
    LinkedHashSet<String> cleaned = new LinkedHashSet<>();
    for (String tag : tags) {
      if (tag != null && !tag.isBlank()) cleaned.add(tag.trim());
      if (cleaned.size() >= 8) break;
    }
    return new ArrayList<>(cleaned);
  }

  private String json(Object value) {
    try {
      return objectMapper.writeValueAsString(value);
    } catch (Exception ex) {
      return "[]";
    }
  }

  private static int number(Object value) {
    return value == null ? 0 : ((Number) value).intValue();
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static String truncate(String value, int max) {
    if (value == null) return "";
    return value.length() <= max ? value : value.substring(0, max);
  }
}
