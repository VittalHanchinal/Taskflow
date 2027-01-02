import { Briefcase, CalendarClock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { RoleBadge } from '../components/Badges';
import { formatDate, formatDateTime, getInitials } from '../utils/format';

function ProfileField({ icon: Icon, label, value }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        padding: '14px 16px',
        borderRadius: 12,
        background: '#faf9f7',
        border: '1px solid rgba(15, 23, 42, 0.06)',
      }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          display: 'grid',
          placeItems: 'center',
          background: 'rgba(255, 247, 237, 0.95)',
          border: '1px solid rgba(251, 146, 60, 0.25)',
          color: '#c2410c',
          flexShrink: 0,
        }}
      >
        <Icon size={16} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--color-text-muted)',
            marginBottom: 3,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: '#0f172a',
            overflowWrap: 'anywhere',
          }}
        >
          {value || '—'}
        </div>
      </div>
    </div>
  );
}

export function MyProfilePage() {
  const { user, access } = useAuth();

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">View your account details and role information.</p>
        </div>
      </div>

      <div className="card">
        <div
          className="card-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '22px 24px',
            flexWrap: 'wrap',
          }}
        >
          <div
            className="avatar"
            style={{
              width: 56,
              height: 56,
              fontSize: 20,
              fontWeight: 800,
            }}
          >
            {getInitials(user?.fullName)}
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 19, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {user?.fullName || '—'}
              </h2>
              <RoleBadge role={user?.role === 'ADMIN' ? 'ADMIN' : (access?.role || user?.role)} jobTitle={user?.jobTitle} />
              <span className={`badge ${user?.active ? 'badge-success' : 'badge-danger'}`}>
                {user?.active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 4 }}>
              {user?.jobTitle || 'Employee'} · {user?.email || '—'}
            </div>
          </div>
        </div>

        <div className="card-body" style={{ padding: 24 }}>
          <div className="grid-2" style={{ gap: 14 }}>
            <ProfileField icon={User} label="Full Name" value={user?.fullName} />
            <ProfileField icon={Mail} label="Email Address" value={user?.email} />
            <ProfileField icon={Briefcase} label="Designation" value={user?.jobTitle} />
            <ProfileField icon={Phone} label="Phone Number" value={user?.phone} />
            <ProfileField icon={CalendarClock} label="Last Login" value={formatDateTime(user?.lastLoginAt)} />
            <ProfileField icon={ShieldCheck} label="Member Since" value={formatDate(user?.createdAt)} />
          </div>
        </div>
      </div>
    </div>
  );
}
