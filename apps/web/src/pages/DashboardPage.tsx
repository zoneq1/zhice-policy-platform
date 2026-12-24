import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronRight,
  Clock3,
  MessageSquareText,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ConversationSummary, DashboardOverview } from '../lib/types';
import { formatRelative, greeting } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorState, PageLoader } from '../components/Feedback';

const QUICK_QUESTIONS = [
  '转专业需要满足哪些条件？',
  '国家助学金如何申请？',
  '请假超过三天该怎么办理？',
];

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    Promise.all([api.dashboard.overview(), api.assistant.conversations()])
      .then(([nextOverview, nextConversations]) => {
        if (cancelled) return;
        setOverview(nextOverview);
        setConversations(nextConversations.items);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (error && !overview) {
    return (
      <div className="page">
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      </div>
    );
  }
  if (!overview) return <PageLoader label="正在打开工作台…" />;

  const isAdmin = user?.role === 'admin';
  const maxTrend = Math.max(...overview.trend.map((point) => point.questions), 1);
  const categoryMax = Math.max(...overview.categoryDistribution.map((item) => item.count), 1);
  const recentConversations = conversations.slice(0, 3);
  const satisfactionText =
    overview.satisfaction.rate === null ? '—' : `${Math.round(overview.satisfaction.rate * 100)}%`;

  const stats = [
    {
      label: '已发布制度',
      value: overview.counts.published,
      caption: `覆盖 ${overview.categoryDistribution.length} 个主题分类`,
      icon: BookOpen,
      tone: 'pine',
    },
    {
      label: isAdmin ? '今日提问' : '我的提问',
      value: isAdmin ? overview.counts.todayQuestions : overview.counts.myQuestions,
      caption: isAdmin ? `累计回答 ${overview.counts.answered} 次` : `共 ${overview.counts.myConversations} 段对话`,
      icon: MessageSquareText,
      tone: 'orange',
    },
    {
      label: '回答满意度',
      value: satisfactionText,
      caption: `${overview.satisfaction.up} 个有用 · ${overview.satisfaction.down} 个待改进`,
      icon: ThumbsUp,
      tone: 'leaf',
    },
    {
      label: isAdmin ? '累计对话' : '我的对话',
      value: isAdmin ? overview.counts.conversations : overview.counts.myConversations,
      caption: isAdmin ? `草稿 ${overview.counts.drafts} 份 · 知识库持续更新` : '回到对话，继续追问',
      icon: Clock3,
      tone: 'sand',
    },
  ];

  const goToAsk = (question?: string): void => {
    navigate('/assistant', question ? { state: { question } } : undefined);
  };

  return (
    <div className="page dashboard-page">
      <header className="page-head dashboard-head">
        <div>
          <p className="page-kicker">{greeting()}，{user?.name}</p>
          <h1>今天想了解点什么？</h1>
          <p className="page-sub">制度里的每一条，都值得问得清楚。</p>
        </div>
        <button type="button" className="button button-primary" onClick={() => goToAsk()}>
          <Sparkles size={18} />
          向知策提问
        </button>
      </header>

      <section className="stat-grid" aria-label="学习概览">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className={`stat-card stat-${stat.tone}`}>
              <div className="stat-top">
                <span>{stat.label}</span>
                <span className="stat-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
              </div>
              <strong className="stat-value">{stat.value}</strong>
              <p>{stat.caption}</p>
            </article>
          );
        })}
      </section>

      <div className="dash-grid dash-grid-top">
        <section className="panel trend-panel" aria-labelledby="trend-title">
          <div className="panel-head">
            <div>
              <p className="panel-kicker">近 7 天</p>
              <h2 id="trend-title">提问趋势</h2>
            </div>
            <span className="panel-badge">
              <BarChart3 size={14} /> 全局数据
            </span>
          </div>
          <div className="trend-chart" role="img" aria-label="最近七天提问数量柱状图">
            {overview.trend.map((point, index) => (
              <div className="trend-col" key={point.date}>
                <span className="trend-value">{point.questions > 0 ? point.questions : ''}</span>
                <div className="trend-track">
                  <span
                    className={`trend-bar ${index === overview.trend.length - 1 ? 'today' : ''}`}
                    style={{ height: `${Math.max((point.questions / maxTrend) * 100, point.questions ? 8 : 2)}%` }}
                  />
                </div>
                <span className="trend-label">{point.label}</span>
              </div>
            ))}
          </div>
          <p className="panel-footnote">
            今天已有 <strong>{overview.counts.todayQuestions}</strong> 个问题被认真回答。
          </p>
        </section>

        <section className="panel topic-panel" aria-labelledby="topic-title">
          <div className="panel-head">
            <div>
              <p className="panel-kicker">大家关心</p>
              <h2 id="topic-title">制度主题分布</h2>
            </div>
          </div>
          <ul className="topic-list">
            {overview.categoryDistribution.map((item) => (
              <li key={item.name}>
                <div className="topic-row">
                  <span className="topic-name">
                    <i style={{ background: item.accent }} aria-hidden="true" />
                    {item.name}
                  </span>
                  <span className="topic-count">{item.count} 份</span>
                </div>
                <div className="topic-track">
                  <span
                    style={{ width: `${(item.count / categoryMax) * 100}%`, background: item.accent }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="dash-grid dash-grid-bottom">
        <section className="panel recent-panel" aria-labelledby="recent-title">
          <div className="panel-head">
            <div>
              <p className="panel-kicker">继续上次</p>
              <h2 id="recent-title">最近的对话</h2>
            </div>
            <Link to="/assistant" className="text-link text-link-sm">
              全部对话 <ArrowRight size={15} />
            </Link>
          </div>
          {recentConversations.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText size={24} />}
              title="还没有对话"
              description="从一个小问题开始，知策会帮你找到依据。"
              action={
                <button type="button" className="button button-primary button-sm" onClick={() => goToAsk()}>
                  问第一个问题
                </button>
              }
            />
          ) : (
            <ul className="recent-list">
              {recentConversations.map((conversation) => (
                <li key={conversation.id}>
                  <Link to={`/assistant?c=${conversation.id}`} className="recent-item">
                    <span className="recent-icon">
                      <MessageSquareText size={18} aria-hidden="true" />
                    </span>
                    <span className="recent-copy">
                      <strong>{conversation.title}</strong>
                      <span>{conversation.lastMessage || '继续这段对话'}</span>
                    </span>
                    <span className="recent-meta">
                      <time dateTime={conversation.updatedAt}>{formatRelative(conversation.updatedAt)}</time>
                      <ChevronRight size={17} aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="quick-panel" aria-labelledby="quick-title">
          <p className="panel-kicker panel-kicker-light">不妨从这里开始</p>
          <h2 id="quick-title">试着问一句</h2>
          <div className="quick-list">
            {QUICK_QUESTIONS.map((question) => (
              <button key={question} type="button" onClick={() => goToAsk(question)}>
                <span>{question}</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="quick-note">回答将只依据已发布的校内制度。</p>
        </section>
      </div>

      {overview.topDocuments.length > 0 && (
        <section className="panel popular-panel" aria-labelledby="popular-title">
          <div className="panel-head">
            <div>
              <p className="panel-kicker">被引用最多</p>
              <h2 id="popular-title">常被查阅的制度</h2>
            </div>
            <Link to="/library" className="text-link text-link-sm">
              进入制度库 <ArrowRight size={15} />
            </Link>
          </div>
          <ol className="popular-list">
            {overview.topDocuments.slice(0, 4).map((doc, index) => (
              <li key={doc.documentId}>
                <Link to={`/library/${doc.documentId}`} className="popular-item">
                  <span className="popular-rank">0{index + 1}</span>
                  <strong>{doc.title}</strong>
                  <span className="popular-count">被引用 {doc.count} 次</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
