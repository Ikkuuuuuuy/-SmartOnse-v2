/**
 * SmartOnse 1:1 Role-Based Access Control (RBAC) Module Permissions
 */

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  BARANGAY_CAPTAIN: 'barangay_captain',
  BARANGAY_COUNCILOR: 'barangay_councilor',
  SK_CHAIRPERSON: 'sk_chairperson',
  SK_COUNCILOR: 'sk_councilor',
  STAFF: 'staff',
  RESIDENT: 'resident',
} as const;

export type UserRole = (typeof ROLES)[keyof typeof ROLES] | string;

/**
 * Standardize any incoming role key to internal canonical role
 */
export function normalizeRole(role?: string): string {
  if (!role) return '';
  const r = role.toLowerCase().trim();
  if (r === 'admin' || r === 'super_admin' || r === 'superadmin') return ROLES.SUPER_ADMIN;
  if (r === 'captain' || r === 'barangay_captain') return ROLES.BARANGAY_CAPTAIN;
  if (r === 'kagawad' || r === 'barangay_councilor' || r === 'councilor') return ROLES.BARANGAY_COUNCILOR;
  if (r === 'sk' || r === 'sk_chairperson' || r === 'sk_chair') return ROLES.SK_CHAIRPERSON;
  if (r === 'sk_kagawad' || r === 'sk_councilor') return ROLES.SK_COUNCILOR;
  if (r === 'staff' || r === 'desk_staff' || r === 'records') return ROLES.STAFF;
  if (r === 'resident' || r === 'citizen' || r === 'user') return ROLES.RESIDENT;
  return r;
}

export const MODULE_PERMISSIONS: Record<string, string[]> = {
  // Full System Administration
  'audit-logs': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN],
  'site-settings': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN],
  'user-management': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN],
  'document-types': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],

  // Operational & Council Administration
  'dashboard': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'requests': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'residents': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'verifications': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'officials': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN],
  'events': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.BARANGAY_COUNCILOR, ROLES.STAFF],
  'transparency': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN],
  'services': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'reports': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.STAFF],
  'sk-programs': [ROLES.SUPER_ADMIN, ROLES.BARANGAY_CAPTAIN, ROLES.SK_CHAIRPERSON, ROLES.SK_COUNCILOR],
};

/**
 * Check if a role can access a specific admin module
 */
export function canAccessModule(role: string | undefined, moduleKey: string): boolean {
  if (!role) return false;
  const canonical = normalizeRole(role);
  if (canonical === ROLES.SUPER_ADMIN) return true;
  const allowed = MODULE_PERMISSIONS[moduleKey];
  if (!allowed) return false;
  return allowed.includes(canonical);
}

/**
 * Checks if a user is an administrative/staff/kagawad user allowed in /admin
 * Note: SK roles manage /sk-programs only and are blocked from /admin.
 */
export function isAdminUser(role: string | undefined): boolean {
  if (!role) return false;
  const canonical = normalizeRole(role);
  return (
    canonical === ROLES.SUPER_ADMIN ||
    canonical === ROLES.BARANGAY_CAPTAIN ||
    canonical === ROLES.BARANGAY_COUNCILOR ||
    canonical === ROLES.STAFF
  );
}

/**
 * Checks if a user belongs to the Sangguniang Kabataan (SK) council
 */
export function isSkUser(role?: string): boolean {
  if (!role) return false;
  const canonical = normalizeRole(role);
  return canonical === ROLES.SK_CHAIRPERSON || canonical === ROLES.SK_COUNCILOR;
}

/**
 * Returns the default landing route for a role
 */
export function getDefaultDestination(role?: string): string {
  const canonical = normalizeRole(role);
  switch (canonical) {
    case ROLES.SUPER_ADMIN:
    case ROLES.BARANGAY_CAPTAIN:
      return '/admin';
    case ROLES.STAFF:
      return '/admin/requests';
    case ROLES.BARANGAY_COUNCILOR:
      return '/admin/events';
    case ROLES.SK_CHAIRPERSON:
    case ROLES.SK_COUNCILOR:
      return '/sk-programs';
    default:
      return '/portal/request';
  }
}

/**
 * Maps an /admin/* or /api/admin/* pathname to its RBAC moduleKey
 */
export function getModuleKeyForPath(pathname: string): string | null {
  if (pathname === '/admin') return 'dashboard';
  if (
    pathname.startsWith('/admin/reports') ||
    pathname.startsWith('/api/admin/reports') ||
    pathname.startsWith('/api/admin/analytics')
  ) {
    return 'reports';
  }
  if (pathname.startsWith('/admin/requests') || pathname.startsWith('/api/admin/requests')) {
    return 'requests';
  }
  if (pathname.startsWith('/admin/residents') || pathname.startsWith('/api/admin/residents')) {
    return 'residents';
  }
  if (
    pathname.startsWith('/admin/verifications') ||
    /^\/api\/admin\/users\/[^/]+\/verify/.test(pathname)
  ) {
    return 'verifications';
  }
  if (pathname.startsWith('/admin/events') || pathname.startsWith('/api/admin/events')) {
    return 'events';
  }
  if (pathname.startsWith('/admin/officials') || pathname.startsWith('/api/admin/officials')) {
    return 'officials';
  }
  if (pathname.startsWith('/admin/services') || pathname.startsWith('/api/admin/services')) {
    return 'services';
  }
  if (pathname.startsWith('/admin/transparency') || pathname.startsWith('/api/admin/transparency')) {
    return 'transparency';
  }
  if (pathname.startsWith('/admin/users') || pathname.startsWith('/api/admin/users')) {
    return 'user-management';
  }
  if (
    pathname.startsWith('/admin/audit-logs') ||
    pathname.startsWith('/api/admin/audit-logs') ||
    pathname.startsWith('/api/admin/backup')
  ) {
    return 'audit-logs';
  }
  return null;
}
