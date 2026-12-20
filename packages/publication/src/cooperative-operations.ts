import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/record-operations';
import { cooperativePublicationPolicy } from './cooperative-publication.ts';

export default definePlugin({
  provides: ['recordPublicationPolicy'],
  inject: ['publishingDataAccess'],
  apply(ctx) {
    ctx.provide('recordPublicationPolicy', cooperativePublicationPolicy(ctx.publishingDataAccess));
  },
});
