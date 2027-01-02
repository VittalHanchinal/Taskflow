export const TEAM_ROLES = [
  { value: 'MANAGER', label: 'Manager', level: 1, color: '#dc2626', bg: '#fef2f2' },
  { value: 'PRODUCT_OWNER', label: 'Product Owner', level: 2, color: '#c2410c', bg: '#fff7ed' },
  { value: 'SCRUM_MASTER', label: 'Scrum Master', level: 2, color: '#b45309', bg: '#fffbeb' },
  { value: 'TEAM_LEAD', label: 'Team Lead', level: 3, color: '#0369a1', bg: '#f0f9ff' },
  { value: 'DEVELOPER', label: 'Developer', level: 4, color: '#047857', bg: '#ecfdf5' },
  { value: 'DESIGNER', label: 'UI/UX Designer', level: 4, color: '#7c3aed', bg: '#f5f3ff' },
  { value: 'TESTER', label: 'Tester (QA)', level: 4, color: '#475569', bg: '#f1f5f9' },
];

export const ROLE_META = Object.fromEntries(TEAM_ROLES.map((r) => [r.value, r]));

export function guessTeamRoleFromJobTitle(jobTitle) {
  const title = (jobTitle || '').trim().toLowerCase();
  if (!title) return 'DEVELOPER';
  if (title.includes('product owner') || title.includes('business analyst')) return 'PRODUCT_OWNER';
  if (title.includes('scrum master')) return 'SCRUM_MASTER';
  if (title.includes('manager')) return 'MANAGER';
  if (title.includes('lead')) return 'TEAM_LEAD';
  if (title.includes('designer') || title.includes('ui/ux') || title.includes('ux')) return 'DESIGNER';
  if (title.includes('qa') || title.includes('tester') || title.includes('quality') || title.includes('test')) return 'TESTER';
  return 'DEVELOPER';
}
