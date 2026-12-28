package com.zhice.policy.api;

import static org.hamcrest.Matchers.hasSize;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.auth.AuthController;
import com.zhice.policy.auth.AuthService;
import com.zhice.policy.common.ApiException;
import com.zhice.policy.config.GlobalExceptionHandler;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.core.RateLimiterService;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.search.SearchIndexService;
import com.zhice.policy.system.SystemController;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/** JUnit 5 + MockMvc：验证无数据库依赖的 HTTP 契约、状态码与统一错误结构。 */
class ApiContractMockMvcTest {
  private AuthService authService;
  private MockMvc authMvc;

  @BeforeEach
  void setUp() {
    authService = mock(AuthService.class);
    authMvc = MockMvcBuilders.standaloneSetup(new AuthController(authService))
        .setControllerAdvice(new GlobalExceptionHandler())
        .build();
  }

  @Test
  void loginReturnsTokenAndUserWithOkStatus() throws Exception {
    when(authService.login("student@zhice.local", "Student@2026")).thenReturn(Map.of(
        "token", "jwt-test-token",
        "user", Map.of("id", "u-student", "name", "林同学", "role", "member")));

    authMvc.perform(post("/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"student@zhice.local\",\"password\":\"Student@2026\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.token").value("jwt-test-token"))
        .andExpect(jsonPath("$.user.role").value("member"));

    verify(authService).login("student@zhice.local", "Student@2026");
  }

  @Test
  void registerReturnsCreatedStatus() throws Exception {
    when(authService.register("新同学", "new@zhice.local", "Zhice2026"))
        .thenReturn(Map.of("token", "new-token", "user", Map.of("name", "新同学", "role", "member")));

    authMvc.perform(post("/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"新同学\",\"email\":\"new@zhice.local\",\"password\":\"Zhice2026\"}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.token").value("new-token"))
        .andExpect(jsonPath("$.user.name").value("新同学"));
  }

  @Test
  void invalidLoginFieldsReturnUnifiedBadRequestPayload() throws Exception {
    authMvc.perform(post("/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"not-an-email\",\"password\":\"123\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.statusCode").value(400))
        .andExpect(jsonPath("$.message").isArray())
        .andExpect(jsonPath("$.message", hasSize(2)))
        .andExpect(jsonPath("$.timestamp").exists());
  }

  @Test
  void wrongCredentialsReturnUnauthorizedErrorFromGlobalHandler() throws Exception {
    when(authService.login("student@zhice.local", "WrongPass1"))
        .thenThrow(new ApiException(401, "邮箱或密码不正确"));

    authMvc.perform(post("/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"student@zhice.local\",\"password\":\"WrongPass1\"}"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.statusCode").value(401))
        .andExpect(jsonPath("$.message").value("邮箱或密码不正确"));
  }

  @Test
  void publicHealthEndpointUsesMockMvcAndReturnsOk() throws Exception {
    MockMvc systemMvc = MockMvcBuilders.standaloneSetup(new SystemController(
            new AnswerCacheService(),
            new RateLimiterService(),
            mock(SearchIndexService.class),
            mock(KnowledgeEventBus.class),
            new ObjectMapper()))
        .build();

    systemMvc.perform(get("/health"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("ok"))
        .andExpect(jsonPath("$.service").value("zhice-api"));
  }
}
