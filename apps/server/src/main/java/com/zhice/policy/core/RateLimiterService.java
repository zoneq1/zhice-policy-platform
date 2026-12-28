package com.zhice.policy.core;

import com.zhice.policy.config.AppConfig;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

/** 每用户令牌桶限流：Bucket4j 负责令牌计算与并发安全。 */
@Service
public class RateLimiterService {
  public record Decision(boolean allowed, int remaining, long retryAfterSeconds) {}

  private final AppConfig config = AppConfig.getInstance();
  private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

  public Decision consume(String userId) {
    int limit = config.qa().rateLimitPerMinute();
    Bucket bucket = buckets.computeIfAbsent(userId, key -> newBucket(limit));
    ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
    if (probe.isConsumed()) {
      return new Decision(true, (int) probe.getRemainingTokens(), 0);
    }
    long retryAfter = Math.max(1,
        (probe.getNanosToWaitForRefill() + 999_999_999L) / 1_000_000_000L);
    return new Decision(false, 0, retryAfter);
  }

  private Bucket newBucket(int limit) {
    Bandwidth bandwidth = Bandwidth.builder()
        .capacity(limit)
        .refillGreedy(limit, Duration.ofMinutes(1))
        .build();
    return Bucket.builder().addLimit(bandwidth).build();
  }

  public Map<String, Object> describe() {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("limitPerMinute", config.qa().rateLimitPerMinute());
    result.put("activeBuckets", buckets.size());
    return result;
  }
}
