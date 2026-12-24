import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Lock, Mail, Rocket } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    jobTitle: '',
    phone: '',
  });

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      let user;
      if (mode === 'login') {
        user = await login(form.email.trim(), form.password);
      } else {
        user = await register({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          password: form.password,
          jobTitle: form.jobTitle.trim() || null,
          phone: form.phone.trim() || null,
        });
      }
      navigate({ to: getHomePathForRole(user.role) });
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-header-block">
        <img
          src="/taskflow-logo.svg"
          alt="TaskFlow logo"
          width="64"
          height="64"
          style={{ borderRadius: 18, display: 'block', margin: '0 auto 18px', boxShadow: '0 12px 28px rgba(234, 88, 12, 0.28)' }}
        />
        <h1 className="auth-headline">Welcome back to your workspace</h1>
      </div>

      <div className="auth-card">
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ display: 'inline-flex', color: 'var(--color-primary)', marginBottom: 8 }}>
            <Rocket size={28} />
          </div>
          <h2 style={{ fontSize: 21, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {mode === 'login' ? 'TaskFlow Portal' : 'Create Account'}
          </h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13.5, marginTop: 4 }}>
            {mode === 'login'
              ? 'Sign in to manage your projects and tasks.'
              : 'Self-registered accounts start with the Employee role.'}
          </p>
        </div>

        <div className="tabs" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={`tab-link ${mode === 'login' ? 'active' : ''}`}
            style={{ background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none', cursor: 'pointer', flex: 1 }}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`tab-link ${mode === 'register' ? 'active' : ''}`}
            style={{ background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none', cursor: 'pointer', flex: 1 }}
            onClick={() => { setMode('register'); setError(''); }}
          >
            Register
          </button>
        </div>

        <ErrorAlert message={error} />

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="firstName">First Name</label>
                <input
                  id="firstName"
                  name="firstName"
                  className="input"
                  value={form.firstName}
                  onChange={handleChange}
                  required
                  maxLength={80}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="lastName">Last Name</label>
                <input
                  id="lastName"
                  name="lastName"
                  className="input"
                  value={form.lastName}
                  onChange={handleChange}
                  required
                  maxLength={80}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="email">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: 12, top: 13, color: '#94a3b8' }} />
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                style={{ paddingLeft: 38 }}
                placeholder="your@email.com"
                value={form.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: 12, top: 13, color: '#94a3b8' }} />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                style={{ paddingLeft: 38, paddingRight: 40 }}
                placeholder={mode === 'register' ? 'Min 8 chars, mixed case & symbol' : '••••••••'}
                value={form.password}
                onChange={handleChange}
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label="Toggle password visibility"
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 9,
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="jobTitle">Job Title (optional)</label>
                <input
                  id="jobTitle"
                  name="jobTitle"
                  className="input"
                  placeholder="Engineer"
                  value={form.jobTitle}
                  onChange={handleChange}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="phone">Phone (optional)</label>
                <input
                  id="phone"
                  name="phone"
                  className="input"
                  value={form.phone}
                  onChange={handleChange}
                />
              </div>
            </div>
          )}

          <button className="btn btn-primary btn-block" type="submit" disabled={submitting} style={{ marginTop: 8, padding: '11px 16px' }}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
