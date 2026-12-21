import { sitePath } from '../../../ui/src/site/routes.ts';

export type ProtectedEditor = 'email' | 'password';

export function signInDetailsPath(editor?: ProtectedEditor, verificationFailed = false) {
  const query = new URLSearchParams({ profile: '1' });
  if (editor) query.set('edit', editor);
  if (verificationFailed) query.set('verification', 'failed');
  return `${sitePath('account')}?${query}`;
}

export { authenticatedAt, hasRecentAuthentication } from '@fractalsynapse/treeseed/identity/sign-in-changes';
