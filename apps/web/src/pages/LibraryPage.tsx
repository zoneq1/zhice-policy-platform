import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Category, DocumentSummary } from '../lib/types';
import { formatDate } from '../lib/format';
import { EmptyState, ErrorState, InlineLoader, PageLoader } from '../components/Feedback';

export function LibraryPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.knowledge
      .categories()
      .then((data) => {
        if (!cancelled) setCategories(data.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.knowledge
      .documents({ categoryId: categoryId || undefined, keyword: keyword || undefined })
      .then((data) => {
        if (cancelled) return;
        setDocuments(data.items);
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
  }, [categoryId, keyword, reloadKey]);

  const submitSearch = (event: FormEvent): void => {
    event.preventDefault();
    setKeyword(searchInput.trim());
  };

  return (
    <div className="page library-page">
      <header className="page-head library-head">
        <div>
          <p className="page-kicker">知识底座</p>
          <h1>制度库</h1>
          <p className="page-sub">每份现行制度都经过整理与发布，是知策回答问题的唯一依据。</p>
        </div>
        <div className="library-total">
          <span>现行有效</span>
          <strong>{categories.reduce((sum, item) => sum + item.publishedCount, 0)}</strong>
          <em>份制度</em>
        </div>
      </header>

      <div className="library-toolbar">
        <form className="search-box" role="search" onSubmit={submitSearch}>
          <Search size={18} aria-hidden="true" />
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="搜索制度标题、摘要或关键词"
            aria-label="搜索制度"
          />
          {searchInput && (
            <button
              type="button"
              className="search-clear"
              aria-label="清空搜索"
              onClick={() => {
                setSearchInput('');
                setKeyword('');
              }}
            >
              <X size={16} />
            </button>
          )}
          <button type="submit" className="search-submit">
            搜索
          </button>
        </form>
        <div className="category-filter" aria-label="按分类筛选">
          <button
            type="button"
            className={`filter-chip ${categoryId === '' ? 'active' : ''}`}
            onClick={() => setCategoryId('')}
          >
            全部
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`filter-chip ${categoryId === category.id ? 'active' : ''}`}
              onClick={() => setCategoryId(category.id)}
            >
              {category.name}
              <span>{category.publishedCount}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="library-result-head">
        <p>
          {keyword ? (
            <>
              关于“<strong>{keyword}</strong>”的查找结果
            </>
          ) : categoryId ? (
            <>{categories.find((category) => category.id === categoryId)?.name ?? '当前分类'}</>
          ) : (
            '全部现行制度'
          )}
          <span> · {documents.length} 份</span>
        </p>
        {(keyword || categoryId) && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setKeyword('');
              setSearchInput('');
              setCategoryId('');
            }}
          >
            清除筛选
          </button>
        )}
      </div>

      {loading ? (
        <PageLoader label="正在检索制度…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<Search size={26} />}
          title="没有找到相关制度"
          description="换一个关键词或分类试试。也可以直接向知策描述你的情况。"
          action={
            <Link to="/assistant" className="button button-primary button-sm">
              去问知策
            </Link>
          }
        />
      ) : (
        <div className="document-grid">
          {documents.map((doc) => (
            <Link
              key={doc.id}
              to={`/library/${doc.id}`}
              className="document-card"
              style={{ '--doc-accent': doc.categoryAccent } as CSSProperties}
            >
              <div className="document-card-top">
                <span className="doc-category">
                  <i aria-hidden="true" />
                  {doc.categoryName}
                </span>
                <span className="doc-version">第 {doc.version} 版</span>
              </div>
              <h2>{doc.title}</h2>
              <p className="doc-summary">{doc.summary}</p>
              {doc.tags.length > 0 && (
                <div className="doc-tags">
                  {doc.tags.slice(0, 3).map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
              <div className="document-card-foot">
                <span>
                  <FileText size={14} aria-hidden="true" />
                  {doc.wordCount} 字 · {doc.sectionCount} 节
                </span>
                <span>{formatDate(doc.updatedAt)} 更新</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <div className="library-footnote">
        <BookOpen size={16} aria-hidden="true" />
        <span>制度由管理员发布并维护版本；历史版本可在文档详情中查看。</span>
        {loading && keyword && <InlineLoader label="更新中" />}
      </div>
    </div>
  );
}
