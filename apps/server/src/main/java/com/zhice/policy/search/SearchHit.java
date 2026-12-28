package com.zhice.policy.search;

import java.util.List;

public record SearchHit(
    String sectionId,
    String documentId,
    String documentTitle,
    String categoryId,
    String categoryName,
    String sectionTitle,
    List<String> path,
    String content,
    int wordCount,
    double score) {}
