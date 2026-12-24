import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Clock3, FileText, History, Pencil, UserRound } from 'lucide-react';
import { api } from '../lib/api';
import type { DocumentDetail } from '../lib/types';
import { formatDate } from '../lib/format';
import { ErrorState, PageLoader } from '../components/Feedback';
import { Markdown, sectionId } from '../components/Markdown';
import { Modal } from '../components/Modal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';

interface TocItem {
  level: 2 | 3;
  title: string;
}

interface VersionView {
  version: number;
  content: string;
  wordCount: number;
  changeNote: string;
  authorName: string;
}

function parseToc(content: string): TocItem[] {
  const items: TocItem[] = [];
  for (const line of content.split('\n')) {
    const match = /^(#{2,3})\s+(.+?)\s*#*$/.exec(line);
    if (match) items.push({ level: match[1].length as 2 | 3, title: match[2].replace(/[*_`]/g, '') });
  }
  return items;
}

export function DocumentPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const section = searchParams.get('section');
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [versionView, setVersionView] = useState<VersionView | null>(null);
  const [versionLoading, setVersionLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    setError('');
    api.knowledge
      .document(id)
      .then((data) => {
        if (!cancelled) setDoc(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const toc = useMemo(() => (doc ? parseToc(doc.content) : []), [doc]);

  useEffect(() => {
    if (!doc || !section) return;
    const target = document.getElementById(sectionId(section));
    if (!target) {
      push('未在当前版本中找到该条款，可能已被修订。', 'info');
      return;
    }
    target.classList.add('is-cited-highlight');
    const scrollTimer = window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
    const clearTimer = window.setTimeout(() => target.classList.remove('is-cited-highlight'), 3600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
      target.classList.remove('is-cited-highlight');
    };
  }, [doc, section, push]);

  const openVersion = async (version: number): Promise<void> => {
    try {
      setVersionLoading(true);
      const data = await api.knowledge.version(id, version);
      setVersionView(data);
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setVersionLoading(false);
    }
  };

  if (error) {
    return (
      <div className="page document-page">
        <Link to="/library" className="back-link">
          <ArrowLeft size={16} /> 返回制度库
        </Link>
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      </div>
    );
  }
  if (!doc) return <PageLoader label="正在打开制度原文…" />;

  return (
    <div className="page document-page">
      <nav className="breadcrumb" aria-label="面包屑">
        <Link to="/library">制度库</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{doc.categoryName}</span>
        <ChevronRight size={14} aria-hidden="true" />
        <span className="breadcrumb-current">{doc.title}</span>
      </nav>

      <div className="document-layout">
        <article className="document-paper">
          <header className="document-head">
            <div className="document-badges">
              <span className="doc-category doc-category-inline">{doc.categoryName}</span>
              {doc.status === 'draft' ? (
                <span className="status-badge status-draft">草稿预览</span>
              ) : (
                <span className="status-badge status-published">现行有效</span>
              )}
              {!doc.canEdit && doc.status === 'draft' && null}
            </div>
            <h1>{doc.title}</h1>
            <p className="document-summary">{doc.summary}</p>
            <div className="document-meta">
              <span>
                <UserRound size={15} aria-hidden="true" />
                {doc.ownerName}
              </span>
              <span>
                <History size={15} aria-hidden="true" />
                第 {doc.version} 版
              </span>
              <span>
                <Clock3 size={15} aria-hidden="true" />
                {formatDate(doc.updatedAt)} 更新
              </span>
              <span>
                <FileText size={15} aria-hidden="true" />
                {doc.wordCount} 字
              </span>
            </div>
            {doc.tags.length > 0 && (
              <div className="document-tags">
                {doc.tags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
            )}
          </header>
          <div className="document-divider">
            <span>知策 · 制度原文</span>
          </div>
          <Markdown className="document-content">{doc.content}</Markdown>
        </article>

        <aside className="document-aside" aria-label="文档信息">
          {doc.canEdit && (
            <Link to={`/admin/${doc.id}/edit`} className="button button-primary button-block button-sm">
              <Pencil size={16} /> 编辑这份制度
            </Link>
          )}

          <section className="aside-card">
            <h2>本文目录</h2>
            {toc.length === 0 ? (
              <p className="aside-muted">此制度暂无分节标题。</p>
            ) : (
              <ul className="toc-list">
                {toc.map((item, index) => (
                  <li key={`${item.title}-${index}`} className={item.level === 3 ? 'toc-sub' : ''}>
                    <button
                      type="button"
                      onClick={() => document.getElementById(sectionId(item.title))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    >
                      {item.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="aside-card">
            <div className="aside-title-row">
              <h2>版本记录</h2>
              <span>{doc.versions.length} 个版本</span>
            </div>
            <ul className="version-list">
              {doc.versions.map((version) => (
                <li key={version.id}>
                  {doc.canEdit || user?.role === 'admin' ? (
                    <button
                      type="button"
                      className="version-row version-button"
                      onClick={() => openVersion(version.version)}
                      disabled={versionLoading}
                    >
                      <span>
                        <strong>v{version.version}.0</strong>
                        <em>{version.changeNote || '常规修订'}</em>
                      </span>
                      <time>{formatDate(version.createdAt)}</time>
                    </button>
                  ) : (
                    <div className="version-row">
                      <span>
                        <strong>v{version.version}.0</strong>
                        <em>{version.changeNote || '常规修订'}</em>
                      </span>
                      <time>{formatDate(version.createdAt)}</time>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p className="aside-muted aside-footnote">
              <Clock3 size={13} aria-hidden="true" /> 首次发布 {formatDate(doc.publishedAt)}
            </p>
          </section>
        </aside>
      </div>

      <Modal
        open={versionView !== null}
        title={`历史版本 v${versionView?.version ?? ''}.0`}
        description={versionView ? `${versionView.authorName} · ${versionView.changeNote || '常规修订'}` : undefined}
        onClose={() => setVersionView(null)}
        size="lg"
      >
        {versionView && (
          <div className="version-preview">
            <p className="version-preview-note">以下是历史版本内容，仅供查阅，不代表当前有效制度。</p>
            <Markdown>{versionView.content}</Markdown>
          </div>
        )}
      </Modal>
    </div>
  );
}
