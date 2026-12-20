import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { namedChoiceErrors } from '../../access/src/named-choices.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { cooperativeProjectWrites, cooperativeProjectReader } from './projects.ts';

export default definePlugin({
  provides: ['workspaceProjectPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase: pool, publishingDataAccess: data } = ctx;
    const now = () => visualReferenceTime() ?? new Date();
    ctx.provide('workspaceProjectPolicy', {
      errors: namedChoiceErrors,
      read: cooperativeProjectReader(data, pool, now),
      write: cooperativeProjectWrites(data, now),
    });
  },
});
