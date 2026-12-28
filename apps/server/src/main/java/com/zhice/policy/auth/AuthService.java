package com.zhice.policy.auth;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import com.zhice.policy.entity.User;
import com.zhice.policy.mapper.UserMapper;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
  private final UserMapper users;
  private final JwtService jwt;
  private final PasswordEncoder encoder;

  public AuthService(UserMapper users, JwtService jwt, PasswordEncoder encoder) {
    this.users = users;
    this.jwt = jwt;
    this.encoder = encoder;
  }

  public AuthUser findPublicById(String id) {
    User user = users.selectById(id);
    return user == null ? null : AuthUser.from(user);
  }

  public Map<String, Object> login(String rawEmail, String password) {
    String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
    User user = users.selectOne(new LambdaQueryWrapper<User>().eq(User::getEmail, email));
    if (user == null || !encoder.matches(password, user.getPasswordHash())) {
      throw new ApiException(401, "邮箱或密码不正确");
    }
    return result(user);
  }

  @Transactional
  public Map<String, Object> register(String rawName, String rawEmail, String password) {
    String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
    String name = rawName == null ? "" : rawName.trim();
    Long existing = users.selectCount(new LambdaQueryWrapper<User>().eq(User::getEmail, email));
    if (existing != null && existing > 0) {
      throw new ApiException(409, "该邮箱已注册，可直接登录");
    }
    User user = new User();
    user.setId(UUID.randomUUID().toString());
    user.setEmail(email);
    user.setName(name);
    user.setPasswordHash(encoder.encode(password));
    user.setRole("member");
    user.setCreatedAt(Times.now());
    users.insert(user);
    return result(user);
  }

  private Map<String, Object> result(User user) {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("token", jwt.issue(user.getId()));
    result.put("user", AuthUser.from(user));
    return result;
  }
}
