import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Cpu,
  Database,
  Gauge,
  GitBranch,
  Layers,
  MessageSquareText,
  Network,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Architecture } from '../lib/types';
import { formatDate } from '../lib/format';
import { ErrorState, PageLoader } from '../components/Feedback';

const STACK_LABELS: Record<string, string> = {
  api: '后端',
  web: '前端',
  storage: '存储',
  auth: '认证',
  ai: '智能生成',
};

const PIPELINE = [
  {
    number: '01',
    title: '提问进入',
    text: '受保护代理统一接住限流、缓存、审计与降级，控制器与生成器保持干净。',
    icon: MessageSquareText,
  },
  {
    number: '02',
    title: '检索依据',
    text: '迭代器逐节走过 Composite 章节树，按相关度筛选出可引用的原文片段。',
    icon: Search,
  },
  {
    number: '03',
    title: '选择生成',
    text: '工厂方法依据配置交付本地抽取器或在线模型网关，业务层只依赖同一接口。',
    icon: Cpu,
  },
  {
    number: '04',
    title: '流式回答',
    text: '回答以 SSE 逐段送达；每个结论都带着能回到原文的引用编号。',
    icon: Send,
  },
  {
    number: '05',
    title: '变更传播',
    text: '制度发布或修订后，事件总线通知索引、缓存、通知和审计各自履行职责。',
    icon: Radio,
  },
];

export function ArchitecturePage() {
  const [arch, setArch] = useState<Architecture | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.system
      .architecture()
      .then((data) => {
        if (!cancelled) setArch(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (error && !arch) {
    return (
      <div className="page">
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      </div>
    );
  }
  if (!arch) return <PageLoader label="正在读取系统架构…" />;

  const { runtime } = arch;
  const cacheRate = runtime.cache.hits + runtime.cache.misses > 0
    ? Math.round((runtime.cache.hits / (runtime.cache.hits + runtime.cache.misses)) * 100)
    : 0;

  return (
    <div className="page architecture-page">
      <section className="arch-hero">
        <div className="arch-hero-copy">
          <p className="page-kicker page-kicker-light">系统架构 · Architecture</p>
          <h1>
            不是魔法，
            <br />
            <span>是设计。</span>
          </h1>
          <p className="arch-lede">{arch.tagline}</p>
          <div className="arch-hero-meta">
            <span>
              <ShieldCheck size={16} /> 6 个设计模式
            </span>
            <span>
              <GitBranch size={16} /> {runtime.events.subscriberCount} 个事件订阅
            </span>
            <span>
              <Layers size={16} /> {runtime.searchIndex.sections} 个可检索章节
            </span>
          </div>
        </div>
        <div className="arch-stack-card">
          <div className="arch-stack-head">
            <Network size={18} aria-hidden="true" />
            <span>技术选型</span>
            <em>前后端分离</em>
          </div>
          <dl>
            {Object.entries(arch.stack).map(([key, value]) => (
              <div key={key}>
                <dt>{STACK_LABELS[key] ?? key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="arch-pipeline" aria-labelledby="pipeline-title">
        <div className="arch-section-head">
          <div>
            <p className="panel-kicker">一次提问的旅程</p>
            <h2 id="pipeline-title">从问题到有依据的回答</h2>
          </div>
          <p>每个环节只做一件事，也只在约定的接口上协作。</p>
        </div>
        <ol className="pipeline-list">
          {PIPELINE.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.number} className="pipeline-step">
                <div className="pipeline-icon">
                  <Icon size={21} aria-hidden="true" />
                </div>
                <div className="pipeline-copy">
                  <span className="pipeline-number">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
                {index < PIPELINE.length - 1 && (
                  <span className="pipeline-connector" aria-hidden="true">
                    <ArrowRight size={15} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="arch-runtime" aria-labelledby="runtime-title">
        <div className="arch-section-head">
          <div>
            <p className="panel-kicker">此刻的运行时</p>
            <h2 id="runtime-title">架构不是图纸，是可以读到的证据</h2>
          </div>
          <span className="runtime-stamp">
            <span className="status-dot" /> 实例运行中 · {runtime.nodeEnv}
          </span>
        </div>
        <div className="runtime-grid">
          <article className="runtime-card">
            <div className="runtime-card-head">
              <span>配置单例</span>
              <ShieldCheck size={19} aria-hidden="true" />
            </div>
            <strong className="runtime-mono" title={runtime.configInstanceId}>
              {runtime.configInstanceId.slice(0, 8)}
            </strong>
            <p>全进程共享同一份 AppConfig 实例，数据库、JWT、检索与生成器读取同一来源。</p>
            <span className="runtime-tag">Singleton</span>
          </article>
          <article className="runtime-card">
            <div className="runtime-card-head">
              <span>检索索引</span>
              <Database size={19} aria-hidden="true" />
            </div>
            <strong>
              {runtime.searchIndex.sections}
              <small> 个章节</small>
            </strong>
            <p>
              {runtime.searchIndex.documents} 份制度 · {runtime.searchIndex.terms} 个词元 · 最近索引{' '}
              {formatDate(runtime.searchIndex.lastIndexedAt, true)}
            </p>
            <span className="runtime-tag">Composite + Iterator</span>
          </article>
          <article className="runtime-card">
            <div className="runtime-card-head">
              <span>事件总线</span>
              <Radio size={19} aria-hidden="true" />
            </div>
            <strong>
              {runtime.events.subscriberCount}
              <small> 个订阅</small>
            </strong>
            <p>
              {runtime.events.eventTypes.length} 类知识事件分别广播给索引、缓存、通知与审计观察者。
            </p>
            <span className="runtime-tag">Observer</span>
          </article>
          <article className="runtime-card">
            <div className="runtime-card-head">
              <span>答案缓存</span>
              <Zap size={19} aria-hidden="true" />
            </div>
            <strong>
              {cacheRate}
              <small>% 命中率</small>
            </strong>
            <p>
              {runtime.cache.entries} 条在缓存中 · {runtime.cache.hits} 次命中 / {runtime.cache.misses} 次未命中 ·{' '}
              {runtime.cache.invalidations} 次失效
            </p>
            <span className="runtime-tag">Proxy</span>
          </article>
        </div>
        <div className="runtime-strip">
          <span>
            <Cpu size={15} /> 当前生成器 <strong>{runtime.model}</strong>
          </span>
          <span>
            <Gauge size={15} /> 限流阈值 <strong>{runtime.rateLimiter.limitPerMinute} 次 / 分钟</strong>
          </span>
          <span>
            <Sparkles size={15} /> 大模型{' '}
            <strong>{runtime.llmConfigured ? '已配置，在线生成' : '未配置，当前使用本地抽取'}</strong>
          </span>
        </div>
      </section>

      <section className="arch-patterns" aria-labelledby="patterns-title">
        <div className="arch-section-head">
          <div>
            <p className="panel-kicker">GoF 设计模式</p>
            <h2 id="patterns-title">六个模式，六处真实的工程理由</h2>
          </div>
          <p>不是为了“用到模式”，而是为了让变化的边界清晰、让职责可以被替换。</p>
        </div>

        <div className="pattern-cards">
          {arch.patterns.map((pattern, index) => (
            <article key={pattern.id} className="pattern-card" id={`pattern-${pattern.id}`}>
              <div className="pattern-card-aside">
                <span className="pattern-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="pattern-side-label">Design Pattern</span>
              </div>
              <div className="pattern-card-body">
                <div className="pattern-card-title">
                  <div>
                    <h3>{pattern.name}</h3>
                    <p>{pattern.tagline}</p>
                  </div>
                  <span className="pattern-id">#{pattern.id}</span>
                </div>
                <dl className="pattern-details">
                  <div>
                    <dt>要解决的问题</dt>
                    <dd>{pattern.problem}</dd>
                  </div>
                  <div>
                    <dt>如何协作</dt>
                    <dd>{pattern.solution}</dd>
                  </div>
                  <div>
                    <dt>落在哪里</dt>
                    <dd>{pattern.where}</dd>
                  </div>
                  <div>
                    <dt>可以怎样验证</dt>
                    <dd className="pattern-evidence">{pattern.evidence}</dd>
                  </div>
                </dl>
                <details className="pattern-files">
                  <summary>
                    <BookOpen size={15} /> 关键实现文件
                  </summary>
                  <ul>
                    {pattern.files.map((file) => (
                      <li key={file}>
                        <code>{file}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="arch-llm">
        <div className="arch-llm-copy">
          <p className="page-kicker page-kicker-light">下一步 · 接入大模型</p>
          <h2>
            换一个生成器，
            <br />
            其余流程不动。
          </h2>
          <p>
            {runtime.llmConfigured
              ? '在线模型已经接入。回答仍由同一套检索、引用与审计流程约束。'
              : '当前默认使用本地抽取式回答，无需密钥即可完整演示。填写一个 OpenAI-compatible 接口的密钥后，工厂方法会交付在线模型网关。'}
          </p>
          <div className="arch-llm-status">
            <span className={`status-dot ${runtime.llmConfigured ? '' : 'status-dot-muted'}`} />
            当前：{runtime.model}
          </div>
        </div>
        <div className="arch-code-card" aria-label="接入大模型的环境变量">
          <div className="code-card-head">
            <span>apps/api/.env</span>
            <span className="code-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
          <pre>
            <code>
              <span className="code-comment"># 接入 DeepSeek 或任意兼容接口</span>
              {'\n'}LLM_API_KEY=sk-...
              {'\n'}LLM_BASE_URL=https://api.deepseek.com
              {'\n'}LLM_MODEL=deepseek-chat
            </code>
          </pre>
          <p className="code-card-foot">
            <ShieldCheck size={14} /> 未配置时自动回退本地回答，功能离线可用。
          </p>
        </div>
      </section>
    </div>
  );
}
