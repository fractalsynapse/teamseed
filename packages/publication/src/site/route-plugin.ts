import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'public-edition', pattern: '/record/[slug]', entrypoint: './pages/record/[slug]/index.astro'},
    {id: 'public-version', pattern: '/record/[slug]/versions/[versionId]', entrypoint: './routes/public-version.astro'},
    {id: 'public-record', pattern: '/record', entrypoint: './pages/record/index.astro'},
  ], apply() {} });
