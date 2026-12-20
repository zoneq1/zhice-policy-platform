import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { tokenize } from '../../search/search-index.service';
import { NO_CONTEXT_ANSWER } from './prompt-builder';
import type { AnswerGateway, AnswerRequest, GatewayChunk } from './types';

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 本地抽取式回答器。没有 API Key 时也能完整演示检索和引用；
 * 它只摘录命中的原文句子，不生成任何未经知识库支持的事实。
 */
@Injectable()
export class LocalExtractiveGateway implements AnswerGateway {
  readonly name = 'local-extractive';

  constructor(private readonly config: AppConfigService) {}

  async *stream(request: AnswerRequest): AsyncGenerator<GatewayChunk> {
    yield { type: 'meta', provider: this.name, cached: false };
    const text = buildExtractiveAnswer(request);
    const size = 10;
    for (let index = 0; index < text.length; index += size) {
      yield { type: 'delta', text: text.slice(index, index + size) };
      if (this.config.qa.streamDelayMs > 0) await pause(this.config.qa.streamDelayMs);
    }
  }
}

export function buildExtractiveAnswer(request: AnswerRequest): string {
  if (request.citations.length === 0) return NO_CONTEXT_ANSWER;
  const queryTokens = [...new Set(tokenize(request.question))];
  const chosen: { sentence: string; index: number; score: number }[] = [];
  const seen = new Set<string>();

  request.citations.slice(0, 3).forEach((hit, index) => {
    const sentences = hit.content
      .replace(/\s+/g, ' ')
      .split(/(?<=[。！？；])|\n+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length >= 6);
    const ranked = sentences
      .map((sentence) => {
        const lower = sentence.toLowerCase();
        const score = queryTokens.reduce((sum, token) => sum + (lower.includes(token) ? 1 : 0), 0);
        return { sentence, score };
      })
      .sort((a, b) => b.score - a.score);
    // 最高命中章节里的相邻句子即使没有逐词重合，也常是在回答“谁/何时/怎么办”。
    // 对这一段保留两条摘录；后续章节仍只保留有词面证据的句子。
    const eligible = index === 0 ? ranked : ranked.filter((item) => item.score > 0);
    for (const item of eligible.slice(0, index === 0 ? 2 : 1)) {
      const key = item.sentence.slice(0, 36);
      if (seen.has(key)) continue;
      seen.add(key);
      chosen.push({
        sentence: item.sentence.length > 180 ? `${item.sentence.slice(0, 178)}…` : item.sentence,
        index: index + 1,
        score: item.score,
      });
    }
  });

  if (chosen.length === 0) {
    const first = request.citations[0];
    return [
      `检索到《${first.documentTitle}》中的相关章节，但摘要句与问题的重合度较低。建议直接阅读原文：`,
      '',
      `《${first.documentTitle}》 · ${first.path.join(' / ')}`,
      `[${first.content.slice(0, 200)}…]`,
      '',
      '以上内容来自知识库原文 [1]。如果这不是你要找的制度，请补充具体场景后再提问。',
    ].join('\n');
  }

  chosen.sort((a, b) => b.score - a.score);
  const lines = chosen.slice(0, 4).map((item) => `- ${item.sentence} [${item.index}]`);
  return [
    '根据已发布的制度，可以确认以下要点：',
    '',
    ...lines,
    '',
    '以上为知识库原文摘录。具体办理条件与流程以所引用的完整章节为准。',
  ].join('\n');
}
