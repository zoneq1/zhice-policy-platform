import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function PageLoader({ label = '正在整理内容…' }: { label?: string }) {
  return (
    <div className="page-loader" role="status">
      <Loader2 size={24} className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function InlineLoader({ label = '加载中…' }: { label?: string }) {
  return (
    <span className="inline-loader" role="status">
      <Loader2 size={15} className="spin" aria-hidden="true" />
      {label}
    </span>
  );
}

export function ErrorState({
  message,
  onRetry,
  compact = false,
}: {
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  return (
    <div className={`error-state ${compact ? 'error-state-compact' : ''}`} role="alert">
      <AlertCircle size={compact ? 18 : 24} aria-hidden="true" />
      <div>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="text-button" onClick={onRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            重新加载
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        {icon}
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
