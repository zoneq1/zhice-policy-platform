import type { SearchHit } from '../../search/search-index.service';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AnswerRequest {
  question: string;
  messages: LlmMessage[];
  citations: SearchHit[];
  userId: string;
  conversationId: string;
  cacheKey: string;
}

export type GatewayChunk =
  | { type: 'delta'; text: string }
  | { type: 'meta'; provider: string; cached: boolean; fallback?: boolean; message?: string }
  | { type: 'reset'; message: string };

export interface AnswerGateway {
  readonly name: string;
  stream(request: AnswerRequest): AsyncGenerator<GatewayChunk>;
}

/** 分块仅用于让本地回答与真实模型拥有相同的流式体验。 */
export function* splitForStreaming(text: string, size = 12): Generator<string> {
  for (let index = 0; index < text.length; index += size) {
    yield text.slice(index, index + size);
  }
}
