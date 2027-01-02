import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { authApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosInstance';
import { ErrorAlert, SuccessAlert } from '../components/UI';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setSuccess(
        res?.message ||
        'If an active account exists with that email, a password reset link has been sent.'
      );
      setEmail('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not process your request. Please try again.'));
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
            Forgot
            <br />
            Password?
          </h1>
          <p className="auth-slogan-sub">
            Enter your work email and we will send you a secure one-time link
            to choose a new password. The link stays valid for 30 minutes.
          </p>
        </div>

        <div className="auth-form-panel">
          <h2 className="auth-form-title">Reset your password</h2>

          <ErrorAlert message={error} />
          <SuccessAlert message={success} />

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="forgot-email">Work Email</label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="forgot-email"
                  type="email"
                  className="input"
                  style={{ paddingLeft: 40 }}
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="auth-action-row">
              <button className="auth-submit-btn" type="submit" disabled={submitting}>
                <span>{submitting ? 'Sending link...' : 'Send reset link'}</span>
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
