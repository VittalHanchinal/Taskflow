import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { authApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert, SuccessAlert } from '../components/UI';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const token = useMemo(() => new URLSearchParams(window.location.search).get('token') || '', []);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!token) {
      setError('Reset link is missing a valid token. Please request a new reset link.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.resetPassword({ token, newPassword: password });
      setSuccess(res?.message || 'Password reset successfully. Redirecting to Sign in...');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => navigate({ to: '/login' }), 1800);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not reset password. Your link may have expired.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand-top">
        <img src="/taskflow-logo.svg" alt="TaskFlow logo" className="auth-brand-logo" />
        <span className="auth-brand-name">TaskFlow</span>
      </div>

      <div className="auth-shell">
        <div className="auth-hero">
          <h1 className="auth-slogan">
            Choose New
            <br />
            Password
          </h1>
          <p className="auth-slogan-sub">
            Pick a strong password with uppercase, lowercase, a number, and a
            special character. All previous sessions will be signed out for security.
          </p>
        </div>

        <div className="auth-form-panel">
          <h2 className="auth-form-title">Set new password</h2>

          {!token && (
            <ErrorAlert message="This reset link is missing a token. Request a new one from Forgot Password." />
          )}
          <ErrorAlert message={error} />
          <SuccessAlert message={success} />

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="reset-password">New Password</label>
              <div className="auth-input-wrap">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ paddingLeft: 40, paddingRight: 40 }}
                  placeholder="Min 8 chars, mixed case & symbol"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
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

            <div className="form-group">
              <label className="form-label" htmlFor="reset-confirm">Confirm New Password</label>
              <div className="auth-input-wrap">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="reset-confirm"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ paddingLeft: 40 }}
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <div className="auth-action-row">
              <button className="auth-submit-btn" type="submit" disabled={submitting || !token}>
                <span>{submitting ? 'Updating...' : 'Update password'}</span>
                {!submitting && <ArrowRight size={15} />}
              </button>
            </div>
          </form>

          <div className="auth-switch-row">
            <Link
              to="/login"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#fff7ed',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <ArrowLeft size={14} /> Back to Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
