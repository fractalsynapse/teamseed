import type { APIContext } from 'astro';
import { browserCookie, browserCsrf, browserProof, readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';

export function prepareInquiry({ request, response, cookies, url }: Pick<APIContext, 'request' | 'cookies' | 'url'> & { response: { headers: Headers } }) {
  response.headers.set('Cache-Control', 'private, no-store');
  const existing = readBrowserCookie(request.headers.get('cookie'));
  const proof = existing ?? browserProof();
  // Renew the same proof so a visitor can spend time reading the prospectus before sending.
  cookies.set(browserCookie, proof, { httpOnly: true, sameSite: 'lax', path: '/', secure: url.protocol === 'https:', maxAge: 3600 });
  return browserCsrf(proof);
}
