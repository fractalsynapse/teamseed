import type { Context } from 'cordis';
import { Hono } from 'hono';
import type { GatewayMounts } from '../../../packages/runtime/src/mounts.ts';

export const apiPrefix = '/api/v1';

export const apiGateway = {
  inject: ['teamseedMounts'],
  apply(ctx: Context & { teamseedMounts: GatewayMounts }) {
    const app = new Hono().basePath(apiPrefix);
    app.notFound((c) => c.json({ code: 'not_found', message: 'The requested record is unavailable.' }, 404));
    ctx.effect(() => ctx.teamseedMounts.register(apiPrefix, app.fetch));
  },
};
