package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("audit_logs")
public class AuditLog {
  @TableId(type = IdType.INPUT)
  private String id;
  private String actorId;
  private String action;
  private String entityType;
  private String entityId;
  private String detail;
  private String createdAt;
}
