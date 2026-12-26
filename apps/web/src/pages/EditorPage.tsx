import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Eye, FileText, PencilLine, Send } from 'lucide-react';
import { api } from '../lib/api';
import type { Category, DocumentDetail } from '../lib/types';
import { ErrorState, PageLoader } from '../components/Feedback';
import { Markdown } from '../components/Markdown';
import { useToast } from '../context/ToastContext';

interface EditorForm {
  title: string;
  categoryId: string;
  summary: string;
  tags: string;
  content: string;
  changeNote: string;
}

const EMPTY_FORM: EditorForm = {
  title: '',
  categoryId: '',
  summary: '',
  tags: '',
  content: '',
  changeNote: '',
};

function splitTags(input: string): string[] {
  return [...new Set(input.split(/[,，、\n]/).map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 8);
}

export function EditorPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { push } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [form, setForm] = useState<EditorForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<'save' | 'publish' | ''>('');
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(editing);
    setLoadError('');
    setDocument(null);
    setForm(EMPTY_FORM);
    setError('');
    Promise.all([api.knowledge.categories(), editing && id ? api.knowledge.document(id) : Promise.resolve(null)])
      .then(([categoryResult, detail]) => {
        if (cancelled) return;
        setCategories(categoryResult.items);
        if (detail) {
          setDocument(detail);
          setForm({
            title: detail.title,
            categoryId: detail.categoryId,
            summary: detail.summary,
            tags: detail.tags.join('，'),
            content: detail.content,
            changeNote: '',
          });
        } else {
          setForm({ ...EMPTY_FORM, categoryId: categoryResult.items[0]?.id ?? '' });
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, id]);

  const setField = (field: keyof EditorForm, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const validate = (): string => {
    if (form.title.trim().length < 2 || form.title.trim().length > 80) return '制度标题长度应为 2–80 个字符。';
    if (!form.categoryId) return '请选择一个主题分类。';
    if (form.summary.trim().length > 220) return '摘要不能超过 220 个字符。';
    if (splitTags(form.tags).length > 8) return '标签最多 8 个。';
    if (form.content.trim().length < 20) return '制度正文至少需要 20 个字符。';
    if (!/^#{2,3}\s+\S+/m.test(form.content)) return '正文至少需要一个 Markdown 小标题（如“## 一、申请条件”），用于生成检索片段与引用定位。';
    if (form.changeNote.length > 200) return '修订说明不能超过 200 个字符。';
    return '';
  };

  const persist = async (intent: 'save' | 'publish'): Promise<void> => {
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setError('');
    setSaving(intent);
    try {
      const payload = {
        title: form.title.trim(),
        categoryId: form.categoryId,
        summary: form.summary.trim(),
        tags: splitTags(form.tags),
        content: form.content,
        ...(editing ? { changeNote: form.changeNote.trim() || undefined } : {}),
      };
      let detail: DocumentDetail;
      if (editing && id) {
        detail = await api.knowledge.updateDocument(id, payload);
      } else {
        detail = await api.knowledge.createDocument(payload);
      }
      if (intent === 'publish' && detail.status === 'draft') {
        detail = await api.knowledge.publishDocument(detail.id, form.changeNote.trim() || undefined);
        push(`《${detail.title}》已发布并进入制度库`);
        navigate(`/library/${detail.id}`);
        return;
      }
      if (intent === 'publish') {
        push('修改已保存，制度仍为已发布状态');
        navigate(`/library/${detail.id}`);
        return;
      }
      push(editing ? '修改已保存，版本记录已更新' : '草稿已保存，可稍后继续编辑或发布');
      if (editing) {
        setDocument(detail);
        setForm((current) => ({ ...current, changeNote: '' }));
      } else {
        navigate(`/admin/${detail.id}/edit`, { replace: true });
      }
    } catch (err) {
      setError((err as Error).message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving('');
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void persist('save');
  };

  if (loading) return <PageLoader label="正在打开编辑器…" />;
  if (loadError) {
    return (
      <div className="page">
        <Link to="/admin" className="back-link">
          <ArrowLeft size={16} /> 返回制度管理
        </Link>
        <ErrorState message={loadError} />
      </div>
    );
  }

  const isPublished = document?.status === 'published';
  const primaryLabel = isPublished ? '保存修改' : '保存并发布';
  const primaryIntent: 'save' | 'publish' = isPublished ? 'save' : 'publish';

  return (
    <div className="page editor-page">
      <Link to="/admin" className="back-link">
        <ArrowLeft size={16} /> 返回制度管理
      </Link>

      <header className="editor-head">
        <div>
          <p className="page-kicker">{editing ? '修订制度' : '新制度'}</p>
          <h1>{editing ? form.title || '编辑制度' : '新建制度'}</h1>
          <p className="page-sub">
            {editing
              ? `当前 v${document?.version ?? 1}.0 · ${isPublished ? '已发布，保存后立即生效并通知知策' : '草稿，发布前仅管理员可见'}`
              : '先用草稿整理内容。发布后才会进入检索与问答。'}
          </p>
        </div>
        <div className="editor-mode" role="group" aria-label="视图模式">
          <button type="button" className={!preview ? 'active' : ''} onClick={() => setPreview(false)}>
            <PencilLine size={15} /> 编辑
          </button>
          <button type="button" className={preview ? 'active' : ''} onClick={() => setPreview(true)}>
            <Eye size={15} /> 预览
          </button>
        </div>
      </header>

      {error && (
        <div className="form-error editor-error" role="alert">
          {error}
        </div>
      )}

      <div className="editor-layout">
        <form className="editor-form panel" onSubmit={submit} noValidate>
          <div className="editor-form-section">
            <div className="editor-section-title">
              <span>01</span>
              <div>
                <h2>基本信息</h2>
                <p>帮助读者和检索系统快速判断这份制度是否相关。</p>
              </div>
            </div>
            <label className="field">
              <span>
                制度标题 <em>必填</em>
              </span>
              <input
                value={form.title}
                onChange={(event) => setField('title', event.target.value)}
                maxLength={80}
                placeholder="例如：本科生转专业管理办法"
              />
              <small>{form.title.length} / 80</small>
            </label>
            <div className="field-row">
              <label className="field">
                <span>
                  主题分类 <em>必填</em>
                </span>
                <select value={form.categoryId} onChange={(event) => setField('categoryId', event.target.value)}>
                  <option value="">请选择分类</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>标签</span>
                <input
                  value={form.tags}
                  onChange={(event) => setField('tags', event.target.value)}
                  placeholder="用逗号分隔，如：转专业，学籍"
                />
                <small>{splitTags(form.tags).length} / 8 个标签</small>
              </label>
            </div>
            <label className="field">
              <span>摘要</span>
              <textarea
                rows={2}
                value={form.summary}
                onChange={(event) => setField('summary', event.target.value)}
                maxLength={220}
                placeholder="用一两句话概括这份制度的核心内容，会显示在制度卡片上。"
              />
              <small>{form.summary.length} / 220</small>
            </label>
          </div>

          <div className="editor-form-section">
            <div className="editor-section-title">
              <span>02</span>
              <div>
                <h2>制度正文</h2>
                <p>支持 Markdown。使用 ## / ### 分节，系统会自动生成目录、检索片段和引用位置。</p>
              </div>
            </div>
            <label className="field">
              <span>
                正文 <em>必填</em>
              </span>
              <textarea
                className="content-textarea"
                value={form.content}
                onChange={(event) => setField('content', event.target.value)}
                rows={24}
                spellCheck={false}
                placeholder={'## 一、总则\n\n第一条 为规范……\n\n## 二、申请条件\n\n……'}
              />
              <small>{form.content.length} 字符 · 建议每节保持一个完整主题</small>
            </label>
          </div>

          {editing && (
            <div className="editor-form-section editor-form-last">
              <div className="editor-section-title">
                <span>03</span>
                <div>
                  <h2>修订记录</h2>
                  <p>保存后版本号会自动加一，原版本仍可在历史记录中查阅。</p>
                </div>
              </div>
              <label className="field">
                <span>修订说明</span>
                <input
                  value={form.changeNote}
                  onChange={(event) => setField('changeNote', event.target.value)}
                  maxLength={200}
                  placeholder="例如：更新申请条件与办理时间"
                />
              </label>
            </div>
          )}
        </form>

        <aside className="editor-aside">
          {preview ? (
            <section className="panel editor-preview">
              <div className="panel-head">
                <div>
                  <p className="panel-kicker">读者视图</p>
                  <h2>{form.title || '未命名制度'}</h2>
                </div>
              </div>
              {form.summary && <p className="editor-preview-summary">{form.summary}</p>}
              {form.content.trim() ? (
                <Markdown>{form.content}</Markdown>
              ) : (
                <p className="editor-preview-empty">在左侧填写正文后，这里会显示发布效果。</p>
              )}
            </section>
          ) : (
            <section className="panel editor-guide">
              <p className="panel-kicker">书写提示</p>
              <h2>让条款更容易被引用</h2>
              <ul>
                <li>
                  <span>01</span>
                  用 <code>## 一、申请条件</code> 这样的二级标题划分章节，每个章节会成为一个可独立引用的片段。
                </li>
                <li>
                  <span>02</span>
                  在条款中写清楚适用对象、条件、时间和办理方式，避免“另行通知”这类无法检索的表述。
                </li>
                <li>
                  <span>03</span>
                  引用编号和修订说明会自动进入版本记录。发布前先切到“预览”检查排版。
                </li>
              </ul>
              <div className="editor-guide-note">
                <FileText size={17} aria-hidden="true" />
                <span>发布即生效。知策会通过观察者事件自动刷新索引与缓存。</span>
              </div>
            </section>
          )}
        </aside>
      </div>

      <div className="editor-actionbar">
        <p>
          <Check size={15} aria-hidden="true" />
          {editing ? '保存会生成新的历史版本。' : '保存后仍为草稿，发布前不会出现在制度库。'}
        </p>
        <div>
          {!isPublished && (
            <button
              type="button"
              className="button button-outline"
              disabled={Boolean(saving)}
              onClick={() => void persist('save')}
            >
              {saving === 'save' ? '保存中…' : '仅保存草稿'}
            </button>
          )}
          <button
            type="button"
            className="button button-primary"
            disabled={Boolean(saving)}
            onClick={() => void persist(primaryIntent)}
          >
            {primaryIntent === 'publish' ? <Send size={17} /> : <Check size={17} />}
            {saving === primaryIntent ? '正在保存…' : primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
