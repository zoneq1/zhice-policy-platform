import { describe, expect, it } from 'vitest';
import { parseDocument, countDocumentWords } from '../src/knowledge/domain/section-parser';
import { collectSections, DepthFirstSectionIterator } from '../src/knowledge/domain/section-iterator';
import { tokenize } from '../src/search/search-index.service';
import { buildExtractiveAnswer } from '../src/assistant/answering/local.gateway';
import { NO_CONTEXT_ANSWER } from '../src/assistant/answering/prompt-builder';
import { splitForStreaming, type AnswerRequest } from '../src/assistant/answering/types';
import type { SearchHit } from '../src/search/search-index.service';

describe('章节组合树与迭代器', () => {
  const markdown = [
    '## 总则',
    '',
    '第一条 为了规范校园制度管理，制定本办法。',
    '',
    '### 用语说明',
    '',
    '本办法所称制度，是指公开发布并纳入知识库的规范性文件。',
    '',
    '## 附则',
    '',
    '本办法自发布之日起施行。',
  ].join('\n');

  it('把 Markdown 编译成组合树，并按先序迭代章节', () => {
    const { root, wordCount } = parseDocument(markdown, '测试制度');
    const sections = collectSections(root);

    expect(sections.map((section) => section.title)).toEqual(['总则', '用语说明', '附则']);
    expect(sections[1].parent?.title).toBe('总则');
    expect(sections[1].level).toBe(3);
    expect(sections[0].textBlocks()).toHaveLength(1);
    expect(root.getPlainText()).toContain('第一条 为了规范校园制度管理');
    expect(wordCount).toBe(root.getWordCount());
    // 组合树的 getWordCount 只累计正文；countDocumentWords 还会把标题计入纯文本统计。
    expect(countDocumentWords(root)).toBeGreaterThan(0);
    expect(countDocumentWords(root)).toBeGreaterThan(wordCount);
    expect(wordCount).toBeGreaterThan(0);

    const iterator = new DepthFirstSectionIterator(root);
    const visited: string[] = [];
    while (iterator.hasNext()) visited.push(iterator.next().title);
    expect(visited).toEqual(['总则', '用语说明', '附则']);
    expect(() => iterator.next()).toThrowError(RangeError);
  });

  it('没有标题的纯文本也能得到“全文”章节', () => {
    const parsed = parseDocument('只有一段正文，没有 Markdown 标题。', '无标题制度');
    const [only] = collectSections(parsed.root);
    expect(only.title).toBe('全文');
    expect(only.getPlainText()).toContain('只有一段正文');
    expect(parsed.wordCount).toBeGreaterThan(0);
  });
});

describe('检索分词与本地摘录回答', () => {
  it('中文使用二元组切词，英文数字保留整词，并过滤疑问停用词', () => {
    const tokens = tokenize('转专业需要什么条件，A-2026 和 3.2');
    expect(tokens).toEqual(expect.arrayContaining(['转专', '专业', '条件', 'a-2026', '3.2']));
    expect(tokens).not.toContain('什么');
  });

  it('没有依据时不编造答案', () => {
    const request = makeRequest('火星基地几点开门？', []);
    expect(buildExtractiveAnswer(request)).toBe(NO_CONTEXT_ANSWER);
  });

  it('有命中章节时只摘录原文并保留引用编号', () => {
    const hit = makeHit('学生申请转专业应当同时具备下列条件：思想品德端正，已修课程成绩合格。');
    const answer = buildExtractiveAnswer(makeRequest('转专业申请需要什么条件？', [hit]));
    expect(answer).toContain('申请转专业');
    expect(answer).toContain('[1]');
    expect(answer).toContain('以上为知识库原文摘录');
  });

  it('流式分块可无损还原原文', () => {
    const text = '这是一段用于验证分块流式输出的中文文本。'.repeat(5);
    expect([...splitForStreaming(text, 7)].join('')).toBe(text);
    expect([...splitForStreaming(text, 7)].every((chunk) => chunk.length <= 7)).toBe(true);
  });
});

function makeHit(content: string): SearchHit {
  return {
    sectionId: 'section-1',
    documentId: 'doc-1',
    documentTitle: '本科生转专业实施办法',
    categoryId: 'category-1',
    categoryName: '学籍与学业',
    sectionTitle: '申请条件',
    path: ['申请条件'],
    content,
    wordCount: 40,
    score: 12.5,
  };
}

function makeRequest(question: string, citations: SearchHit[]): AnswerRequest {
  return {
    question,
    messages: [{ role: 'user', content: question }],
    citations,
    userId: 'user-1',
    conversationId: 'conversation-1',
    cacheKey: 'cache-key',
  };
}
