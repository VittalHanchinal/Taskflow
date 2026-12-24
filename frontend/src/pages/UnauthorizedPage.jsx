import { Link } from '@tanstack/react-router';
import { ShieldOff } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../auth/AuthContext';

export function UnauthorizedPage() {
  const { user } = useAuth();
  return (
    <div className="card" style={{ maxWidth: 500, margin: '48px auto', textAlign: 'center', padding: 36 }}>
      <div className="empty-state-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
        <ShieldOff size={24} />
      </div>
      <h2 style={{ fontSize: 20, marginBottom: 8 }}>Access Denied</h2>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: 20 }}>
        Your role does not have permission to view this page.
      </p>
      <Link to={getHomePathForRole(user?.role)} className="btn btn-primary">
        Return to Dashboard
      </Link>
    </div>
  );
}
