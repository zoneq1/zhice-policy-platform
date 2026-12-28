package com.zhice.policy.knowledge;

import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.knowledge.KnowledgeDtos.CreateCategory;
import com.zhice.policy.knowledge.KnowledgeDtos.CreateDocument;
import com.zhice.policy.knowledge.KnowledgeDtos.PublishDocument;
import com.zhice.policy.knowledge.KnowledgeDtos.UpdateDocument;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/")
public class KnowledgeController {
  private final KnowledgeService knowledge;

  public KnowledgeController(KnowledgeService knowledge) {
    this.knowledge = knowledge;
  }

  @GetMapping("categories")
  public Map<String, Object> categories() {
    return Map.of("items", knowledge.listCategories());
  }

  @PostMapping("categories")
  @PreAuthorize("hasRole('ADMIN')")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> createCategory(@Valid @RequestBody CreateCategory dto) {
    return knowledge.createCategory(dto);
  }

  @GetMapping("documents")
  public Map<String, Object> documents(@RequestParam(required = false) String status,
                                       @RequestParam(required = false) String categoryId,
                                       @RequestParam(required = false) String keyword,
                                       @AuthenticationPrincipal AuthUser user) {
    return Map.of("items", knowledge.listDocuments(status, categoryId, keyword, user));
  }

  @PostMapping("documents")
  @PreAuthorize("hasRole('ADMIN')")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> createDocument(@Valid @RequestBody CreateDocument dto,
                                            @AuthenticationPrincipal AuthUser user) {
    return knowledge.createDocument(dto, user);
  }

  @GetMapping("documents/{id}")
  public Map<String, Object> document(@PathVariable String id, @AuthenticationPrincipal AuthUser user) {
    return knowledge.getDocument(id, user);
  }

  @PatchMapping("documents/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  public Map<String, Object> updateDocument(@PathVariable String id, @Valid @RequestBody UpdateDocument dto,
                                            @AuthenticationPrincipal AuthUser user) {
    return knowledge.updateDocument(id, dto, user);
  }

  @PostMapping("documents/{id}/publish")
  @PreAuthorize("hasRole('ADMIN')")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> publish(@PathVariable String id,
                                     @Valid @RequestBody(required = false) PublishDocument dto,
                                     @AuthenticationPrincipal AuthUser user) {
    return knowledge.publishDocument(id, dto == null ? null : dto.changeNote(), user);
  }

  @PostMapping("documents/{id}/unpublish")
  @PreAuthorize("hasRole('ADMIN')")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> unpublish(@PathVariable String id, @AuthenticationPrincipal AuthUser user) {
    return knowledge.unpublishDocument(id, user);
  }

  @DeleteMapping("documents/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  public Map<String, Object> remove(@PathVariable String id, @AuthenticationPrincipal AuthUser user) {
    return knowledge.deleteDocument(id, user);
  }

  @GetMapping("documents/{id}/versions")
  public Map<String, Object> versions(@PathVariable String id, @AuthenticationPrincipal AuthUser user) {
    knowledge.getDocument(id, user);
    return Map.of("items", knowledge.listVersions(id));
  }

  @GetMapping("documents/{id}/versions/{version}")
  public Map<String, Object> version(@PathVariable String id, @PathVariable int version,
                                     @AuthenticationPrincipal AuthUser user) {
    knowledge.getDocument(id, user);
    return knowledge.getVersion(id, version);
  }
}
