package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("document_versions")
public class DocumentVersion {
  @TableId(type = IdType.INPUT)
  private String id;
  private String documentId;
  private Integer version;
  private String content;
  private Integer wordCount;
  private String changeNote;
  private String createdBy;
  private String createdAt;
}
