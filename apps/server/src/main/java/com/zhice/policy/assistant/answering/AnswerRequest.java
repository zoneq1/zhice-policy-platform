package com.zhice.policy.assistant.answering;

import com.zhice.policy.search.SearchHit;
import java.util.List;

public record AnswerRequest(String question, List<LlmMessage> messages, List<SearchHit> citations,
                            String userId, String conversationId, String cacheKey) {}
