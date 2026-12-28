package com.zhice.policy.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("document_sections")
public class DocumentSection {
  @TableId(type = IdType.INPUT)
  private String id;
  private String documentId;
  private Integer version;
  private String parentId;
  private String title;
  private Integer level;
  private String path;
  private Integer orderIndex;
  private String content;
  private Integer wordCount;
}
