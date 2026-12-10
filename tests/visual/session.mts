import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function websiteVisualOrigin() {
  if (process.env.TEAMSEED_WEBSITE_AUDIT !== '1') return;
  const address = new URL(process.env.WEBSITE_ORIGIN ?? '');
  if (address.protocol !== 'http:' || address.hostname !== '127.0.0.1') throw new Error('The website visual origin must be loopback.');
  return address.origin;
}

export function visualEnvironment() {
  const { TEAMSEED_AUDIT_PROJECT: project, TEAMSEED_ACCEPTANCE_PROJECT: acceptance,
    COMPOSE_PROJECT_NAME: compose, TEAMSEED_ACCEPTANCE_ORIGIN: address } = process.env;
  if (!project || !/^teamseed-audit-\d+$/.test(project) || project !== acceptance || project !== compose) {
    throw new Error('Visual scenarios require the disposable single-stack runner.');
  }
  const origin = new URL(address ?? '');
  if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') {
    throw new Error('Visual scenarios require the loopback audit origin.');
  }
  const visualRoot = resolve('.teamseed/visual');
  const root = resolve(process.env.TEAMSEED_VISUAL_RUN_DIR ?? resolve(visualRoot, project));
  if (!relative(visualRoot, root).startsWith(project)) throw new Error('Invalid visual evidence directory.');
  return { project, origin: origin.href, root };
}

export function artifacts(name: string) {
  const { root } = visualEnvironment();
  return new URL(name, pathToFileURL(root + '/'));
}
