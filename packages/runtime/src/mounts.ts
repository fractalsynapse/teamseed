import type { Context } from 'cordis';

type FetchHandler = (request: Request) => Response | Promise<Response>;
type MountOptions = { exact?: boolean; matches?: (url: URL) => boolean };

export function requireServices(context: Context, dependencies: readonly string[]) {
  for (const dependency of dependencies) {
    if (context.get(dependency) === undefined) throw new Error(`Required gateway service ${dependency} is missing.`);
  }
}

export function createMounts() {
  const routes = new Map<string, { handler: FetchHandler; options: MountOptions }>();

  return {
    register(path: string, handler: FetchHandler, options: MountOptions = {}) {
      if (routes.has(path)) throw new Error(`Gateway mount already registered at ${path}.`);
      routes.set(path, { handler, options });
      return () => { routes.delete(path); };
    },
    match(location: string | URL) {
      const url = typeof location === 'string' ? new URL(location, 'http://127.0.0.1') : location;
      const { pathname } = url;
      let match = pathname;
      for (;;) {
        const route = routes.get(match);
        if (route && (!route.options.exact || match === pathname) && (!route.options.matches || route.options.matches(url))) return route.handler;
        const boundary = match.lastIndexOf('/');
        if (boundary <= 0) return undefined;
        match = match.slice(0, boundary);
      }
    },
  };
}

export type GatewayMounts = ReturnType<typeof createMounts>;
