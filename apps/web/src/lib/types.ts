export type Role = 'admin' | 'member';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  accent: string;
  documentCount: number;
  publishedCount: number;
}

export type DocumentStatus = 'draft' | 'published';

export interface DocumentSummary {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  categoryAccent: string;
  summary: string;
  tags: string[];
  status: DocumentStatus;
  ownerId: string;
  ownerName: string;
  version: number;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  sectionCount: number;
}

export interface DocumentVersion {
  id: string;
  version: number;
  wordCount: number;
  changeNote: string;
  authorName: string;
  createdAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: string;
  canEdit: boolean;
  versions: DocumentVersion[];
}

export interface Citation {
  index: number;
  sectionId: string;
  documentId: string;
  documentTitle: string;
  sectionTitle: string;
  categoryName: string;
  path: string[];
  excerpt: string;
  score: number;
}

export type FeedbackValue = 'up' | 'down' | null;

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  provider: string | null;
  mode: string | null;
  latencyMs: number | null;
  feedback: FeedbackValue;
  feedbackNote: string | null;
  createdAt: string;
  /** 仅存在于客户端，表示正在流式生成的占位消息。 */
  streaming?: boolean;
  /** 仅存在于客户端，表示一条错误提示。 */
  error?: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  lastMessage: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail {
  conversation: {
    id: string;
    title: string;
    createdAt: string;
    updatedAt: string;
  };
  messages: Message[];
}

export interface AssistantStatus {
  configured: boolean;
  mode: 'llm' | 'local';
  model: string;
  baseUrl: string | null;
  topK: number;
  rateLimitPerMinute: number;
  cacheTtlSeconds: number;
}

export type AskEvent =
  | {
      type: 'start';
      conversationId: string;
      conversationTitle: string;
      userMessage: Message;
      citations: Citation[];
      mode: 'llm' | 'local';
      provider: string;
    }
  | { type: 'meta'; provider: string; cached: boolean; fallback?: boolean; message?: string }
  | { type: 'delta'; text: string }
  | { type: 'reset'; message: string }
  | { type: 'done'; message: Message; cached: boolean; fallback: boolean; latencyMs: number }
  | { type: 'error'; message: string };

export interface CacheStats {
  entries: number;
  hits: number;
  misses: number;
  invalidations: number;
  ttlSeconds: number;
}

export interface EventStats {
  eventTypes: string[];
  subscriberCount: number;
  subscribers: Record<string, number>;
}

export interface DashboardOverview {
  counts: {
    published: number;
    drafts: number;
    myQuestions: number;
    myConversations: number;
    totalQuestions: number;
    answered: number;
    conversations: number;
    todayQuestions: number;
  };
  satisfaction: { up: number; down: number; rate: number | null };
  trend: { date: string; label: string; questions: number }[];
  categoryDistribution: { name: string; accent: string; count: number }[];
  topDocuments: { documentId: string; title: string; count: number }[];
  recentAudit: AuditLog[];
  runtime: { cache: CacheStats; events: EventStats };
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  items: Notification[];
  unreadCount: number;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  detail: unknown;
  createdAt: string;
}

export interface DesignPattern {
  id: string;
  name: string;
  tagline: string;
  problem: string;
  solution: string;
  where: string;
  files: string[];
  evidence: string;
}

export interface Architecture {
  tagline: string;
  stack: Record<string, string>;
  runtime: {
    configInstanceId: string;
    nodeEnv: string;
    llmConfigured: boolean;
    model: string;
    cache: CacheStats;
    rateLimiter: { limitPerMinute: number; activeBuckets: number };
    searchIndex: { documents: number; sections: number; terms: number; lastIndexedAt: string };
    events: EventStats;
  };
  patterns: DesignPattern[];
}
