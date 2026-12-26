import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, FileText, MessageSquareText, ThumbsUp } from 'lucide-react';
import { api } from '../lib/api';
import type { Notification } from '../lib/types';
import { formatRelative } from '../lib/format';
import { EmptyState, ErrorState, PageLoader } from '../components/Feedback';
import { useToast } from '../context/ToastContext';

function notificationMeta(notification: Notification): {
  icon: typeof Bell;
  label: string;
  tone: string;
} {
  if (notification.type.includes('feedback')) {
    return { icon: ThumbsUp, label: '反馈', tone: 'orange' };
  }
  if (notification.type.includes('knowledge') || notification.type.includes('document')) {
    return { icon: FileText, label: '制度更新', tone: 'green' };
  }
  if (notification.type.includes('answer') || notification.type.includes('question')) {
    return { icon: MessageSquareText, label: '问答', tone: 'blue' };
  }
  return { icon: Bell, label: '知策', tone: 'green' };
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.community
      .notifications()
      .then((data) => {
        if (!cancelled) setItems(data.items);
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
  }, [reloadKey]);

  const notifyBadge = (): void => {
    window.dispatchEvent(new Event('zhice:notifications'));
  };
  const unreadCount = items.filter((item) => !item.read).length;
  const visible = unreadOnly ? items.filter((item) => !item.read) : items;

  const openItem = async (item: Notification): Promise<void> => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (!item.read) {
        await api.community.readNotification(item.id);
        setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)));
        notifyBadge();
      }
      if (item.link) navigate(item.link);
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setBusyId('');
    }
  };

  const markAll = async (): Promise<void> => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await api.community.readAllNotifications();
      setItems((current) => current.map((item) => ({ ...item, read: true })));
      notifyBadge();
      push('全部通知已标为已读');
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  if (loading && items.length === 0 && !error) return <PageLoader label="正在查看通知…" />;

  return (
    <div className="page notifications-page">
      <header className="page-head">
        <div>
          <p className="page-kicker">与你有关的新变化</p>
          <h1>通知</h1>
          <p className="page-sub">制度发布、修订和你留下的反馈，都在这里汇总。</p>
        </div>
        <div className="head-actions">
          <div className="notify-tabs">
            <button
              type="button"
              className={!unreadOnly ? 'active' : ''}
              onClick={() => setUnreadOnly(false)}
            >
              全部 <span>{items.length}</span>
            </button>
            <button
              type="button"
              className={unreadOnly ? 'active' : ''}
              onClick={() => setUnreadOnly(true)}
            >
              未读 <span>{unreadCount}</span>
            </button>
          </div>
          <button
            type="button"
            className="button button-outline button-sm"
            disabled={markingAll || unreadCount === 0}
            onClick={() => void markAll()}
          >
            <CheckCheck size={16} /> {markingAll ? '处理中…' : '全部已读'}
          </button>
        </div>
      </header>

      {error ? (
        <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={unreadOnly ? <Check size={27} /> : <Bell size={27} />}
          title={unreadOnly ? '没有未读通知' : '暂时没有通知'}
          description={unreadOnly ? '所有消息都看过了，去制度库逛逛吧。' : '制度有更新或你的反馈被回应时，会在这里提醒你。'}
        />
      ) : (
        <div className="notification-list">
          {visible.map((item) => {
            const meta = notificationMeta(item);
            const Icon = meta.icon;
            return (
              <button
                type="button"
                key={item.id}
                className={`notification-item ${item.read ? 'is-read' : 'is-unread'}`}
                onClick={() => void openItem(item)}
                disabled={busyId === item.id}
              >
                <span className={`notification-icon notification-icon-${meta.tone}`}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="notification-copy">
                  <span className="notification-topline">
                    <em>{meta.label}</em>
                    <time dateTime={item.createdAt}>{formatRelative(item.createdAt)}</time>
                  </span>
                  <strong>{item.title}</strong>
                  <span className="notification-body">{item.body}</span>
                </span>
                <span className="notification-state" aria-hidden="true">
                  {item.read ? <Check size={17} /> : <i />}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <p className="notifications-foot">
        通知由制度变更事件或反馈流程自动生成；点击一条通知即可前往相关内容。
      </p>
    </div>
  );
}
