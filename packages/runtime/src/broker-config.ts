export const providerKey = /^[a-z][a-z0-9_-]{0,63}$/;

export type BrokerConfig = {
  issuer: string;
  clientId: string;
  credentialRef: string;
  label: string;
  alias: string;
};

export function readBrokers(value?: string): Readonly<Record<string, BrokerConfig>> {
  if (!value) return {};
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('OIDC brokers must be a JSON object.');
  const aliases = new Set<string>();
  return Object.fromEntries(Object.entries(parsed).map(([key, broker]) => {
    if (!providerKey.test(key) || key === 'teamseed' || !broker || typeof broker !== 'object') throw new Error('Invalid OIDC broker key.');
    const { issuer, clientId, credentialRef, label, alias = key } = broker as BrokerConfig;
    if (![issuer, clientId, credentialRef, label, alias].every(field => typeof field === 'string' && field.trim())) {
      throw new Error('An OIDC broker requires an issuer, client ID, credential reference, and label.');
    }
    const url = new URL(issuer);
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
        url.username || url.password || url.search || url.hash ||
        !providerKey.test(alias) || aliases.has(alias)) throw new Error('Invalid provisioned OIDC broker.');
    aliases.add(alias);
    return [key, { issuer: url.href, clientId, credentialRef, label, alias }];
  }));
}
