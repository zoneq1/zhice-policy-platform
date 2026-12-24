import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('请填写至少 2 个字符的姓名或昵称。');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('请输入有效的邮箱地址。');
      return;
    }
    if (password.length < 8) {
      setError('密码至少需要 8 个字符。');
      return;
    }
    if (password !== confirm) {
      setError('两次输入的密码不一致。');
      return;
    }
    setSubmitting(true);
    try {
      const user = await register(name.trim(), email.trim(), password);
      push(`账号已创建，欢迎你，${user.name}`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-heading">
        <p className="section-kicker">加入知策</p>
        <h1>创建你的账号</h1>
        <p>一个账号，保存你的每一次提问、引用和反馈。</p>
      </div>
      <form className="form-stack" onSubmit={submit} noValidate>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <label className="field">
          <span>姓名或昵称</span>
          <span className="input-icon">
            <User size={17} aria-hidden="true" />
            <input
              name="name"
              autoComplete="name"
              placeholder="例如：林同学"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </span>
        </label>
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
            />
          </span>
        </label>
        <label className="field">
          <span>密码</span>
          <span className="input-icon">
            <Lock size={17} aria-hidden="true" />
            <input
              type={showPassword ? 'text' : 'password'}
              name="new-password"
              autoComplete="new-password"
              placeholder="至少 8 个字符"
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
        <label className="field">
          <span>确认密码</span>
          <span className="input-icon">
            <Lock size={17} aria-hidden="true" />
            <input
              type={showPassword ? 'text' : 'password'}
              name="confirm-password"
              autoComplete="new-password"
              placeholder="再输入一次密码"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </span>
        </label>
        <p className="field-hint">密码至少 8 个字符。建议包含大小写字母与数字。</p>
        <button type="submit" className="button button-primary button-block" disabled={submitting}>
          {submitting && <Loader2 size={17} className="spin" aria-hidden="true" />}
          {submitting ? '正在创建…' : '创建账号'}
        </button>
      </form>
      <p className="auth-switch">
        已经有账号？<Link to="/login">直接登录</Link>
      </p>
    </AuthLayout>
  );
}
