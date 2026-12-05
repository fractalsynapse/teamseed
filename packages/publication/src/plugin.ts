import type { Context } from 'cordis';
import { supplierFixture } from '../../knowledge/src/fixtures.ts';
import { publicSite } from './corporate.ts';
import { listPublicRecords, openPublicRecord } from './public-records.ts';
import { downloadProspectus } from './prospectus.ts';

export const publicSitePlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  async apply(ctx: Context) {
    const operations = ctx.teamseedOperations;
    const { rows: [workspace] } = await ctx.teamseedPool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [supplierFixture().workspace]);
    if (!workspace) throw new Error('Public library pagination is unavailable.');
    ctx.effect(() => operations.register('getPublicSite', () => publicSite()));
    ctx.effect(() => operations.register('downloadInvestorProspectus', downloadProspectus));
    ctx.effect(() => operations.register('listPublicRecords', ({ query }) => listPublicRecords(query, workspace.signing_key)));
    ctx.effect(() => operations.register('getPublicRecord', ({ path, query }) => openPublicRecord(String(path.slug), typeof query.versionId === 'string' ? query.versionId : undefined)));
  },
};
