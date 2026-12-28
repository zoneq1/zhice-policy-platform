package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("messages")
public class Message {
  @TableId(type = IdType.INPUT)
  private String id;
  private Long seq;
  private String conversationId;
  private String role;
  private String content;
  private String citations;
  private String provider;
  private String mode;
  private Integer latencyMs;
  private String feedback;
  private String feedbackNote;
  private String createdAt;
}
