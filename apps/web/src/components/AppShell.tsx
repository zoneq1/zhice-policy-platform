import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Cpu,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Network,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AssistantStatus } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { Brand } from './Brand';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Bell;
  end?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/dashboard', label: '工作台', icon: LayoutDashboard },
  { to: '/assistant', label: '智能问答', icon: MessageSquareText },
  { to: '/library', label: '制度库', icon: BookOpen },
];

const SYSTEM_NAV: NavItem[] = [{ to: '/architecture', label: '设计模式', icon: Network }];

function navTone({ isActive }: { isActive: boolean }): string {
  return `nav-link${isActive ? ' active' : ''}`;
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [status, setStatus] = useState<AssistantStatus | null>(null);

  useEffect(() => {
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const loadUnread = (): void => {
      api.community
        .notifications()
        .then((data) => {
          if (!cancelled) setUnread(data.unreadCount);
        })
        .catch(() => undefined);
    };
    loadUnread();
    api.assistant
      .status()
      .then((value) => {
        if (!cancelled) setStatus(value);
      })
      .catch(() => undefined);
    const onNotice = (): void => loadUnread();
    window.addEventListener('zhice:notifications', onNotice);
    return () => {
      cancelled = true;
      window.removeEventListener('zhice:notifications', onNotice);
    };
  }, [user, location.pathname]);

  const allNav = [
    ...PRIMARY_NAV,
    ...SYSTEM_NAV,
    ...(user?.role === 'admin'
      ? [
          { to: '/admin', label: '制度管理', icon: FileText } as NavItem,
          { to: '/audit', label: '审计日志', icon: ShieldCheck } as NavItem,
        ]
      : []),
  ];
  const currentLabel =
    [...allNav, { to: '/notifications', label: '通知', icon: Bell } as NavItem].find((item) =>
      location.pathname.startsWith(item.to),
    )?.label ?? '知策';

  const handleLogout = (): void => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="关闭导航"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`} aria-label="主导航">
        <div className="sidebar-head">
          <Brand inverted to="/dashboard" withTagline />
          <button
            type="button"
            className="sidebar-close"
            aria-label="关闭导航"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-body">
          <p className="nav-group-label">学习空间</p>
          <nav className="nav-group" aria-label="学习空间">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} className={navTone}>
                  <Icon size={19} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {user?.role === 'admin' && (
            <>
              <p className="nav-group-label">制度工作台</p>
              <nav className="nav-group" aria-label="制度工作台">
                {[
                  { to: '/admin', label: '制度管理', icon: FileText },
                  { to: '/audit', label: '审计日志', icon: ShieldCheck },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink key={item.to} to={item.to} className={navTone}>
                      <Icon size={19} aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </>
          )}

          <p className="nav-group-label">观察与连接</p>
          <nav className="nav-group" aria-label="观察与连接">
            {SYSTEM_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} className={navTone}>
                  <Icon size={19} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <NavLink to="/notifications" className={navTone}>
              <Bell size={19} aria-hidden="true" />
              <span>通知</span>
              {unread > 0 && (
                <span className="nav-count" aria-label={`${unread} 条未读通知`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </NavLink>
          </nav>
        </div>

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar avatar-sidebar" aria-hidden="true">
              {user?.name.slice(0, 1)}
            </span>
            <span className="sidebar-user-copy">
              <strong>{user?.name}</strong>
              <span>{user?.role === 'admin' ? '制度管理员' : '校园成员'}</span>
            </span>
            <button type="button" className="sidebar-logout" onClick={handleLogout} aria-label="退出登录" title="退出登录">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button topbar-menu"
              aria-label="打开导航"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={21} />
            </button>
            <span className="topbar-crumb">知策</span>
            <span className="topbar-slash">/</span>
            <span className="topbar-page">{currentLabel}</span>
          </div>
          <div className="topbar-right">
            {status && (
              <NavLink to="/architecture" className={`engine-pill ${status.configured ? 'engine-llm' : ''}`}>
                <Cpu size={14} aria-hidden="true" />
                {status.configured ? `大模型 · ${status.model}` : '本地知识引擎'}
              </NavLink>
            )}
            <NavLink to="/notifications" className="icon-button topbar-bell" aria-label={`通知${unread ? `，${unread} 条未读` : ''}`}>
              <Bell size={19} />
              {unread > 0 && <span className="bell-dot" aria-hidden="true" />}
            </NavLink>
          </div>
        </header>
        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
