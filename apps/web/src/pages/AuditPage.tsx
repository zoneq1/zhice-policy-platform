import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  FileText,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AuditLog } from '../lib/types';
import { formatDate, formatRelative } from '../lib/format';
import { EmptyState, ErrorState, PageLoader } from '../components/Feedback';

interface ActionMeta {
  label: string;
  group: 'knowledge' | 'qa';
  tone: string;
  icon: typeof FileText;
}

const ACTIONS: Record<string, ActionMeta> = {
  'knowledge.published': { label: '发布制度', group: 'knowledge', tone: 'green', icon: FileText },
  'knowledge.updated': { label: '修订制度', group: 'knowledge', tone: 'blue', icon: Pencil },
  'knowledge.unpublished': { label: '下架制度', group: 'knowledge', tone: 'amber', icon: Archive },
  'knowledge.deleted': { label: '删除制度', group: 'knowledge', tone: 'red', icon: Trash2 },
  'qa.answered': { label: '生成回答', group: 'qa', tone: 'green', icon: MessageSquareText },
  'qa.cached': { label: '命中缓存', group: 'qa', tone: 'blue', icon: Zap },
  'qa.rate_limited': { label: '触发限流', group: 'qa', tone: 'amber', icon: ShieldCheck },
  'qa.failed': { label: '回答失败', group: 'qa', tone: 'red', icon: ShieldCheck },
};

function actionMeta(action: string): ActionMeta {
  return ACTIONS[action] ?? { label: action, group: action.startsWith('qa.') ? 'qa' : 'knowledge', tone: 'muted', icon: ShieldCheck };
}

function detailOf(log: AuditLog): Record<string, unknown> {
  return log.detail && typeof log.detail === 'object' ? (log.detail as Record<string, unknown>) : {};
}

function logTitle(log: AuditLog): string {
  const detail = detailOf(log);
  if (typeof detail.title === 'string' && detail.title) return detail.title;
  if (typeof detail.question === 'string' && detail.question) return detail.question;
  return log.entityId ? `记录 ${log.entityId.slice(0, 8)}` : '系统事件';
}

function logSummary(log: AuditLog): string {
  const detail = detailOf(log);
  const parts: string[] = [];
  if (typeof detail.version === 'number') parts.push(`v${detail.version}.0`);
  if (typeof detail.responseMs === 'number') parts.push(`${detail.responseMs} ms`);
  if (typeof detail.provider === 'string') parts.push(detail.provider);
  if (typeof detail.reason === 'string') parts.push(detail.reason);
  if (typeof detail.retryAfterSeconds === 'number') parts.push(`${detail.retryAfterSeconds} 秒后可重试`);
  return parts.join(' · ') || log.entityType;
}

interface AuditSource {
  sectionId: string;
  documentId: string;
  documentTitle: string;
  sectionTitle: string;
}

function sourcesOf(detail: Record<string, unknown>): AuditSource[] {
  if (!Array.isArray(detail.sources)) return [];
  return detail.sources.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const source = item as Record<string, unknown>;
    if (
      typeof source.sectionId !== 'string'
      || typeof source.documentId !== 'string'
      || typeof source.documentTitle !== 'string'
      || typeof source.sectionTitle !== 'string'
    ) {
      return [];
    }
    return [{
      sectionId: source.sectionId,
      documentId: source.documentId,
      documentTitle: source.documentTitle,
      sectionTitle: source.sectionTitle,
    }];
  });
}

function AuditDetailBody({ log, meta }: { log: AuditLog; meta: ActionMeta }) {
  const detail = detailOf(log);
  const question = typeof detail.question === 'string' ? detail.question : '';
  const answer = typeof detail.answer === 'string' ? detail.answer : '';
  const sources = sourcesOf(detail);
  const citationCount = Array.isArray(detail.citations) ? detail.citations.length : sources.length;
  const facts: string[] = [];
  if (typeof detail.provider === 'string') facts.push(`回答引擎：${detail.provider}`);
  if (typeof detail.latencyMs === 'number') facts.push(`耗时：${detail.latencyMs} ms`);
  if (detail.cached === true) facts.push('缓存命中');
  if (detail.fallbackUsed === true) facts.push('已切换本地降级');
  if (typeof detail.retryAfterSeconds === 'number') facts.push(`${detail.retryAfterSeconds} 秒后可重试`);
  if (citationCount > 0) facts.push(`引用 ${citationCount} 处`);

  return (
    <div className="audit-detail-card">
      {meta.group === 'qa' ? (
        <>
          {question ? (
            <div className="audit-detail-block">
              <span className="audit-detail-label">学生提问</span>
              <p className="audit-question">{question}</p>
            </div>
          ) : (
            <p className="audit-snapshot-note">这条早期记录没有保存问答内容，仅保留执行信息。</p>
          )}
          {answer && (
            <div className="audit-detail-block">
              <span className="audit-detail-label">回答内容</span>
              <p className="audit-answer">{answer}</p>
            </div>
          )}
          {sources.length > 0 && (
            <div className="audit-detail-block">
              <span className="audit-detail-label">引用来源</span>
              <div className="audit-sources">
                {sources.map((source) => (
                  <Link
                    key={source.sectionId}
                    className="audit-source"
                    to={`/library/${source.documentId}?section=${source.sectionId}`}
                  >
                    <span>{source.documentTitle}</span>
                    <em>{source.sectionTitle}</em>
                  </Link>
                ))}
              </div>
            </div>
          )}
          {facts.length > 0 && <p className="audit-facts">{facts.join(' · ')}</p>}
        </>
      ) : (
        <>
          {typeof detail.title === 'string' && (
            <p className="audit-event-title">
              {detail.title}
              {typeof detail.version === 'number' ? ` · v${detail.version}.0` : ''}
            </p>
          )}
          {facts.length > 0 && <p className="audit-facts">{facts.join(' · ')}</p>}
        </>
      )}
      <details className="audit-raw">
        <summary>查看技术字段</summary>
        <pre>{JSON.stringify({ id: log.id, entityType: log.entityType, entityId: log.entityId, detail: log.detail }, null, 2)}</pre>
      </details>
    </div>
  );
}

export function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<'all' | 'knowledge' | 'qa'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.community
      .auditLogs()
      .then((data) => {
        if (!cancelled) setLogs(data.items);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const counts = useMemo(
    () => ({
      knowledge: logs.filter((log) => actionMeta(log.action).group === 'knowledge').length,
      qa: logs.filter((log) => actionMeta(log.action).group === 'qa').length,
    }),
    [logs],
  );

  const filtered = useMemo(() => {
    const lower = keyword.toLowerCase();
    return logs
      .filter((log) => (group === 'all' ? true : actionMeta(log.action).group === group))
      .filter((log) =>
        lower
          ? `${log.actorName} ${log.action} ${actionMeta(log.action).label} ${logTitle(log)}`
              .toLowerCase()
              .includes(lower)
          : true,
      );
  }, [logs, group, keyword]);

  if (loading && logs.length === 0 && !error) return <PageLoader label="正在读取审计记录…" />;

  return (
    <div className="page audit-page">
      <header className="page-head">
        <div>
          <p className="page-kicker">可追溯的操作记录</p>
          <h1>审计日志</h1>
          <p className="page-sub">
            制度的变更与每一次问答调用都通过观察者写入管理员审计流，展开即可查看学生提问、回答内容与引用来源。
          </p>
        </div>
        <button type="button" className="button button-outline button-sm" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw size={16} /> 刷新记录
        </button>
      </header>

      <div className="audit-summary">
        <div>
          <span className="audit-summary-icon">
            <ShieldCheck size={19} />
          </span>
          <span>
            <em>累计事件</em>
            <strong>{logs.length}</strong>
          </span>
        </div>
        <div>
          <span className="audit-summary-icon">
            <FileText size={19} />
          </span>
          <span>
            <em>制度变更</em>
            <strong>{counts.knowledge}</strong>
          </span>
        </div>
        <div>
          <span className="audit-summary-icon">
            <MessageSquareText size={19} />
          </span>
          <span>
            <em>问答调用</em>
            <strong>{counts.qa}</strong>
          </span>
        </div>
        <p>事件由知识变更总线与受保护的回答网关产生。</p>
      </div>

      <div className="audit-toolbar">
        <div className="status-tabs" role="tablist" aria-label="事件类型">
          {(
            [
              ['all', '全部', logs.length],
              ['knowledge', '制度变更', counts.knowledge],
              ['qa', '问答调用', counts.qa],
            ] as ['all' | 'knowledge' | 'qa', string, number][]
          ).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={group === value}
              className={group === value ? 'active' : ''}
              onClick={() => setGroup(value)}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>
        <form
          className="admin-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setKeyword(searchInput.trim());
          }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="搜索操作人、事件或对象"
            aria-label="搜索审计日志"
          />
          <button type="submit">搜索</button>
        </form>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={26} />}
          title="没有匹配的审计记录"
          description="调整事件类型或搜索条件后再试。"
        />
      ) : (
        <div className="audit-list">
          {filtered.map((log) => {
            const meta = actionMeta(log.action);
            const Icon = meta.icon;
            return (
              <article key={log.id} className="audit-entry">
                <span className={`audit-icon audit-icon-${meta.tone}`} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div className="audit-main">
                  <div className="audit-line">
                    <span className={`audit-action audit-action-${meta.tone}`}>{meta.label}</span>
                    <strong>{logTitle(log)}</strong>
                  </div>
                  <p className="audit-meta">
                    <span>{log.actorName}</span>
                    <span>{logSummary(log)}</span>
                    <code>{log.action}</code>
                  </p>
                  <details className="audit-detail">
                    <summary>{meta.group === 'qa' ? '查看问答详情' : '查看事件详情'}</summary>
                    <AuditDetailBody log={log} meta={meta} />
                  </details>
                </div>
                <time className="audit-time" dateTime={log.createdAt} title={formatDate(log.createdAt, true)}>
                  {formatRelative(log.createdAt)}
                </time>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
