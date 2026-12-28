package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("categories")
public class Category {
  @TableId(type = IdType.INPUT)
  private String id;
  private String name;
  private String description;
  private String accent;
  private Integer sortOrder;
}
