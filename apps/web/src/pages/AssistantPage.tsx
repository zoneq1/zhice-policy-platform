import {
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Cpu,
  FileText,
  History,
  Lightbulb,
  Loader2,
  MessageSquareText,
  PanelLeft,
  Plus,
  Quote,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { api, streamAsk } from '../lib/api';
import type {
  AskEvent,
  AssistantStatus,
  Category,
  Citation,
  ConversationSummary,
  Message,
} from '../lib/types';
import { excerpt, formatRelative } from '../lib/format';
import { Markdown } from '../components/Markdown';
import { ConfirmDialog, Modal } from '../components/Modal';
import { ErrorState, InlineLoader, PageLoader } from '../components/Feedback';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';

const SUGGESTIONS = [
  { category: '学籍与学业', text: '转专业需要满足哪些条件？' },
  { category: '奖助与资助', text: '国家助学金如何申请？' },
  { category: '校园生活', text: '请假超过三天应该怎么办理？' },
  { category: '校园生活', text: '宿舍可以使用大功率电器吗？' },
  { category: '数字与学术', text: '使用生成式人工智能完成作业的边界是什么？' },
];

const DOWN_REASONS = ['引用与问题无关', '回答不够完整', '没有检索到相关制度', '表述不够清楚'];

function mergeAnswerMessage(current: Message, event: Extract<AskEvent, { type: 'done' }>): Message {
  return { ...event.message, streaming: false, error: false, feedback: current.feedback };
}

export function AssistantPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const conversationParam = searchParams.get('c');
  const routedQuestion = (location.state as { question?: string } | null)?.question;

  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationLoading, setConversationLoading] = useState(Boolean(conversationParam));
  const [conversationError, setConversationError] = useState('');
  const [loadKey, setLoadKey] = useState(0);

  const [question, setQuestion] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sending, setSending] = useState(false);
  const [feedbackBusyId, setFeedbackBusyId] = useState('');
  const [feedbackTarget, setFeedbackTarget] = useState<Message | null>(null);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const refreshConversations = (): void => {
    api.assistant
      .conversations()
      .then((data) => setConversations(data.items))
      .catch(() => undefined);
  };

  const stopStreaming = (): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
  };

  const startNewConversation = (): void => {
    stopStreaming();
    setMessages([]);
    setConversationId(null);
    setConversationTitle('');
    setConversationLoading(false);
    setConversationError('');
    setHistoryOpen(false);
    setFeedbackTarget(null);
    navigate('/assistant', { replace: true });
    window.setTimeout(() => composerRef.current?.focus(), 0);
  };

  useEffect(() => {
    let cancelled = false;
    api.assistant
      .status()
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => undefined);
    api.knowledge
      .categories()
      .then((data) => {
        if (!cancelled) setCategories(data.items);
      })
      .catch(() => undefined);
    api.assistant
      .conversations()
      .then((data) => {
        if (!cancelled) setConversations(data.items);
      })
      .catch((err: Error) => {
        if (!cancelled) push(err.message, 'error');
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // 首次进入只需加载一次；后续由具体操作刷新。
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    stopStreaming();
    setFeedbackTarget(null);
    setConversationError('');
    if (!conversationParam) {
      setMessages([]);
      setConversationId(null);
      setConversationTitle('');
      setConversationLoading(false);
      return;
    }
    setConversationLoading(true);
    setConversationId(conversationParam);
    setConversationTitle('');
    api.assistant
      .conversation(conversationParam)
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages);
        setConversationId(data.conversation.id);
        setConversationTitle(data.conversation.title);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setConversationError(err.message);
        setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setConversationLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [conversationParam, loadKey]);

  // 工作台或空态中的“试着问一句”会带着问题跳转到这里，直接发起提问。
  // 延迟一个事件循环，既能让 StrictMode 的首次 effect 被清理，也避免与对话加载打架。
  useEffect(() => {
    if (!routedQuestion) return;
    const timer = window.setTimeout(() => {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
      void sendQuestion(routedQuestion);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [routedQuestion]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const textarea = composerRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 168)}px`;
  }, [question]);

  const openConversation = (id: string): void => {
    setHistoryOpen(false);
    if (id === conversationId) return;
    navigate(`/assistant?c=${encodeURIComponent(id)}`);
  };

  const openCitation = (citation: Citation): void => {
    navigate(`/library/${citation.documentId}?section=${encodeURIComponent(citation.sectionTitle)}`);
  };

  const sendQuestion = async (suggestion?: string): Promise<void> => {
    const text = (suggestion ?? question).trim();
    if (sending) return;
    if (text.length < 2) {
      push('请至少输入 2 个字符再提问', 'info');
      composerRef.current?.focus();
      return;
    }
    if (text.length > 500) {
      push('问题最多 500 个字符，请精简后再试', 'error');
      return;
    }

    const stamp = Date.now();
    const tempUserId = `local-user-${stamp}`;
    const tempAnswerId = `local-answer-${stamp}`;
    const optimisticUser: Message = {
      id: tempUserId,
      conversationId: conversationId ?? '',
      role: 'user',
      content: text,
      citations: [],
      provider: null,
      mode: null,
      latencyMs: null,
      feedback: null,
      feedbackNote: null,
      createdAt: new Date().toISOString(),
    };
    const optimisticAnswer: Message = {
      ...optimisticUser,
      id: tempAnswerId,
      role: 'assistant',
      content: '',
      streaming: true,
    };
    setQuestion('');
    setConversationError('');
    setFeedbackTarget(null);
    setMessages((current) => [...current, optimisticUser, optimisticAnswer]);
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let settled = false;

    try {
      await streamAsk(
        {
          question: text,
          conversationId: conversationId ?? undefined,
          categoryId: categoryId || undefined,
        },
        (event) => {
          if (controller.signal.aborted) return;
          if (event.type === 'start') {
            setConversationId(event.conversationId);
            setConversationTitle(event.conversationTitle);
            setMessages((current) =>
              current.map((message) => {
                if (message.id === tempUserId) return event.userMessage;
                if (message.id === tempAnswerId) {
                  return {
                    ...message,
                    citations: event.citations,
                    mode: event.mode,
                    provider: event.provider,
                  };
                }
                return message;
              }),
            );
            refreshConversations();
          } else if (event.type === 'meta') {
            setMessages((current) =>
              current.map((message) =>
                message.id === tempAnswerId
                  ? {
                      ...message,
                      provider: event.provider,
                      mode: event.fallback ? 'local' : status?.mode ?? message.mode,
                    }
                  : message,
              ),
            );
          } else if (event.type === 'delta') {
            setMessages((current) =>
              current.map((message) =>
                message.id === tempAnswerId
                  ? { ...message, content: message.content + event.text }
                  : message,
              ),
            );
          } else if (event.type === 'reset') {
            setMessages((current) =>
              current.map((message) =>
                message.id === tempAnswerId ? { ...message, content: '' } : message,
              ),
            );
          } else if (event.type === 'error') {
            settled = true;
            setMessages((current) =>
              current.map((message) =>
                message.id === tempAnswerId
                  ? {
                      ...message,
                      content: event.message,
                      streaming: false,
                      error: true,
                    }
                  : message,
              ),
            );
          } else if (event.type === 'done') {
            settled = true;
            setMessages((current) =>
              current.map((message) =>
                message.id === tempAnswerId
                  ? mergeAnswerMessage(message, event)
                  : message,
              ),
            );
            refreshConversations();
          }
        },
        controller.signal,
      );
      if (!controller.signal.aborted && !settled) {
        setMessages((current) =>
          current.map((message) =>
            message.id === tempAnswerId
              ? {
                  ...message,
                  content: '连接提前结束，回答没有完整送达。请重试一次。',
                  streaming: false,
                  error: true,
                }
              : message,
          ),
        );
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError' && !controller.signal.aborted) {
        setMessages((current) =>
          current.map((message) =>
            message.id === tempAnswerId
              ? {
                  ...message,
                  content: (err as Error).message || '提问没有成功，请稍后重试。',
                  streaming: false,
                  error: true,
                }
              : message,
          ),
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSending(false);
        refreshConversations();
      }
    }
  };

  const updateFeedbackInMessages = (updated: Message): void => {
    setMessages((current) =>
      current.map((message) => (message.id === updated.id ? updated : message)),
    );
  };

  const sendUpFeedback = async (message: Message): Promise<void> => {
    if (feedbackBusyId) return;
    const nextValue = message.feedback === 'up' ? null : 'up';
    setFeedbackBusyId(message.id);
    try {
      const result = await api.assistant.feedback(message.id, nextValue);
      updateFeedbackInMessages(result.message);
      push(nextValue === 'up' ? '感谢认可，这条回答会更有信心' : '已取消好评');
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setFeedbackBusyId('');
    }
  };

  const openDownFeedback = (message: Message): void => {
    setFeedbackNote(message.feedbackNote ?? '');
    setFeedbackTarget(message);
  };

  const submitDownFeedback = async (): Promise<void> => {
    if (!feedbackTarget || feedbackBusy) return;
    setFeedbackBusy(true);
    try {
      const result = await api.assistant.feedback(
        feedbackTarget.id,
        'down',
        feedbackNote.trim() || undefined,
      );
      updateFeedbackInMessages(result.message);
      setFeedbackTarget(null);
      setFeedbackNote('');
      push('收到，我们会依据你的反馈继续改进');
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setFeedbackBusy(false);
    }
  };

  const removeConversation = async (): Promise<void> => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api.assistant.deleteConversation(deleteTarget.id);
      setConversations((current) => current.filter((item) => item.id !== deleteTarget.id));
      const removedCurrent = deleteTarget.id === conversationId;
      setDeleteTarget(null);
      if (removedCurrent) startNewConversation();
      push('对话已删除');
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendQuestion();
    }
  };

  const activeTitle =
    conversationTitle ||
    conversations.find((item) => item.id === conversationId)?.title ||
    '智能问答';
  const scopeName = categories.find((category) => category.id === categoryId)?.name;
  const canSend = !sending && question.trim().length >= 2;

  return (
    <div className="assistant-page">
      <aside className={`chat-history ${historyOpen ? 'is-open' : ''}`}>
        <div className="chat-history-head">
          <div>
            <p className="panel-kicker">我的对话</p>
            <h2>对话记录</h2>
          </div>
          <button
            type="button"
            className="chat-new-button"
            onClick={startNewConversation}
            title="开始新对话"
            aria-label="开始新对话"
          >
            <Plus size={20} />
          </button>
        </div>
        <button type="button" className="chat-new-wide" onClick={startNewConversation}>
          <Plus size={17} /> 发起新对话
        </button>
        <div className="chat-history-list">
          {historyLoading ? (
            <InlineLoader label="正在读取对话…" />
          ) : conversations.length === 0 ? (
            <div className="chat-history-empty">
              <MessageSquareText size={24} aria-hidden="true" />
              <p>还没有历史对话。</p>
              <span>把第一个校园问题交给知策吧。</span>
            </div>
          ) : (
            conversations.map((item) => {
              const active = item.id === conversationId;
              return (
                <div key={item.id} className={`conversation-item ${active ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    className="conversation-open"
                    onClick={() => openConversation(item.id)}
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="conversation-title">{item.title}</span>
                    <span className="conversation-meta">
                      <History size={12} /> {formatRelative(item.updatedAt)} · {item.messageCount} 条消息
                    </span>
                    <span className="conversation-preview">{excerpt(item.lastMessage, 36)}</span>
                  </button>
                  <button
                    type="button"
                    className="conversation-delete"
                    onClick={() => setDeleteTarget(item)}
                    title="删除这个对话"
                    aria-label={`删除对话：${item.title}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })
          )}
        </div>
        <p className="chat-history-note">
          <Quote size={13} /> 每条回答都附有可回到原文的依据。
        </p>
      </aside>
      {historyOpen && (
        <button
          type="button"
          className="chat-history-scrim"
          aria-label="关闭对话记录"
          onClick={() => setHistoryOpen(false)}
        />
      )}

      <section className="chat-main">
        <header className="chat-header">
          <button
            type="button"
            className="chat-history-toggle"
            onClick={() => setHistoryOpen(true)}
            aria-label="打开对话记录"
          >
            <PanelLeft size={19} />
          </button>
          <div className="chat-header-copy">
            <p className="page-kicker">基于已发布制度的校园问答</p>
            <h1>{messages.length > 0 ? activeTitle : '智能问答'}</h1>
          </div>
          <span className={`chat-mode-pill ${status?.mode === 'llm' ? 'is-llm' : ''}`}>
            {status?.mode === 'llm' ? <Sparkles size={14} /> : <Cpu size={14} />}
            {status
              ? status.mode === 'llm'
                ? `在线大模型 · ${status.model}`
                : '本地知识引擎 · 免密钥'
              : '正在连接引擎'}
          </span>
        </header>

        <div className="chat-scroll" ref={scrollerRef}>
          {conversationLoading ? (
            <PageLoader label="正在翻开这段对话…" />
          ) : conversationError ? (
            <div className="chat-error-panel">
              <ErrorState
                message={conversationError}
                onRetry={() => setLoadKey((value) => value + 1)}
              />
              <button type="button" className="text-button" onClick={startNewConversation}>
                开始一段新对话
              </button>
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-welcome">
              <div className="welcome-mark" aria-hidden="true">
                <span>问</span>
                <i>知</i>
                <b>策</b>
              </div>
              <p className="page-kicker">问得具体，答得有据</p>
              <h2>
                {user?.name ? `${user.name}，` : ''}今天想了解什么？
              </h2>
              <p className="welcome-lede">
                从学校已发布的制度里查找依据。回答中的每一个引用，都可以点开回到原文。
              </p>
              <div className="suggestion-grid">
                {SUGGESTIONS.map((item, index) => (
                  <button
                    type="button"
                    key={item.text}
                    className="suggestion-card"
                    onClick={() => void sendQuestion(item.text)}
                    disabled={sending}
                  >
                    <span className="suggestion-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="suggestion-copy">
                      <em>{item.category}</em>
                      <strong>{item.text}</strong>
                    </span>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="welcome-notes">
                <span>
                  <Quote size={15} /> 答案附引用，可回到原文
                </span>
                <span>
                  <Lightbulb size={15} /> 支持基于上下文继续追问
                </span>
                <span>
                  <FileText size={15} /> 仅检索已发布制度
                </span>
              </div>
            </div>
          ) : (
            <div className="message-list" role="log" aria-live="polite" aria-label="对话消息">
              {messages.map((message) =>
                message.role === 'user' ? (
                  <article key={message.id} className="message-row message-user">
                    <div className="message-user-bubble">
                      <span className="sr-only">你的问题：</span>
                      {message.content}
                    </div>
                  </article>
                ) : (
                  <article
                    key={message.id}
                    className={`message-row message-assistant ${message.error ? 'is-error' : ''}`}
                  >
                    <div className="message-avatar" aria-hidden="true">
                      策
                    </div>
                    <div className="message-main">
                      <div className="message-meta">
                        <span>知策</span>
                        {message.streaming && (
                          <span className="message-thinking">
                            <Loader2 size={13} className="spin" /> 正在组织回答…
                          </span>
                        )}
                        {!message.streaming && !message.error && message.mode && (
                          <span>
                            {message.mode === 'llm' ? '大模型生成' : '本地检索生成'}
                            {message.latencyMs !== null && ` · ${message.latencyMs} ms`}
                          </span>
                        )}
                      </div>
                      {message.error ? (
                        <div className="message-error" role="alert">
                          {message.content || '这次回答没有成功，请稍后再试。'}
                        </div>
                      ) : message.content ? (
                        <div className="message-content">
                          <Markdown
                            onCitation={(index) => {
                              const citation = message.citations.find((item) => item.index === index);
                              if (citation) openCitation(citation);
                            }}
                          >
                            {message.content}
                          </Markdown>
                          {message.streaming && <span className="stream-caret" aria-hidden="true" />}
                        </div>
                      ) : (
                        <div className="message-waiting">
                          <span />
                          <span />
                          <span />
                          <em>{message.citations.length > 0 ? '正在核对相关条款…' : '正在检索制度库…'}</em>
                        </div>
                      )}

                      {!message.error && message.citations.length > 0 && (
                        <div className="citation-block">
                          <div className="citation-heading">
                            <Quote size={14} /> 回答依据 · {message.citations.length} 条相关原文
                          </div>
                          <div className="message-citations">
                            {message.citations.map((citation) => (
                              <button
                                type="button"
                                key={`${message.id}-${citation.index}`}
                                className="citation-card"
                                onClick={() => openCitation(citation)}
                                title={`打开《${citation.documentTitle}》中的“${citation.sectionTitle}”`}
                              >
                                <span className="citation-number">{citation.index}</span>
                                <span className="citation-copy">
                                  <em>
                                    {citation.categoryName} · {citation.sectionTitle}
                                  </em>
                                  <strong>{citation.documentTitle}</strong>
                                </span>
                                <ChevronRight size={16} aria-hidden="true" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {!message.streaming && !message.error && (
                        <div className="message-actions">
                          <span>这个回答有帮助吗？</span>
                          <button
                            type="button"
                            className={`feedback-button ${message.feedback === 'up' ? 'is-active' : ''}`}
                            onClick={() => void sendUpFeedback(message)}
                            disabled={feedbackBusyId === message.id}
                            aria-pressed={message.feedback === 'up'}
                            aria-label="这个回答有帮助"
                            title="有帮助"
                          >
                            <ThumbsUp size={15} />
                          </button>
                          <button
                            type="button"
                            className={`feedback-button ${message.feedback === 'down' ? 'is-active is-down' : ''}`}
                            onClick={() => openDownFeedback(message)}
                            disabled={feedbackBusyId === message.id}
                            aria-pressed={message.feedback === 'down'}
                            aria-label="这个回答没有帮助"
                            title="没有帮助"
                          >
                            <ThumbsDown size={15} />
                          </button>
                          {message.feedback && (
                            <span className="feedback-saved">
                              <Check size={12} /> 已记录
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ),
              )}
            </div>
          )}
        </div>

        <form
          className="composer-wrap"
          onSubmit={(event) => {
            event.preventDefault();
            void sendQuestion();
          }}
        >
          <div className={`composer ${sending ? 'is-sending' : ''}`}>
            <div className="composer-topline">
              <label className="composer-scope">
                <span>检索范围</span>
                <select
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  disabled={sending}
                  aria-label="限定检索的制度分类"
                >
                  <option value="">全部已发布制度</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              {scopeName && (
                <span className="composer-scope-note">下一问只会在「{scopeName}」里查找依据</span>
              )}
              {sending && <span className="composer-stream-note">回答生成中，可以先读完再追问</span>}
            </div>
            <div className="composer-row">
              <textarea
                ref={composerRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={500}
                placeholder={sending ? '回答正在生成…' : '问一个具体的校园问题，例如：转专业需要满足哪些条件？'}
                aria-label="输入你的问题"
                disabled={sending}
              />
              <button
                type="submit"
                className="composer-send"
                disabled={!canSend}
                aria-label={sending ? '正在生成回答' : '发送问题'}
                title={sending ? '正在生成回答' : '发送（Enter）'}
              >
                {sending ? <Loader2 size={19} className="spin" /> : <Send size={19} />}
              </button>
            </div>
            <div className="composer-foot">
              <span>
                <kbd>Enter</kbd> 发送 · <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行
              </span>
              <span className={question.length > 450 ? 'count-near-limit' : ''}>
                {question.length}/500
              </span>
            </div>
          </div>
          <p className="composer-disclaimer">
            知策根据已发布制度给出参考回答；涉及个人学籍、奖助等具体事项，请以学院和主管部门的正式答复为准。
          </p>
        </form>
      </section>

      <Modal
        open={Boolean(feedbackTarget)}
        title="这个回答哪里可以更好？"
        description="你的反馈会帮助我们改进检索与回答。说明为选填，最多 300 字。"
        onClose={() => {
          if (!feedbackBusy) setFeedbackTarget(null);
        }}
        size="md"
        footer={
          <>
            <button
              type="button"
              className="button button-ghost"
              disabled={feedbackBusy}
              onClick={() => setFeedbackTarget(null)}
            >
              先不反馈
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={feedbackBusy}
              onClick={() => void submitDownFeedback()}
            >
              {feedbackBusy ? '正在提交…' : '提交反馈'}
            </button>
          </>
        }
      >
        <div className="feedback-reasons">
          {DOWN_REASONS.map((reason) => (
            <button
              type="button"
              key={reason}
              className={feedbackNote === reason ? 'is-selected' : ''}
              onClick={() => setFeedbackNote(reason)}
              disabled={feedbackBusy}
            >
              {reason}
            </button>
          ))}
        </div>
        <label className="field feedback-note-field">
          <span>补充说明（选填）</span>
          <textarea
            value={feedbackNote}
            onChange={(event) => setFeedbackNote(event.target.value)}
            maxLength={300}
            rows={4}
            placeholder="可以告诉我们哪个引用不对，或者你期待补充什么…"
            disabled={feedbackBusy}
          />
          <small>{feedbackNote.length}/300</small>
        </label>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除这段对话？"
        description={`“${deleteTarget?.title ?? ''}”及其中全部问答将被永久删除，无法恢复。`}
        confirmLabel="删除对话"
        danger
        busy={deleting}
        onConfirm={() => void removeConversation()}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
