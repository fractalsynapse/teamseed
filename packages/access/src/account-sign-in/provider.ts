import { createHash } from 'node:crypto';
import { createTransport } from 'nodemailer';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import type { AccountDetails, AccountField, keycloakAccounts } from '@fractalsynapse/treeseed/identity/accounts';
import { bundledKeycloakAdmin } from '../bundled-keycloak-admin.ts';

export type SignInChange = { kind: 'email'; email: string };
export type DirectChange = { kind: 'username'; username: string } | { kind: 'password'; newPassword: string };
export type Confirmation = { kind: 'email'; code: string };
export type CredentialKind = AccountField;
export type SignInDetails = AccountDetails & { reauthenticationRequired: boolean };

const providerUnavailable = () => new OperationProblem(503, 'unavailable', 'Teamseed couldn’t reach your sign-in provider. Try again in a moment.');
export const digest = (parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export function accountSignInProvider(config: LocalConfig, accounts: typeof keycloakAccounts) {
  const admin = bundledKeycloakAdmin(config);
  return async function session() {
    if (!admin) throw providerUnavailable();
    const provider = accounts(await admin().catch(() => { throw providerUnavailable(); }));
    return {
      async read(subject: string) {
        const details = await provider.read(subject).catch(() => { throw providerUnavailable(); });
        if (!details) throw unavailableRecord();
        return { details, snapshot: digest([details.username, details.email, details.emailVerified]) };
      },
      write(subject: string, kind: CredentialKind, proposed: string | null, password: string | undefined) {
        return provider.write(subject, kind, kind === 'password' ? password : proposed);
      },
    };
  };
}

export function accountSignInMail(origin: string | undefined) {
  const endpoint = origin ? new URL('/api/v1/send', origin) : undefined;
  return async (address: string, code?: string) => {
    if (!endpoint) return false;
    const { subject, text } = signInMailMessage(code);
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5_000), redirect: 'error',
      body: JSON.stringify({ From: { Email: 'identity@example.invalid', Name: 'Teamseed' }, To: [{ Email: address }],
        Subject: subject, Text: text }),
    }).catch(() => undefined);
    return response?.ok === true;
  };
}

function signInMailMessage(code: string | undefined) {
  return code
    ? { subject: 'Teamseed new address verification code', text: `Your verification code is ${code}. Enter it in Teamseed within 10 minutes.` }
    : { subject: 'Your Teamseed email address changed',
      text: 'Your Teamseed sign-in email address changed. If you did not make this change, contact your cooperative through Teamseed account recovery.' };
}

export function hostedAccountSignInMail(address: string | undefined, from: string | undefined): ReturnType<typeof accountSignInMail> {
  if (!address && !from) return async () => false;
  const relay = URL.parse(address ?? '');
  if (!relay || !['smtp:', 'smtps:'].includes(relay.protocol) || !relay.hostname || relay.search || relay.hash ||
      !['', '/'].includes(relay.pathname) || !from || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)) {
    throw new Error('Set a TLS SMTP relay and a valid Teamseed account email sender.');
  }
  const secure = relay.protocol === 'smtps:';
  const transport = createTransport({
    host: relay.hostname, port: Number(relay.port || (secure ? 465 : 587)), secure, requireTLS: !secure,
    ...(relay.username || relay.password ? { auth: { user: decodeURIComponent(relay.username), pass: decodeURIComponent(relay.password) } } : {}),
    connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 10_000,
  });
  return async (to, code) => {
    const result = await transport.sendMail({ from, to, ...signInMailMessage(code) }).catch(() => undefined);
    return Boolean(result?.accepted.length);
  };
}
