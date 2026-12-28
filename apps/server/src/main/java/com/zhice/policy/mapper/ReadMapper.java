package com.zhice.policy.mapper;

import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** 读模型查询。写操作统一走 MyBatis-Plus 的 BaseMapper。 */
public interface ReadMapper {

  @Select("""
      SELECT c.id, c.name, c.description, c.accent,
             COUNT(d.id) AS documentCount,
             COALESCE(SUM(CASE WHEN d.status = 'published' THEN 1 ELSE 0 END), 0) AS publishedCount
      FROM categories c LEFT JOIN documents d ON d.category_id = c.id
      GROUP BY c.id, c.name, c.description, c.accent, c.sort_order
      ORDER BY c.sort_order ASC, c.name ASC
      """)
  List<Map<String, Object>> listCategories();

  @Select("""
      SELECT c.id, c.name, c.description, c.accent,
             COUNT(d.id) AS documentCount,
             COALESCE(SUM(CASE WHEN d.status = 'published' THEN 1 ELSE 0 END), 0) AS publishedCount
      FROM categories c LEFT JOIN documents d ON d.category_id = c.id
      WHERE c.id = #{id}
      GROUP BY c.id, c.name, c.description, c.accent, c.sort_order
      """)
  Map<String, Object> findCategoryById(@Param("id") String id);

  String SUMMARY_SELECT = """
      SELECT d.id, d.title, d.category_id AS categoryId, c.name AS categoryName,
             c.accent AS categoryAccent, d.summary, d.tags, d.status, d.owner_id AS ownerId,
             u.name AS ownerName, d.current_version AS version,
             COALESCE(v.word_count, 0) AS wordCount, d.created_at AS createdAt,
             d.updated_at AS updatedAt, d.published_at AS publishedAt,
             (SELECT COUNT(*) FROM document_sections s
               WHERE s.document_id = d.id AND s.version = d.current_version) AS sectionCount
      FROM documents d
      JOIN categories c ON c.id = d.category_id
      JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
      """;

  @Select("<script>" + SUMMARY_SELECT + """
      WHERE 1 = 1
      <if test="status != null and status != ''"> AND d.status = #{status}</if>
      <if test="categoryId != null and categoryId != ''"> AND d.category_id = #{categoryId}</if>
      <if test="keyword != null and keyword != ''">
        AND (d.title LIKE CONCAT('%', #{keyword}, '%')
          OR d.summary LIKE CONCAT('%', #{keyword}, '%')
          OR d.tags LIKE CONCAT('%', #{keyword}, '%'))
      </if>
      ORDER BY d.updated_at DESC, d.id DESC
      </script>
      """)
  List<Map<String, Object>> listDocuments(@Param("status") String status,
                                          @Param("categoryId") String categoryId,
                                          @Param("keyword") String keyword);

  @Select("""
      SELECT d.id, d.title, d.category_id AS categoryId, c.name AS categoryName,
             c.accent AS categoryAccent, d.summary, d.tags, d.status, d.owner_id AS ownerId,
             u.name AS ownerName, d.current_version AS version,
             COALESCE(v.word_count, 0) AS wordCount, d.created_at AS createdAt,
             d.updated_at AS updatedAt, d.published_at AS publishedAt,
             (SELECT COUNT(*) FROM document_sections s
               WHERE s.document_id = d.id AND s.version = d.current_version) AS sectionCount,
             v.content AS content
      FROM documents d
      JOIN categories c ON c.id = d.category_id
      JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
      WHERE d.id = #{id}
      """)
  Map<String, Object> findDocumentById(@Param("id") String id);

  @Select("""
      SELECT v.id, v.version, v.word_count AS wordCount, v.change_note AS changeNote,
             u.name AS authorName, v.created_at AS createdAt
      FROM document_versions v JOIN users u ON u.id = v.created_by
      WHERE v.document_id = #{documentId} ORDER BY v.version DESC
      """)
  List<Map<String, Object>> listVersions(@Param("documentId") String documentId);

  @Select("""
      SELECT v.id, v.version, v.content, v.word_count AS wordCount, v.change_note AS changeNote,
             u.name AS authorName, v.created_at AS createdAt
      FROM document_versions v JOIN users u ON u.id = v.created_by
      WHERE v.document_id = #{documentId} AND v.version = #{version}
      """)
  Map<String, Object> findVersion(@Param("documentId") String documentId,
                                  @Param("version") int version);

  @Select("""
      SELECT d.id AS documentId, d.title AS documentTitle, d.category_id AS categoryId,
             c.name AS categoryName, d.current_version AS version, d.published_at AS publishedAt
      FROM documents d JOIN categories c ON c.id = d.category_id
      WHERE d.status = 'published' ORDER BY d.published_at DESC, d.id DESC
      """)
  List<Map<String, Object>> listPublishedDocuments();

  @Select("""
      SELECT id, document_id AS documentId, version, parent_id AS parentId, title, level,
             path, order_index AS orderIndex, content, word_count AS wordCount
      FROM document_sections
      WHERE document_id = #{documentId} AND version = #{version}
      ORDER BY order_index ASC, id ASC
      """)
  List<Map<String, Object>> listSections(@Param("documentId") String documentId,
                                         @Param("version") int version);

  @Select("""
      SELECT c.id, c.title, c.created_at AS createdAt, c.updated_at AS updatedAt,
             (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS messageCount,
             (SELECT m.content FROM messages m WHERE m.conversation_id = c.id
               ORDER BY m.created_at DESC, m.seq DESC LIMIT 1) AS lastMessage
      FROM conversations c WHERE c.user_id = #{userId}
      ORDER BY c.updated_at DESC, c.id DESC
      """)
  List<Map<String, Object>> listConversations(@Param("userId") String userId);

  @Select("""
      SELECT id, seq, conversation_id AS conversationId, role, content, citations, provider, mode,
             latency_ms AS latencyMs, feedback, feedback_note AS feedbackNote, created_at AS createdAt
      FROM messages WHERE conversation_id = #{conversationId}
      ORDER BY created_at ASC, seq ASC
      """)
  List<Map<String, Object>> listMessages(@Param("conversationId") String conversationId);

  @Select("""
      SELECT m.id, m.seq, m.conversation_id AS conversationId, m.role, m.content, m.citations,
             m.provider, m.mode, m.latency_ms AS latencyMs, m.feedback,
             m.feedback_note AS feedbackNote, m.created_at AS createdAt
      FROM messages m JOIN conversations c ON c.id = m.conversation_id
      WHERE m.id = #{messageId} AND c.user_id = #{userId} AND m.role = 'assistant'
      """)
  Map<String, Object> findAnswerForFeedback(@Param("messageId") String messageId,
                                            @Param("userId") String userId);

  @Select("""
      SELECT
        (SELECT COUNT(*) FROM documents WHERE status = 'published') AS published,
        (SELECT COUNT(*) FROM documents WHERE status = 'draft') AS drafts,
        (SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id
           WHERE c.user_id = #{userId} AND m.role = 'user') AS myQuestions,
        (SELECT COUNT(*) FROM conversations WHERE user_id = #{userId}) AS myConversations,
        (SELECT COUNT(*) FROM messages WHERE role = 'user') AS totalQuestions,
        (SELECT COUNT(*) FROM messages WHERE role = 'assistant') AS answered,
        (SELECT COUNT(*) FROM conversations) AS conversations,
        (SELECT COUNT(*) FROM messages WHERE role = 'user'
           AND created_at >= #{todayStart} AND created_at < #{tomorrowStart}) AS todayQuestions
      """)
  Map<String, Object> dashboardCounts(@Param("userId") String userId,
                                      @Param("todayStart") String todayStart,
                                      @Param("tomorrowStart") String tomorrowStart);

  @Select("""
      SELECT COALESCE(SUM(CASE WHEN feedback = 'up' THEN 1 ELSE 0 END), 0) AS up,
             COALESCE(SUM(CASE WHEN feedback = 'down' THEN 1 ELSE 0 END), 0) AS down
      FROM messages WHERE role = 'assistant'
      """)
  Map<String, Object> feedbackCounts();

  @Select("""
      SELECT created_at AS createdAt FROM messages
      WHERE role = 'user' AND created_at >= #{start} ORDER BY created_at ASC
      """)
  List<String> questionTimesSince(@Param("start") String start);

  @Select("""
      SELECT citations FROM messages
      WHERE role = 'assistant' AND citations IS NOT NULL AND citations <> '' AND citations <> '[]'
      ORDER BY created_at DESC, seq DESC LIMIT 200
      """)
  List<String> citationRows();

  @Select("""
      SELECT u.name AS studentName, c.title,
             (SELECT m.content FROM messages m
               WHERE m.conversation_id = c.id AND m.role = 'user'
               ORDER BY m.created_at ASC, m.seq ASC LIMIT 1) AS question,
             (SELECT m.content FROM messages m
               WHERE m.conversation_id = c.id AND m.role = 'assistant'
               ORDER BY m.created_at DESC, m.seq DESC LIMIT 1) AS answer
      FROM conversations c JOIN users u ON u.id = c.user_id
      WHERE c.id = #{id}
      """)
  Map<String, Object> findConversationSnapshot(@Param("id") String id);

  @Select("""
      <script>
      SELECT s.id AS sectionId, s.document_id AS documentId, d.title AS documentTitle,
             s.title AS sectionTitle
      FROM document_sections s JOIN documents d ON d.id = s.document_id
      WHERE s.id IN
        <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
      </script>
      """)
  List<Map<String, Object>> findSectionSources(@Param("ids") List<String> ids);

  @Select("""
      SELECT a.id, a.actor_id AS actorId, COALESCE(u.name, '系统') AS actorName, a.action,
             a.entity_type AS entityType, a.entity_id AS entityId, a.detail, a.created_at AS createdAt
      FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC, a.id DESC LIMIT #{limit}
      """)
  List<Map<String, Object>> auditLogs(@Param("limit") int limit);

  @Select("""
      SELECT id, type, title, body, link, read_at AS readAt, created_at AS createdAt
      FROM notifications ORDER BY created_at DESC, id DESC LIMIT 30
      """)
  List<Map<String, Object>> recentNotifications();
}
