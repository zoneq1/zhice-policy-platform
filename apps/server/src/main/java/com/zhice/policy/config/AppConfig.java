package com.zhice.policy.config;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * 单例：整个进程只有一份配置源。Spring 的 AppConfigBean 也绑定到该实例。
 */
public final class AppConfig {
  private static volatile AppConfig instance;

  private final String instanceId = UUID.randomUUID().toString();
  private final int port;
  private final List<String> allowedOrigins;
  private final String jwtSecret;
  private final long jwtExpiresSeconds;
  private final boolean seedDemo;
  private final String appEnv;
  private final Llm llm;
  private final Qa qa;

  public record Llm(String apiKey, String baseUrl, String model, int timeoutMs) {
    public boolean configured() {
      return notBlank(apiKey) && notBlank(baseUrl) && notBlank(model);
    }
  }

  public record Qa(int topK, long cacheTtlMs, int rateLimitPerMinute, int streamDelayMs) {}

  private AppConfig() {
    port = intEnv("PORT", 3000, 1, 65535);
    allowedOrigins = Arrays.stream(env("APP_ORIGIN",
            "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173,http://localhost:4173").split(","))
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .toList();
    jwtSecret = env("JWT_SECRET", "zhice-local-dev-secret-change-before-deploy-2026");
    jwtExpiresSeconds = parseDurationSeconds(env("JWT_EXPIRES_IN", "7d"));
    seedDemo = !"false".equalsIgnoreCase(env("SEED_DEMO", "true"));
    appEnv = env("APP_ENV", "development");
    llm = new Llm(
        env("LLM_API_KEY", ""),
        env("LLM_BASE_URL", "https://api.deepseek.com"),
        env("LLM_MODEL", "deepseek-chat"),
        intEnv("LLM_TIMEOUT_MS", 45000, 1000, 300000));
    qa = new Qa(
        intEnv("QA_TOP_K", 4, 1, 8),
        longEnv("QA_CACHE_TTL_MS", 600000L, 0L, 86400000L),
        intEnv("QA_RATE_LIMIT_PER_MINUTE", 20, 1, 120),
        intEnv("QA_STREAM_DELAY_MS", 14, 0, 200));
  }

  public static AppConfig getInstance() {
    if (instance == null) {
      synchronized (AppConfig.class) {
        if (instance == null) instance = new AppConfig();
      }
    }
    return instance;
  }

  /** 测试时重建配置。 */
  public static void resetForTests() {
    synchronized (AppConfig.class) {
      instance = null;
    }
  }

  public String instanceId() { return instanceId; }
  public int port() { return port; }
  public List<String> allowedOrigins() { return allowedOrigins; }
  public String jwtSecret() { return jwtSecret; }
  public long jwtExpiresSeconds() { return jwtExpiresSeconds; }
  public boolean seedDemo() { return seedDemo; }
  public String appEnv() { return appEnv; }
  public Llm llm() { return llm; }
  public Qa qa() { return qa; }

  private static String env(String name, String fallback) {
    String value = System.getenv(name);
    if (value == null || value.isBlank()) return fallback;
    return value.trim();
  }

  private static int intEnv(String name, int fallback, int min, int max) {
    try {
      int v = Integer.parseInt(env(name, String.valueOf(fallback)));
      return Math.max(min, Math.min(max, v));
    } catch (NumberFormatException e) {
      return fallback;
    }
  }

  private static long longEnv(String name, long fallback, long min, long max) {
    try {
      long v = Long.parseLong(env(name, String.valueOf(fallback)));
      return Math.max(min, Math.min(max, v));
    } catch (NumberFormatException e) {
      return fallback;
    }
  }

  private static long parseDurationSeconds(String raw) {
    String s = raw.trim().toLowerCase();
    long multiplier = 1;
    if (s.endsWith("d")) { multiplier = 86400; s = s.substring(0, s.length() - 1); }
    else if (s.endsWith("h")) { multiplier = 3600; s = s.substring(0, s.length() - 1); }
    else if (s.endsWith("m")) { multiplier = 60; s = s.substring(0, s.length() - 1); }
    try {
      return Math.max(60, Long.parseLong(s) * multiplier);
    } catch (NumberFormatException e) {
      return 7 * 86400;
    }
  }

  private static boolean notBlank(String value) {
    return value != null && !value.isBlank();
  }
}
