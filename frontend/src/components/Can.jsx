import { useAuth } from '../auth/AuthContext';

export function Can({ permission, feature, fallback = null, children }) {
    const { hasPermission, hasFeature } = useAuth();

    if (feature && !hasFeature(feature)) return fallback;
    if (permission && !hasPermission(permission)) return fallback;
    return children;
}