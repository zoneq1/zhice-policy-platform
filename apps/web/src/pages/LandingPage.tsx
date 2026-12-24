import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileSearch,
  Layers,
  MessageSquareText,
  Network,
  Quote,
  ShieldCheck,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { useAuth } from '../context/AuthContext';

const PATTERNS = ['组合模式', '迭代器模式', '工厂方法', '代理模式', '观察者模式', '单例模式'];

const CAPABILITIES = [
  {
    number: '01',
    title: '先查制度，再回答',
    description: '每条结论都落在已发布的条款上。点击引用，直接回到原文，而不是让你“再问问 AI”。',
    icon: FileSearch,
  },
  {
    number: '02',
    title: '制度更新，答案跟着变',
    description: '发布、修订与下架都会触发检索索引和答案缓存刷新。旧答案不会在更新后继续流通。',
    icon: Layers,
  },
  {
    number: '03',
    title: '不知道，就不编',
    description: '没有足够依据时明确说明，不把猜测包装成制度。这是知策面对不确定性时的第一条规则。',
    icon: ShieldCheck,
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const askPath = user ? '/assistant' : '/login';
  const enterPath = user ? '/dashboard' : '/login';

  return (
    <div className="landing">
      <header className="landing-nav">
        <Brand withTagline />
        <nav className="landing-links" aria-label="首页导航">
          <a href="#why">为什么是知策</a>
          <a href="#capabilities">能做什么</a>
          <Link to={user ? '/architecture' : '/login'}>设计模式</Link>
        </nav>
        <div className="landing-nav-actions">
          {user ? (
            <Link to="/dashboard" className="button button-dark button-sm">
              进入工作台 <ArrowRight size={16} />
            </Link>
          ) : (
            <>
              <Link to="/login" className="text-link landing-login">
                登录
              </Link>
              <Link to="/register" className="button button-dark button-sm">
                开始使用
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">
              <span className="hero-kicker-line" aria-hidden="true" />
              校园制度 · 有据可查
            </p>
            <h1>
              每一个答案，
              <br />
              都有<span className="hero-mark">出处</span>。
            </h1>
            <p className="hero-lede">
              转专业、评奖评优、请假与休学——校园里的每个决定，都值得被认真对待。
              知策先读懂制度，再把依据摊开给你看。
            </p>
            <div className="hero-actions">
              <Link to={askPath} className="button button-primary button-lg">
                <MessageSquareText size={19} />
                问一个校园问题
                <ArrowUpRight size={18} />
              </Link>
              <Link to={enterPath} className="button button-outline button-lg">
                查看制度库
              </Link>
            </div>
            <div className="hero-trust">
              <span>
                <CheckCircle2 size={16} /> 引用可回到原文
              </span>
              <span>
                <CheckCircle2 size={16} /> 没有依据不编造
              </span>
              <span>
                <CheckCircle2 size={16} /> 答案随制度更新
              </span>
            </div>
          </div>

          <div className="hero-visual" aria-label="知策问答示例">
            <div className="hero-stamp" aria-hidden="true">
              <span>据</span>
              <span>实</span>
              <span>答</span>
              <span>疑</span>
            </div>
            <div className="hero-sheet hero-sheet-back" aria-hidden="true" />
            <article className="hero-sheet">
              <div className="sheet-head">
                <span className="sheet-index">问 · 001</span>
                <span className="sheet-status">
                  <span className="status-dot" /> 已核对原文
                </span>
              </div>
              <h2>转专业需要满足哪些条件？</h2>
              <p className="sheet-answer">
                申请转专业通常需要同时满足<strong>学业表现、转入专业考核</strong>
                两方面的要求。不同学院对绩点与名额的门槛并不相同。
                <span className="inline-cite">[1]</span>
                <span className="inline-cite">[2]</span>
              </p>
              <div className="sheet-sources">
                <p className="sheet-label">回答依据</p>
                <div className="sheet-source">
                  <span className="source-no">01</span>
                  <span>
                    <strong>本科生转专业管理办法</strong>
                    <em>第三章 · 申请条件</em>
                  </span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </div>
                <div className="sheet-source">
                  <span className="source-no">02</span>
                  <span>
                    <strong>2026 年转专业工作通知</strong>
                    <em>一、报名资格</em>
                  </span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </div>
              </div>
            </article>
            <div className="hero-note">
              <Quote size={15} aria-hidden="true" />
              <span>先给依据，再给答案。</span>
            </div>
          </div>
        </section>

        <section id="why" className="landing-section why-section">
          <div className="section-intro">
            <p className="section-kicker">为什么是知策</p>
            <h2>
              让制度被读懂，
              <br />
              而不是被“猜”出来。
            </h2>
          </div>
          <div className="why-copy">
            <p className="why-lead">
              通用的聊天模型很会说话，却不一定知道你们学校去年修订过哪一条。
              知策把“回答”拆成三步：<strong>检索、引用、核对</strong>。
            </p>
            <p>
              每条回答附带原文片段与来源路径；点击引用，就能在制度原文中找到对应章节。
              当库里没有足够的依据，它会停下来告诉你，而不是继续编下去。
            </p>
            <Link to={user ? '/architecture' : '/login'} className="text-link">
              看看我们怎样做到 <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section id="capabilities" className="landing-section capabilities-section">
          <div className="section-heading-row">
            <div>
              <p className="section-kicker">一个回答之后</p>
              <h2>完整的学习闭环</h2>
            </div>
            <p>
              不只是问一次。保存对话、标记有用、追踪反馈，把每一次提问变成下一次信任的基础。
            </p>
          </div>
          <div className="capability-grid">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.number} className="capability-card">
                  <div className="capability-top">
                    <span className="capability-number">{item.number}</span>
                    <Icon size={24} strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="landing-section pattern-band">
          <div className="pattern-band-copy">
            <p className="section-kicker section-kicker-light">可解释的工程</p>
            <h2>
              六个设计模式，
              <br />
              撑起一套清晰架构。
            </h2>
            <Link to={user ? '/architecture' : '/login'} className="button button-light button-sm">
              <Network size={17} />
              查看架构与实现
            </Link>
          </div>
          <ul className="pattern-list">
            {PATTERNS.map((name, index) => (
              <li key={name}>
                <span>0{index + 1}</span>
                {name}
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-cta">
          <div>
            <p className="section-kicker">现在开始</p>
            <h2>把不确定的问题，<br />问得明明白白。</h2>
          </div>
          <Link to={askPath} className="button button-dark button-lg">
            进入知策
            <ArrowRight size={19} />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <Brand />
        <p>知策 · 软件设计与体系结构课程实践</p>
        <p className="landing-footer-note">
          <BookOpen size={14} aria-hidden="true" />
          示例制度仅用于教学演示，请以学校官方发布为准。
        </p>
      </footer>
    </div>
  );
}
