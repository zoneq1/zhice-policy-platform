package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("documents")
public class Document {
  @TableId(type = IdType.INPUT)
  private String id;
  private String title;
  private String categoryId;
  private String summary;
  private String tags;
  private String status;
  private String ownerId;
  private Integer currentVersion;
  private String createdAt;
  private String updatedAt;
  private String publishedAt;
}
