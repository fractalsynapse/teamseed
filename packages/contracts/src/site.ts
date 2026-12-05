import { readApprovedFile } from './files.ts';
import type { SiteRoute } from './approved.ts';

const { routes: routeTable } = readApprovedFile<{ routes: Record<string, SiteRoute> }>('sitemap.yaml');

export function sitePath(id: string, parameters: Record<string, string> = {}) {
  const route = routeTable[id];
  if (!route) throw new Error(`Unknown sitemap route ${id}.`);
  return route.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = parameters[name];
    if (!value || value === '.' || value === '..') throw new Error(`Missing or invalid parameter ${name} for ${id}.`);
    return encodeURIComponent(value);
  });
}

export const publicPageLinks = ['what-we-do', 'purpose', 'cooperative', 'public-record'].map((id) => ({
  label: id === 'public-record' ? 'Governance documents' : routeTable[id].label,
  href: sitePath(id),
}));
