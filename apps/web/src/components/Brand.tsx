import { Link } from 'react-router-dom';

interface BrandProps {
  inverted?: boolean;
  to?: string;
  withTagline?: boolean;
  className?: string;
}

export function Brand({ inverted = false, to = '/', withTagline = false, className = '' }: BrandProps) {
  return (
    <Link to={to} className={`brand ${inverted ? 'brand-inverted' : ''} ${className}`.trim()} aria-label="知策首页">
      <span className="brand-mark" aria-hidden="true">
        策
      </span>
      <span className="brand-copy">
        <span className="brand-name">知策</span>
        {withTagline && <span className="brand-tagline">校园制度问答</span>}
      </span>
    </Link>
  );
}
