import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const DEMO_ACCOUNTS = [
  { label: '学生体验', email: 'student@zhice.local', password: 'Student@2026' },
  { label: '管理员', email: 'admin@zhice.local', password: 'Zhice@2026' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { push } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('请输入邮箱和密码。');
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      push(`欢迎回来，${user.name}`);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-heading">
        <p className="section-kicker">欢迎回来</p>
        <h1>登录知策</h1>
        <p>继续你的问题，或看看制度最近有哪些更新。</p>
      </div>
      <form className="form-stack" onSubmit={submit} noValidate>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <label className="field">
          <span>邮箱</span>
          <span className="input-icon">
            <Mail size={17} aria-hidden="true" />
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="name@example.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoFocus
            />
          </span>
        </label>
        <label className="field">
          <span>密码</span>
          <span className="input-icon">
            <Lock size={17} aria-hidden="true" />
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="输入登录密码"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className="input-action"
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        <button type="submit" className="button button-primary button-block" disabled={submitting}>
          {submitting && <Loader2 size={17} className="spin" aria-hidden="true" />}
          {submitting ? '正在登录…' : '登录'}
        </button>
      </form>

      <div className="demo-box">
        <p>课程演示账号</p>
        <div className="demo-buttons">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              className="demo-account"
              onClick={() => {
                setEmail(account.email);
                setPassword(account.password);
                setError('');
              }}
            >
              <strong>{account.label}</strong>
              <span>{account.email}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="auth-switch">
        还没有账号？<Link to="/register">创建账号</Link>
      </p>
    </AuthLayout>
  );
}
