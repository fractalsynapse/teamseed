import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { PublicRecordPolicy } from '@fractalsynapse/treeseed/publishing/public-record-operations';
import { recordPresentation } from './public-records.ts';
import { publicationSnapshot, type PublishedEntry } from './editions.ts';
import { publicShelves } from './shelves.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';

export default definePlugin({
  provides: ['publicRecordPolicy'],
  inject: ['publishingDataAccess', 'teamseedConfig', 'teamseedInstallation'],
  apply(ctx) {
    const { publishingDataAccess: data, teamseedConfig: config, teamseedInstallation: { workspaceId } } = ctx;
    const policy: PublicRecordPolicy<PublishedEntry, ReturnType<ReturnType<typeof publicationSnapshot>['project']>> = {
      ...recordPresentation, snapshot: publicationSnapshot, workspaceId, shelves: publicShelves,
      pageErrors: { ...membershipPageErrors, unavailable: () => new Error('Public library pagination is unavailable.') },
      unavailable: unavailableRecord,
      referenceTime: visualReferenceTime,
      profile: db => readPublicProfile(data, db, config),
    };
    ctx.provide('publicRecordPolicy', policy);
  },
});
