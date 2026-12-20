import type { LlmConfig } from '../../config/app-config.service';
import { buildPrompt } from './prompt-builder';
import type { AnswerGateway, AnswerRequest, GatewayChunk } from './types';

interface ChatCompletionChunk {
  choices?: { delta?: { content?: string | null } }[];
  error?: { message?: string };
}

/**
 * 适配任意 OpenAI-compatible /chat/completions 接口（DeepSeek、通义、Ollama 等）。
 * 它只负责协议和流式解析；限流、缓存、降级由 Proxy 处理。
 */
export class OpenAiCompatibleGateway implements AnswerGateway {
  readonly name: string;

  constructor(private readonly llm: LlmConfig) {
    this.name = llm.model;
  }

  async *stream(request: AnswerRequest): AsyncGenerator<GatewayChunk> {
    const response = await fetch(`${this.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: this.llm.model,
        stream: true,
        temperature: 0.2,
        messages: buildPrompt(request),
      }),
      signal: AbortSignal.timeout(this.llm.timeoutMs),
    });
    if (!response.ok || !response.body) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      throw new Error(`LLM request failed (${response.status}): ${detail}`);
    }
    yield { type: 'meta', provider: this.name, cached: false };

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let produced = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          let payload: ChatCompletionChunk;
          try {
            payload = JSON.parse(data) as ChatCompletionChunk;
          } catch {
            continue;
          }
          if (payload.error?.message) throw new Error(payload.error.message);
          const text = payload.choices?.[0]?.delta?.content;
          if (text) {
            produced = true;
            yield { type: 'delta', text };
          }
        }
      }
      if (!produced) throw new Error('LLM returned an empty stream');
    } finally {
      reader.releaseLock();
    }
  }
}
