package com.zhice.policy.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.Times;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
  private static final Set<String> PUBLIC_PATHS =
      Set.of("/auth/login", "/auth/register", "/health", "/system/architecture");

  private final JwtService jwt;
  private final AuthService auth;
  private final ObjectMapper objectMapper;

  public JwtAuthenticationFilter(JwtService jwt, AuthService auth, ObjectMapper objectMapper) {
    this.jwt = jwt;
    this.auth = auth;
    this.objectMapper = objectMapper;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    String path = request.getRequestURI().substring(request.getContextPath().length());
    return "OPTIONS".equalsIgnoreCase(request.getMethod()) || PUBLIC_PATHS.contains(path);
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
      FilterChain chain) throws ServletException, IOException {
    String header = request.getHeader("Authorization");
    if (header == null || !header.startsWith("Bearer ")) {
      chain.doFilter(request, response);
      return;
    }
    try {
      String userId = jwt.parseUserId(header.substring(7));
      AuthUser user = auth.findPublicById(userId);
      if (user == null) throw new IllegalArgumentException("user removed");
      var authorities = List.of(new SimpleGrantedAuthority("ROLE_" + user.role().toUpperCase()));
      var authentication = new UsernamePasswordAuthenticationToken(user, null, authorities);
      SecurityContextHolder.getContext().setAuthentication(authentication);
      chain.doFilter(request, response);
    } catch (Exception ex) {
      SecurityContextHolder.clearContext();
      response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
      response.setContentType("application/json;charset=UTF-8");
      Map<String, Object> body = new LinkedHashMap<>();
      body.put("statusCode", 401);
      body.put("message", "登录已过期，请重新登录");
      body.put("timestamp", Times.now());
      response.getWriter().write(objectMapper.writeValueAsString(body));
    }
  }
}
