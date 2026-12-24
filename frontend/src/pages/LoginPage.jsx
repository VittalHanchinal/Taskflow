import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CheckCircle2, ShieldCheck, Layers } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert } from '../components/UI';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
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
      <section className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="brand-mark" style={{ width: 42, height: 42, fontSize: 17 }}>TF</div>
          <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>TaskFlow</span>
        </div>

        <div>
          <h1>Ship complex projects with clarity and accountability.</h1>
          <p>
            Enterprise-grade microservices project management with role-based approvals,
            real-time progress tracking, workload visibility, and automated deadline monitoring.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 36 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <ShieldCheck size={20} color="#818cf8" />
              <span>Backend-enforced RBAC across Admin, Project Manager & Employee roles</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Layers size={20} color="#818cf8" />
              <span>Strict workflow review gates with required rejection reasoning</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <CheckCircle2 size={20} color="#818cf8" />
              <span>Isolated MySQL microservices communicating via OpenFeign</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          TaskFlow Platform · Secure JWT + HttpOnly Refresh Architecture
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <div style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {mode === 'login' ? 'Sign in to TaskFlow' : 'Create your account'}
            </h2>
            <p style={{ color: 'var(--color-text-muted)', marginTop: 4 }}>
              {mode === 'login'
                ? 'Enter your workspace credentials to continue.'
                : 'Self-registered accounts start with the Employee role.'}
            </p>
          </div>

          <div className="tabs" style={{ marginBottom: 20 }}>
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
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                placeholder="you@company.com"
                value={form.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                placeholder={mode === 'register' ? 'Min 8 chars, mixed case, digit & symbol' : 'Enter password'}
                value={form.password}
                onChange={handleChange}
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            {mode === 'register' && (
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="jobTitle">Job Title (optional)</label>
                  <input
                    id="jobTitle"
                    name="jobTitle"
                    className="input"
                    placeholder="Backend Engineer"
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

            <button className="btn btn-primary btn-block" type="submit" disabled={submitting} style={{ marginTop: 6 }}>
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="form-hint" style={{ marginTop: 18, textAlign: 'center' }}>
            Access tokens live strictly in memory. Refresh tokens use HttpOnly cookies.
          </p>
        </div>
      </section>
    </div>
  );
}
