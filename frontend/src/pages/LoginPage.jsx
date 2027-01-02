import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    email: '',
    password: '',
  });

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(form.email.trim(), form.password);
      navigate({ to: user.homeRoute || getHomePathForRole(user.role, user.jobTitle) });
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand-top">
        <img
          src="/taskflow-logo.svg"
          alt="TaskFlow logo"
          className="auth-brand-logo"
        />
        <span className="auth-brand-name">TaskFlow</span>
      </div>

      <div className="auth-shell">
        <div className="auth-hero">
          <h1 className="auth-slogan">
            Welcome
            <br />
            Back
          </h1>
          <p className="auth-slogan-sub">
            Organize projects, pick up tasks seamlessly, and ship every milestone
            with clear reviewer approvals in one calm workspace.
          </p>
        </div>

        <div className="auth-form-panel">
          <h2 className="auth-form-title">Sign in</h2>

          <ErrorAlert message={error} />

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="email">Email Address</label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  className="input"
                  style={{ paddingLeft: 40 }}
                  placeholder="name@company.com"
                  value={form.email}
                  onChange={handleChange}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <label className="form-label" htmlFor="password" style={{ marginBottom: 0 }}>Password</label>
                <Link
                  to="/forgot-password"
                  style={{ fontSize: 12.5, fontWeight: 600, color: '#fed7aa', textDecoration: 'none' }}
                >
                  Forgot password?
                </Link>
              </div>
              <div className="auth-input-wrap">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ paddingLeft: 40, paddingRight: 40 }}
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  required
                  minLength={1}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="auth-eye-btn"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="auth-action-row">
              <button className="auth-submit-btn" type="submit" disabled={submitting}>
                <span>{submitting ? 'Please wait...' : 'Sign in now'}</span>
                {!submitting && <ArrowRight size={15} />}
              </button>
            </div>
          </form>

          <div className="auth-switch-row">
            Need an account? Contact your administrator.
          </div>
        </div>
      </div>
    </div>
  );
}