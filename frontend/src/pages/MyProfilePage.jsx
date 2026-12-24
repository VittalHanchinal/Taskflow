import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { authApi } from '../api/services';
import { useAuth } from '../auth/AuthContext';
import { extractErrorMessage } from '../api/axiosInstance';
import { RoleBadge } from '../components/Badges';
import { ErrorAlert, SuccessAlert } from '../components/UI';
import { formatDateTime } from '../utils/format';

export function MyProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [profileForm, setProfileForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    jobTitle: user?.jobTitle || '',
    phone: user?.phone || '',
  });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const profileMutation = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: async () => {
      await refreshUser();
      setProfileErr('');
      setProfileMsg('Profile updated successfully.');
    },
    onError: (err) => setProfileErr(extractErrorMessage(err)),
  });

  const passwordMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: async () => {
      setPwErr('');
      setPwMsg('Password changed. Signing you out so you can re-authenticate...');
      setTimeout(async () => {
        await logout();
        navigate({ to: '/login' });
      }, 1500);
    },
    onError: (err) => setPwErr(extractErrorMessage(err)),
  });

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">Manage your account information and password.</p>
        </div>
        <RoleBadge role={user?.role} />
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="card-title">Profile Details</h2>
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Last login: {formatDateTime(user?.lastLoginAt)}
          </span>
        </div>
        <div className="card-body">
          <ErrorAlert message={profileErr} />
          <SuccessAlert message={profileMsg} />
          <form onSubmit={(e) => { e.preventDefault(); setProfileMsg(''); profileMutation.mutate(profileForm); }}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">First Name</label>
                <input className="input" required value={profileForm.firstName} onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Last Name</label>
                <input className="input" required value={profileForm.lastName} onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input className="input" value={user?.email || ''} disabled />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Job Title</label>
                <input className="input" value={profileForm.jobTitle} onChange={(e) => setProfileForm({ ...profileForm, jobTitle: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="input" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={profileMutation.isPending}>
              {profileMutation.isPending ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="card-title">Change Password</h2></div>
        <div className="card-body">
          <ErrorAlert message={pwErr} />
          <SuccessAlert message={pwMsg} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPwErr('');
              if (passwordForm.newPassword !== passwordForm.confirmPassword) {
                setPwErr('New passwords do not match.');
                return;
              }
              passwordMutation.mutate({
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword,
              });
            }}
          >
            <div className="form-group">
              <label className="form-label">Current Password</label>
              <input
                className="input"
                type="password"
                required
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
              />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">New Password</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={8}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                />
                <span className="form-hint">Upper, lower, digit, and special character.</span>
              </div>
              <div className="form-group">
                <label className="form-label">Confirm New Password</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={8}
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={passwordMutation.isPending}>
              {passwordMutation.isPending ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
