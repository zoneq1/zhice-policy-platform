package com.zhice.policy.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {
  private final AuthService auth;

  public AuthController(AuthService auth) {
    this.auth = auth;
  }

  public record LoginRequest(
      @NotBlank(message = "请输入有效的邮箱地址")
      @Email(message = "请输入有效的邮箱地址") String email,
      @NotBlank(message = "密码长度应为 6–72 位")
      @Size(min = 6, max = 72, message = "密码长度应为 6–72 位") String password) {}

  public record RegisterRequest(
      @NotBlank(message = "姓名长度应为 2–20 个字符")
      @Size(min = 2, max = 20, message = "姓名长度应为 2–20 个字符") String name,
      @NotBlank(message = "请输入有效的邮箱地址")
      @Email(message = "请输入有效的邮箱地址") String email,
      @NotBlank(message = "密码长度应为 8–72 位，且需同时包含字母和数字")
      @Size(min = 8, max = 72, message = "密码长度应为 8–72 位")
      @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "密码需同时包含字母和数字") String password) {}

  @PostMapping("/login")
  public Map<String, Object> login(@Valid @RequestBody LoginRequest request) {
    return auth.login(request.email(), request.password());
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public Map<String, Object> register(@Valid @RequestBody RegisterRequest request) {
    return auth.register(request.name(), request.email(), request.password());
  }

  @GetMapping("/me")
  public Map<String, Object> me(@AuthenticationPrincipal AuthUser user) {
    return Map.of("user", user);
  }
}
