package com.zhice.policy.auth;

import com.zhice.policy.entity.User;

public record AuthUser(String id, String name, String email, String role, String createdAt) {
  public static AuthUser from(User user) {
    return new AuthUser(user.getId(), user.getName(), user.getEmail(), user.getRole(), user.getCreatedAt());
  }

  public boolean isAdmin() {
    return "admin".equals(role);
  }
}
