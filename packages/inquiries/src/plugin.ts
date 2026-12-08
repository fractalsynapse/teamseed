import type { Context } from 'cordis';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { deliverNextInquiry, mailpitDelivery } from './delivery.ts';
import type { InquiryInput } from './fields.ts';
import { submitInquiry } from './records.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';

export const inquiryPlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedInstallation'],
  apply(ctx: Context, config: LocalConfig) {
    const pool = ctx.teamseedPool;
    const send = mailpitDelivery(process.env.TEAMSEED_MAILPIT_ORIGIN ?? 'http://127.0.0.1:18084');
    const { workspaceId, fractalSynapseCompatibility } = ctx.teamseedInstallation;
    ctx.effect(() => ctx.teamseedOperations.register('submitPublicInquiry', ({ body, header, browserCookie, browserOrigin }) => {
      if (!fractalSynapseCompatibility) throw unavailableRecord();
      return submitInquiry(pool, body as InquiryInput, { workspaceId, expectedOrigin: config.origin.origin, receivedOrigin: browserOrigin,
        cookie: browserCookie, csrf: typeof header['X-CSRF-Token'] === 'string' ? header['X-CSRF-Token'] : null,
        idempotencyKey: String(header['Idempotency-Key']) });
    }));

    if (fractalSynapseCompatibility) ctx.effect(() => pollTask(() => deliverNextInquiry(pool, workspaceId, send),
      () => console.error('The local inquiry delivery queue could not be read.')));
  },
};
