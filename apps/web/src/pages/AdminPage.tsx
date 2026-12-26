import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Eye,
  FileText,
  FolderPlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Category, DocumentSummary, DocumentStatus } from '../lib/types';
import { formatDate } from '../lib/format';
import { EmptyState, ErrorState, PageLoader } from '../components/Feedback';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../context/ToastContext';

type StatusFilter = 'all' | DocumentStatus;

const ACCENTS = [
  { label: '松墨', value: '#2E5A4C' },
  { label: '陶橙', value: '#B9603C' },
  { label: '苔绿', value: '#6B7B4A' },
  { label: '靛青', value: '#3E6078' },
  { label: '赭石', value: '#8A6A42' },
  { label: '绛紫', value: '#71516B' },
];

function StatusBadge({ status }: { status: DocumentStatus }) {
  return status === 'published' ? (
    <span className="status-badge status-published">已发布</span>
  ) : (
    <span className="status-badge status-draft">草稿</span>
  );
}

export function AdminPage() {
  const { push } = useToast();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [publishTarget, setPublishTarget] = useState<DocumentSummary | null>(null);
  const [publishNote, setPublishNote] = useState('');
  const [unpublishTarget, setUnpublishTarget] = useState<DocumentSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [categoryAccent, setCategoryAccent] = useState(ACCENTS[0].value);
  const [categoryError, setCategoryError] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [docResult, categoryResult] = await Promise.all([
        api.knowledge.documents(),
        api.knowledge.categories(),
      ]);
      setDocuments(docResult.items);
      setCategories(categoryResult.items);
    } catch (err) {
      if (!silent) setError((err as Error).message);
      else push((err as Error).message, 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: documents.length,
      published: documents.filter((doc) => doc.status === 'published').length,
      draft: documents.filter((doc) => doc.status === 'draft').length,
    }),
    [documents],
  );

  const filtered = useMemo(() => {
    const lower = keyword.trim().toLowerCase();
    return documents
      .filter((doc) => (statusFilter === 'all' ? true : doc.status === statusFilter))
      .filter((doc) => (categoryFilter ? doc.categoryId === categoryFilter : true))
      .filter((doc) =>
        lower
          ? `${doc.title} ${doc.summary} ${doc.tags.join(' ')} ${doc.categoryName}`
              .toLowerCase()
              .includes(lower)
          : true,
      )
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [documents, statusFilter, categoryFilter, keyword]);

  const closeCategoryModal = (): void => {
    if (categoryBusy) return;
    setCategoryOpen(false);
    setCategoryError('');
  };

  const createCategory = async (): Promise<void> => {
    setCategoryError('');
    if (categoryName.trim().length < 2 || categoryName.trim().length > 20) {
      setCategoryError('分类名称长度应为 2–20 个字符。');
      return;
    }
    if (categoryDescription.trim().length < 2) {
      setCategoryError('请填写至少 2 个字符的分类说明。');
      return;
    }
    setCategoryBusy(true);
    try {
      const created = await api.knowledge.createCategory({
        name: categoryName.trim(),
        description: categoryDescription.trim(),
        accent: categoryAccent,
      });
      push(`分类“${created.name}”已创建`);
      setCategoryOpen(false);
      setCategoryName('');
      setCategoryDescription('');
      setCategoryAccent(ACCENTS[0].value);
      await load(true);
    } catch (err) {
      setCategoryError((err as Error).message);
    } finally {
      setCategoryBusy(false);
    }
  };

  const publish = async (): Promise<void> => {
    if (!publishTarget) return;
    setBusy(true);
    try {
      await api.knowledge.publishDocument(publishTarget.id, publishNote.trim() || undefined);
      push(`《${publishTarget.title}》已发布`);
      setPublishTarget(null);
      setPublishNote('');
      await load(true);
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async (): Promise<void> => {
    if (!unpublishTarget) return;
    setBusy(true);
    try {
      await api.knowledge.unpublishDocument(unpublishTarget.id);
      push(`《${unpublishTarget.title}》已下架`);
      setUnpublishTarget(null);
      await load(true);
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.knowledge.deleteDocument(deleteTarget.id);
      push(`《${deleteTarget.title}》已删除`);
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && documents.length === 0 && !error) return <PageLoader label="正在整理制度台账…" />;

  return (
    <div className="page admin-page">
      <header className="page-head">
        <div>
          <p className="page-kicker">制度工作台</p>
          <h1>制度管理</h1>
          <p className="page-sub">每一次发布、修订与下架都会留下版本与审计记录。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="button button-outline button-sm" onClick={() => load()}>
            <RefreshCw size={16} /> 刷新
          </button>
          <button type="button" className="button button-outline button-sm" onClick={() => setCategoryOpen(true)}>
            <FolderPlus size={16} /> 新建分类
          </button>
          <Link to="/admin/new" className="button button-primary button-sm">
            <Plus size={17} /> 新建制度
          </Link>
        </div>
      </header>

      <div className="admin-overview">
        <div>
          <span>全部制度</span>
          <strong>{counts.all}</strong>
        </div>
        <div>
          <span>已发布</span>
          <strong>{counts.published}</strong>
        </div>
        <div>
          <span>草稿</span>
          <strong>{counts.draft}</strong>
        </div>
        <div>
          <span>主题分类</span>
          <strong>{categories.length}</strong>
        </div>
        <p>
          已发布制度会立即进入检索索引，并刷新问答缓存。
        </p>
      </div>

      <div className="admin-toolbar">
        <div className="status-tabs" role="tablist" aria-label="文档状态">
          {(
            [
              ['all', '全部', counts.all],
              ['published', '已发布', counts.published],
              ['draft', '草稿', counts.draft],
            ] as [StatusFilter, string, number][]
          ).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={statusFilter === value}
              className={statusFilter === value ? 'active' : ''}
              onClick={() => setStatusFilter(value)}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>
        <div className="admin-filters">
          <label className="select-wrap">
            <span className="sr-only">按分类筛选</span>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="">全部分类</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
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
              placeholder="搜索标题、标签"
              aria-label="搜索制度"
            />
            <button type="submit">搜索</button>
          </form>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileText size={26} />}
          title={documents.length === 0 ? '还没有制度' : '当前筛选下没有制度'}
          description={
            documents.length === 0
              ? '创建第一份制度草稿，整理规范后再发布到制度库。'
              : '调整状态、分类或搜索关键词后再看看。'
          }
          action={
            documents.length === 0 ? (
              <Link to="/admin/new" className="button button-primary button-sm">
                <Plus size={16} /> 新建制度
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>制度</th>
                <th>分类</th>
                <th>状态</th>
                <th>版本 / 字数</th>
                <th>最近更新</th>
                <th className="align-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc) => (
                <tr key={doc.id}>
                  <td data-label="制度">
                    <Link to={`/library/${doc.id}`} className="admin-doc-title">
                      {doc.title}
                    </Link>
                    <span className="admin-doc-summary">{doc.summary}</span>
                  </td>
                  <td data-label="分类">
                    <span className="admin-category" style={{ '--doc-accent': doc.categoryAccent } as CSSProperties}>
                      <i aria-hidden="true" />
                      {doc.categoryName}
                    </span>
                  </td>
                  <td data-label="状态">
                    <StatusBadge status={doc.status} />
                  </td>
                  <td data-label="版本 / 字数">
                    <span className="admin-version">v{doc.version}.0</span>
                    <span className="admin-words">{doc.wordCount} 字</span>
                  </td>
                  <td data-label="最近更新">
                    <time dateTime={doc.updatedAt}>{formatDate(doc.updatedAt)}</time>
                  </td>
                  <td data-label="操作" className="align-right">
                    <div className="row-actions">
                      <Link to={`/library/${doc.id}`} className="row-action" title="预览原文" aria-label={`预览 ${doc.title}`}>
                        <Eye size={16} />
                      </Link>
                      <Link to={`/admin/${doc.id}/edit`} className="row-action" title="编辑" aria-label={`编辑 ${doc.title}`}>
                        <Pencil size={16} />
                      </Link>
                      {doc.status === 'draft' ? (
                        <button
                          type="button"
                          className="row-action row-action-publish"
                          title="发布"
                          aria-label={`发布 ${doc.title}`}
                          onClick={() => {
                            setPublishNote('');
                            setPublishTarget(doc);
                          }}
                        >
                          <Send size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="row-action"
                          title="下架"
                          aria-label={`下架 ${doc.title}`}
                          onClick={() => setUnpublishTarget(doc)}
                        >
                          <Archive size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="row-action row-action-danger"
                        title="删除"
                        aria-label={`删除 ${doc.title}`}
                        onClick={() => setDeleteTarget(doc)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={publishTarget !== null}
        title="发布制度"
        description={publishTarget ? `《${publishTarget.title}》将进入制度库并参与问答检索。` : undefined}
        onClose={() => {
          if (!busy) setPublishTarget(null);
        }}
        size="sm"
        footer={
          <>
            <button type="button" className="button button-ghost" disabled={busy} onClick={() => setPublishTarget(null)}>
              取消
            </button>
            <button type="button" className="button button-primary" disabled={busy} onClick={() => void publish()}>
              {busy ? '发布中…' : '确认发布'}
            </button>
          </>
        }
      >
        <label className="field">
          <span>发布说明（可选）</span>
          <input
            value={publishNote}
            onChange={(event) => setPublishNote(event.target.value)}
            maxLength={200}
            placeholder="例如：2026 年春季学期起施行"
          />
        </label>
        <p className="modal-hint">发布后，检索索引与问答缓存会通过事件自动刷新，无需手动操作。</p>
      </Modal>

      <ConfirmDialog
        open={unpublishTarget !== null}
        title="下架这份制度？"
        description={
          unpublishTarget
            ? `《${unpublishTarget.title}》将退回草稿，不再作为问答依据。已有对话中的历史引用仍会保留。`
            : ''
        }
        confirmLabel="确认下架"
        busy={busy}
        onClose={() => setUnpublishTarget(null)}
        onConfirm={() => void unpublish()}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除制度与全部版本？"
        description={
          deleteTarget
            ? `《${deleteTarget.title}》及其全部历史版本将被永久删除，此操作无法撤销。`
            : ''
        }
        confirmLabel="永久删除"
        danger
        busy={busy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />

      <Modal
        open={categoryOpen}
        title="新建主题分类"
        description="分类用于组织制度，也是问答检索时缩小范围的入口。"
        onClose={closeCategoryModal}
        size="sm"
        footer={
          <>
            <button type="button" className="button button-ghost" disabled={categoryBusy} onClick={closeCategoryModal}>
              取消
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={categoryBusy}
              onClick={() => void createCategory()}
            >
              {categoryBusy ? '创建中…' : '创建分类'}
            </button>
          </>
        }
      >
        <div className="form-stack">
          {categoryError && (
            <div className="form-error" role="alert">
              {categoryError}
            </div>
          )}
          <label className="field">
            <span>分类名称</span>
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              maxLength={20}
              placeholder="例如：学籍与注册"
              autoFocus
            />
          </label>
          <label className="field">
            <span>分类说明</span>
            <textarea
              rows={2}
              value={categoryDescription}
              onChange={(event) => setCategoryDescription(event.target.value)}
              maxLength={60}
              placeholder="用一句话说明这个分类涵盖的内容"
            />
          </label>
          <div className="field">
            <span>标识颜色</span>
            <div className="accent-picker">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.value}
                  type="button"
                  className={categoryAccent === accent.value ? 'active' : ''}
                  style={{ '--swatch': accent.value } as CSSProperties}
                  onClick={() => setCategoryAccent(accent.value)}
                  aria-label={accent.label}
                  aria-pressed={categoryAccent === accent.value}
                  title={accent.label}
                >
                  <span aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
