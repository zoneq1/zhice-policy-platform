package com.zhice.policy.assistant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.auth.AuthUser;
import com.zhice.policy.common.ApiException;
import jakarta.validation.Valid;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

@RestController
@RequestMapping("/assistant")
public class AssistantController {
  private final AssistantService assistant;
  private final ObjectMapper objectMapper;

  public AssistantController(AssistantService assistant, ObjectMapper objectMapper) {
    this.assistant = assistant;
    this.objectMapper = objectMapper;
  }

  @GetMapping("/status")
  public Map<String, Object> status() {
    return assistant.status();
  }

  @GetMapping("/conversations")
  public Map<String, Object> conversations(@AuthenticationPrincipal AuthUser user) {
    return Map.of("items", assistant.listConversations(user));
  }

  @GetMapping("/conversations/{id}")
  public Map<String, Object> conversation(@PathVariable String id, @AuthenticationPrincipal AuthUser user) {
    return assistant.getConversation(id, user);
  }

  @DeleteMapping("/conversations/{id}")
  public Map<String, Object> deleteConversation(@PathVariable String id,
                                                @AuthenticationPrincipal AuthUser user) {
    return assistant.deleteConversation(id, user);
  }

  @PatchMapping("/messages/{id}/feedback")
  public Map<String, Object> feedback(@PathVariable String id,
                                      @Valid @RequestBody AssistantDtos.Feedback dto,
                                      @AuthenticationPrincipal AuthUser user) {
    return Map.of("message", assistant.setFeedback(id, dto, user));
  }

  @PostMapping(value = "/ask", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
  public ResponseEntity<StreamingResponseBody> ask(@AuthenticationPrincipal AuthUser user,
                                                   @Valid @RequestBody AssistantDtos.Ask dto) {
    StreamingResponseBody stream = output -> {
      Writer writer = new OutputStreamWriter(output, StandardCharsets.UTF_8);
      try {
        assistant.streamAnswer(user, dto, event -> {
          try {
            writer.write("data: ");
            writer.write(objectMapper.writeValueAsString(event));
            writer.write("\n\n");
            writer.flush();
          } catch (IOException ex) {
            throw new UncheckedIOException(ex);
          }
        });
        writer.flush();
      } catch (Exception ex) {
        try {
          Map<String, Object> error = new LinkedHashMap<>();
          error.put("type", "error");
          error.put("message", ex instanceof ApiException
              ? ex.getMessage() : "回答生成失败，请稍后重试");
          writer.write("data: ");
          writer.write(objectMapper.writeValueAsString(error));
          writer.write("\n\n");
          writer.flush();
        } catch (Exception ignored) {
          // 客户端已断开时无法再写回错误帧。
        }
      }
    };
    return ResponseEntity.ok()
        .contentType(new MediaType("text", "event-stream", StandardCharsets.UTF_8))
        .cacheControl(CacheControl.noCache())
        .header("X-Accel-Buffering", "no")
        .body(stream);
  }
}
