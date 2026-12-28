package com.zhice.policy.config;

import com.zhice.policy.common.ApiException;
import com.zhice.policy.common.Times;
import jakarta.validation.ConstraintViolationException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
  private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler(ApiException.class)
  public ResponseEntity<Map<String, Object>> api(ApiException ex) {
    return body(ex.getStatus(), ex.getMessage(), null);
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<Map<String, Object>> validation(MethodArgumentNotValidException ex) {
    List<String> messages = new ArrayList<>();
    ex.getBindingResult().getFieldErrors().forEach(error -> {
      String message = error.getDefaultMessage();
      if (message != null && !message.isBlank()) messages.add(message);
    });
    ex.getBindingResult().getGlobalErrors().forEach(error -> {
      if (error.getDefaultMessage() != null) messages.add(error.getDefaultMessage());
    });
    if (messages.isEmpty()) messages.add("请求参数有误");
    return body(400, messages, null);
  }

  @ExceptionHandler(ConstraintViolationException.class)
  public ResponseEntity<Map<String, Object>> constraint(ConstraintViolationException ex) {
    List<String> messages = ex.getConstraintViolations().stream().map(v -> v.getMessage()).toList();
    return body(400, messages.isEmpty() ? List.of("请求参数有误") : messages, null);
  }

  @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
      MissingServletRequestParameterException.class})
  public ResponseEntity<Map<String, Object>> malformed(Exception ex) {
    return body(400, "请求数据格式有误", null);
  }

  @ExceptionHandler(AccessDeniedException.class)
  public ResponseEntity<Map<String, Object>> denied(AccessDeniedException ex) {
    return body(403, "当前账号无权执行此操作，请使用知识管理员账号", null);
  }

  @ExceptionHandler(NoResourceFoundException.class)
  public ResponseEntity<Map<String, Object>> notFound(NoResourceFoundException ex) {
    return body(404, "请求的资源不存在", null);
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<Map<String, Object>> unknown(Exception ex) {
    log.error("Unhandled API error", ex);
    return body(500, "服务器暂时无法处理此请求，请稍后重试", null);
  }

  private ResponseEntity<Map<String, Object>> body(int status, Object message, Object details) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("statusCode", status);
    body.put("message", message);
    if (details != null) body.put("details", details);
    body.put("timestamp", Times.now());
    return ResponseEntity.status(HttpStatus.valueOf(status)).body(body);
  }
}
