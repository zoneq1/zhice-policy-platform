package com.zhice.policy.auth;

import com.zhice.policy.config.AppConfig;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
  private final SecretKey key;
  private final AppConfig config;

  public JwtService(AppConfig config) {
    this.config = config;
    this.key = Keys.hmacShaKeyFor(config.jwtSecret().getBytes(StandardCharsets.UTF_8));
  }

  public String issue(String userId) {
    long now = System.currentTimeMillis();
    return Jwts.builder()
        .subject(userId)
        .issuedAt(new Date(now))
        .expiration(new Date(now + config.jwtExpiresSeconds() * 1000L))
        .signWith(key)
        .compact();
  }

  public String parseUserId(String token) {
    Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    return claims.getSubject();
  }
}
