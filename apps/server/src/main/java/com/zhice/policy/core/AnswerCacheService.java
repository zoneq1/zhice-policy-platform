package com.zhice.policy.core;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.zhice.policy.config.AppConfig;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

/** 进程内答案缓存：Caffeine 负责 TTL、容量上限、命中统计与并发访问。 */
@Service
public class AnswerCacheService {
  private final AppConfig config = AppConfig.getInstance();
  private final Cache<String, String> entries;
  private final AtomicLong invalidations = new AtomicLong();

  public AnswerCacheService() {
    long ttlMs = config.qa().cacheTtlMs();
    Caffeine<Object, Object> builder = Caffeine.newBuilder().maximumSize(200).recordStats();
    if (ttlMs > 0) builder.expireAfterWrite(Duration.ofMillis(ttlMs));
    this.entries = builder.build();
  }

  public String get(String key) {
    if (config.qa().cacheTtlMs() <= 0) return null;
    return entries.getIfPresent(key);
  }

  public void set(String key, String value) {
    if (config.qa().cacheTtlMs() <= 0) return;
    entries.put(key, value);
  }

  public void clear() {
    entries.invalidateAll();
    entries.cleanUp();
    invalidations.incrementAndGet();
  }

  public Map<String, Object> stats() {
    entries.cleanUp();
    var cacheStats = entries.stats();
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("entries", entries.estimatedSize());
    result.put("hits", cacheStats.hitCount());
    result.put("misses", cacheStats.missCount());
    result.put("invalidations", invalidations.get());
    result.put("ttlSeconds", Math.round(config.qa().cacheTtlMs() / 1000.0));
    return result;
  }
}
