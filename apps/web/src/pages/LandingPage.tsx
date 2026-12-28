import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Brand } from '../components/Brand';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="home">
      <header className="home-header">
        <Brand withTagline />
      </header>

      <main className="home-main">
        <section className="home-hero" aria-labelledby="home-title">
          <p className="home-eyebrow">
            <span aria-hidden="true" />
            校园制度 · 有据问答
          </p>
          <h1 id="home-title">
            问制度，
            <br />
            先看<span>依据</span>。
          </h1>
          <p className="home-lede">
            转专业、评奖评优、请假与住宿。知策从校内制度里找出答案，并把每一条依据摊开给你看。
          </p>
          <Link to={user ? '/dashboard' : '/login'} className="home-cta">
            {user ? '进入工作台' : '登录使用'}
            <ArrowRight size={20} aria-hidden="true" />
          </Link>
          <p className="home-hint">
            {user ? `欢迎回来，${user.name}` : '学生与管理员共用一个登录入口'}
          </p>
        </section>

        <aside className="home-sample" aria-label="问答示例">
          <p className="home-sample-label">一次提问</p>
          <p className="home-sample-question">“转专业需要满足哪些条件？”</p>
          <p className="home-sample-answer">
            知策会从已发布的制度中整理回答，并在每句结论旁标出原文出处。
          </p>
          <p className="home-sample-proof">
            <span>适用制度</span>
            <strong>《本科生转专业实施办法》</strong>
          </p>
        </aside>
      </main>

      <footer className="home-footer">
        <p>知策 · 软件设计与体系结构课程实践</p>
        <p>示例数据仅用于教学演示，请以学校正式发布为准。</p>
      </footer>
    </div>
  );
}
