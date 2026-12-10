const sharedGrantCapabilities = [
  'knowledge:read', 'knowledge:draft', 'workspace:read', 'search:read', 'progress:read', 'progress:manage', 'progress:update',
];
export const teamGrantCapabilities: ReadonlySet<string> = new Set([
  ...sharedGrantCapabilities, 'proposals:read_review', 'proposals:review',
]);
export const workspaceGrantCapabilities: ReadonlySet<string> = new Set([
  ...sharedGrantCapabilities, 'knowledge:export', 'membership:admin', 'identity:admin', 'authority:admin', 'publication:manage',
]);
