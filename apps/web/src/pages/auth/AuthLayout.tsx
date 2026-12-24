import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Quote } from 'lucide-react';
import { Brand } from '../../components/Brand';

interface AuthLayoutProps {
  children: ReactNode;
  aside?: ReactNode;
}

export function AuthLayout({ children, aside }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <div className="auth-aside">
        <div className="auth-aside-top">
          <Brand inverted to="/" withTagline />
          <Link to="/" className="auth-back">
            <ArrowLeft size={15} /> 返回首页
          </Link>
        </div>
        <div className="auth-quote">
          <Quote size={30} strokeWidth={1.3} aria-hidden="true" />
          <blockquote>
            好的制度不该只躺在文件里。
            <br />
            它应该在她提问的那一刻，
            <br />
            被清楚地读懂。
          </blockquote>
          <p>知策 · 让每一条结论有迹可循</p>
        </div>
        <div className="auth-aside-orbit" aria-hidden="true">
          <span className="orbit-ring orbit-ring-1" />
          <span className="orbit-ring orbit-ring-2" />
          <span className="orbit-seal">策</span>
        </div>
        <p className="auth-aside-foot">校园制度有据问答 · 课程实践项目</p>
      </div>
      <div className="auth-main">
        <div className="auth-form-wrap">{children ?? aside}</div>
      </div>
    </div>
  );
}
