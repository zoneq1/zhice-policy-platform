package com.zhice.policy.seed;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.common.Times;
import com.zhice.policy.config.AppConfig;
import com.zhice.policy.entity.Category;
import com.zhice.policy.entity.User;
import com.zhice.policy.knowledge.KnowledgeDtos.CreateDocument;
import com.zhice.policy.knowledge.KnowledgeService;
import com.zhice.policy.mapper.CategoryMapper;
import com.zhice.policy.mapper.UserMapper;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class SeedRunner implements ApplicationRunner {
  private static final Logger log = LoggerFactory.getLogger(SeedRunner.class);

  public record SeedCategory(String name, String description, String accent, int sortOrder) {}
  public record SeedDocument(String title, String category, String summary, List<String> tags, String content) {}
  public record SeedData(List<SeedCategory> categories, List<SeedDocument> documents) {}

  private final UserMapper users;
  private final CategoryMapper categories;
  private final KnowledgeService knowledge;
  private final PasswordEncoder passwordEncoder;
  private final ObjectMapper objectMapper;

  public SeedRunner(UserMapper users, CategoryMapper categories, KnowledgeService knowledge,
                    PasswordEncoder passwordEncoder, ObjectMapper objectMapper) {
    this.users = users;
    this.categories = categories;
    this.knowledge = knowledge;
    this.passwordEncoder = passwordEncoder;
    this.objectMapper = objectMapper;
  }

  @Override
  public void run(ApplicationArguments args) throws Exception {
    if (!AppConfig.getInstance().seedDemo()) return;
    Long existing = users.selectCount(null);
    if (existing != null && existing > 0) return;

    SeedData data;
    try (InputStream input = new ClassPathResource("seed-data.json").getInputStream()) {
      data = objectMapper.readValue(input, SeedData.class);
    }

    String now = Times.now();
    User admin = newUser("admin@zhice.local", "知策管理员", "Zhice@2026", "admin", now);
    User student = newUser("student@zhice.local", "林同学", "Student@2026", "member", now);
    users.insert(admin);
    users.insert(student);

    Map<String, String> categoryIds = new HashMap<>();
    for (SeedCategory seed : data.categories()) {
      Category category = new Category();
      String id = UUID.randomUUID().toString();
      category.setId(id);
      category.setName(seed.name());
      category.setDescription(seed.description());
      category.setAccent(seed.accent());
      category.setSortOrder(seed.sortOrder());
      categories.insert(category);
      categoryIds.put(seed.name(), id);
    }

    AuthUser actor = AuthUser.from(admin);
    for (SeedDocument seed : data.documents()) {
      Map<String, Object> created = knowledge.createDocument(new CreateDocument(
          seed.title(), categoryIds.get(seed.category()), seed.summary(), seed.tags(), seed.content(),
          "初始化示例制度"), actor);
      knowledge.publishDocument(String.valueOf(created.get("id")), "示例制度首次发布", actor);
    }
    log.info("Seeded {} published documents and 2 demo accounts.", data.documents().size());
  }

  private User newUser(String email, String name, String password, String role, String now) {
    User user = new User();
    user.setId(UUID.randomUUID().toString());
    user.setEmail(email);
    user.setName(name);
    user.setPasswordHash(passwordEncoder.encode(password));
    user.setRole(role);
    user.setCreatedAt(now);
    return user;
  }
}
