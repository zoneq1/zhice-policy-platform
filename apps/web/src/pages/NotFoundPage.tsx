import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '../components/Brand';

export function NotFoundPage() {
  return (
    <div className="notfound-page">
      <Brand withTagline />
      <p className="notfound-code">404</p>
      <h1>这一页，没有找到依据。</h1>
      <p>可能是链接写错了，或者这份内容已经被移走。</p>
      <Link to="/" className="button button-primary">
        <ArrowLeft size={17} /> 回到知策首页
      </Link>
    </div>
  );
}
