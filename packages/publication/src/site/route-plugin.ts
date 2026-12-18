import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    publicPageFrame: '../../../ui/src/PageFrame.astro',
    publicBrand: '../../../ui/src/public/CooperativeBrand.astro',
    publicTemplates: '../../../ui/src/knowledge-xml/CooperativePublicTemplates.astro',
  },
  routes: [
    {id: 'public-edition', pattern: '/record/[slug]', entrypoint: '@fractalsynapse/treeseed/web/pages/public-edition.astro', components: ['publicLayout']},
    {id: 'public-version', pattern: '/record/[slug]/versions/[versionId]', entrypoint: '@fractalsynapse/treeseed/web/pages/public-edition.astro', components: ['publicLayout']},
    {id: 'public-record', pattern: '/record', entrypoint: '@fractalsynapse/treeseed/web/pages/public-library.astro', components: ['publicLayout', 'publicPageFrame', 'publicBrand', 'publicTemplates']},
  ], apply() {} });
