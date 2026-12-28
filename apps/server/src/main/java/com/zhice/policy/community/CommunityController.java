package com.zhice.policy.community;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/")
public class CommunityController {
  private final CommunityService community;

  public CommunityController(CommunityService community) {
    this.community = community;
  }

  @GetMapping("/notifications")
  public Map<String, Object> notifications() {
    return community.notifications();
  }

  @PostMapping("/notifications/read-all")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> readAll() {
    return community.markAllRead();
  }

  @PostMapping("/notifications/{id}/read")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> read(@PathVariable String id) {
    return community.markRead(id);
  }

  @GetMapping("/audit-logs")
  @PreAuthorize("hasRole('ADMIN')")
  public Map<String, Object> auditLogs() {
    return community.auditLogs();
  }
}
