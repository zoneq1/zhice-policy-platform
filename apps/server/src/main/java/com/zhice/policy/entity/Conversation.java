package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("conversations")
public class Conversation {
  @TableId(type = IdType.INPUT)
  private String id;
  private String userId;
  private String title;
  private String createdAt;
  private String updatedAt;
}
