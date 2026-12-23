import type {
  Architecture,
  AskEvent,
  AssistantStatus,
  AuditLog,
  Category,
  ConversationDetail,
  ConversationSummary,
  DashboardOverview,
  DocumentDetail,
  DocumentSummary,
  FeedbackValue,
  NotificationsResponse,
  User,
} from './types';

const API_BASE = '/api';
export const TOKEN_KEY = 'zhice_token';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function sessionExpired(): void {
  localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('zhice:unauthorized'));
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const raw = (body as { message?: unknown }).message;
    if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string').join('；');
    if (typeof raw === 'string') return raw;
  }
  return fallback;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('无法连接知策服务，请确认 API 已启动。', 0);
  }

  let body: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      body = await response.json();
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) sessionExpired();
    throw new ApiError(errorMessage(body, `请求失败（${response.status}）`), response.status);
  }
  return body as T;
}

function json(method: string, payload: unknown): RequestInit {
  return { method, body: JSON.stringify(payload) };
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const value = search.toString();
  return value ? `?${value}` : '';
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ token: string; user: User }>('/auth/login', json('POST', { email, password })),
    register: (name: string, email: string, password: string) =>
      request<{ token: string; user: User }>('/auth/register', json('POST', { name, email, password })),
    me: () => request<{ user: User }>('/auth/me'),
  },
  knowledge: {
    categories: () => request<{ items: Category[] }>('/categories'),
    documents: (params: { status?: string; categoryId?: string; keyword?: string } = {}) =>
      request<{ items: DocumentSummary[] }>(`/documents${queryString(params)}`),
    document: (id: string) => request<DocumentDetail>(`/documents/${id}`),
    createDocument: (payload: {
      title: string;
      categoryId: string;
      summary?: string;
      tags?: string[];
      content: string;
    }) => request<DocumentDetail>('/documents', json('POST', payload)),
    updateDocument: (
      id: string,
      payload: {
        title?: string;
        categoryId?: string;
        summary?: string;
        tags?: string[];
        content?: string;
        changeNote?: string;
      },
    ) => request<DocumentDetail>(`/documents/${id}`, json('PATCH', payload)),
    publishDocument: (id: string, changeNote?: string) =>
      request<DocumentDetail>(`/documents/${id}/publish`, json('POST', { changeNote })),
    unpublishDocument: (id: string) =>
      request<DocumentDetail>(`/documents/${id}/unpublish`, json('POST', {})),
    deleteDocument: (id: string) =>
      request<{ id: string; deleted: boolean }>(`/documents/${id}`, { method: 'DELETE' }),
    versions: (id: string) =>
      request<{ items: DocumentDetail['versions'] }>(`/documents/${id}/versions`),
    version: (id: string, version: number) =>
      request<{ version: number; content: string; wordCount: number; changeNote: string; authorName: string }>(
        `/documents/${id}/versions/${version}`,
      ),
    createCategory: (payload: { name: string; description: string; accent?: string }) =>
      request<Category>('/categories', json('POST', payload)),
  },
  assistant: {
    status: () => request<AssistantStatus>('/assistant/status'),
    conversations: () => request<{ items: ConversationSummary[] }>('/assistant/conversations'),
    conversation: (id: string) => request<ConversationDetail>(`/assistant/conversations/${id}`),
    deleteConversation: (id: string) =>
      request<{ id: string; deleted: boolean }>(`/assistant/conversations/${id}`, { method: 'DELETE' }),
    feedback: (messageId: string, value: FeedbackValue, note?: string) =>
      request<{ message: ConversationDetail['messages'][number] }>(
        `/assistant/messages/${messageId}/feedback`,
        json('PATCH', { value, note }),
      ),
  },
  dashboard: {
    overview: () => request<DashboardOverview>('/dashboard/overview'),
  },
  community: {
    notifications: () => request<NotificationsResponse>('/notifications'),
    readNotification: (id: string) =>
      request<{ id: string; read: boolean }>(`/notifications/${id}/read`, json('POST', {})),
    readAllNotifications: () =>
      request<{ updated: number }>('/notifications/read-all', json('POST', {})),
    auditLogs: () => request<{ items: AuditLog[] }>('/audit-logs'),
  },
  system: {
    architecture: () => request<Architecture>('/system/architecture'),
  },
};

/**
 * 通过 fetch 读取 POST /api/assistant/ask 返回的 SSE 流。
 * EventSource 只支持 GET，这里需要 POST 携带问题与会话 ID，所以手动解析 data 帧。
 */
export async function streamAsk(
  payload: { question: string; conversationId?: string; categoryId?: string },
  onEvent: (event: AskEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/assistant/ask`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError('无法连接知策服务，请确认 API 已启动。', 0);
  }
  if (!response.ok) {
    if (response.status === 401 && token) sessionExpired();
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new ApiError(errorMessage(body, `提问失败（${response.status}）`), response.status);
  }
  if (!response.body) throw new ApiError('当前浏览器不支持流式响应。', 0);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const consume = (frame: string): void => {
    for (const line of frame.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as AskEvent);
      } catch {
        // 忽略无法解析的尾帧，避免中断正在展示的回答。
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      consume(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf('\n\n');
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) consume(buffer);
}
