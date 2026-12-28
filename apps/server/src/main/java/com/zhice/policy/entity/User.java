package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("users")
public class User {
  @TableId(type = IdType.INPUT)
  private String id;
  private String email;
  private String name;
  private String passwordHash;
  private String role;
  private String createdAt;
}
