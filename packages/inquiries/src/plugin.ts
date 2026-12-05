import type { Context } from 'cordis';
import { supplierFixture } from '../../knowledge/src/fixtures.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { deliverNextInquiry, mailpitDelivery } from './delivery.ts';
import type { InquiryInput } from './fields.ts';
import { submitInquiry } from './records.ts';

export const inquiryPlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context, config: LocalConfig) {
    const pool = ctx.teamseedPool;
    const send = mailpitDelivery(process.env.TEAMSEED_MAILPIT_ORIGIN ?? 'http://127.0.0.1:18084');
    const workspaceId = supplierFixture().workspace;
    ctx.effect(() => ctx.teamseedOperations.register('submitPublicInquiry', ({ body, header, browserCookie, browserOrigin }) =>
      submitInquiry(pool, body as InquiryInput, { workspaceId, expectedOrigin: config.origin.origin, receivedOrigin: browserOrigin,
        cookie: browserCookie, csrf: typeof header['X-CSRF-Token'] === 'string' ? header['X-CSRF-Token'] : null,
        idempotencyKey: String(header['Idempotency-Key']) })));

    ctx.effect(() => {
      let active: Promise<unknown> | undefined;
      const poll = setInterval(() => {
        if (!active) active = deliverNextInquiry(pool, workspaceId, send)
          .catch(() => console.error('The local inquiry delivery queue could not be read.'))
          .finally(() => { active = undefined; });
      }, 1000);
      return async () => { clearInterval(poll); await active; };
    });
  },
};
