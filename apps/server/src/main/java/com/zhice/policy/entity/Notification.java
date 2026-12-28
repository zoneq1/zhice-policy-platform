package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("notifications")
public class Notification {
  @TableId(type = IdType.INPUT)
  private String id;
  private String type;
  private String title;
  private String body;
  private String link;
  private String readAt;
  private String createdAt;
}
