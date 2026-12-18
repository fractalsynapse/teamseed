import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    projectLayout: '../../../ui/src/work/ProgressLayout.astro',
    projectRelated: '../../../ui/src/work/ProjectStrategyPanels.astro',
    projectReporting: '../../../ui/src/work/ProjectStrategyReporting.astro',
  },
  routes: [
    {id: 'progress', pattern: '/work/progress', entrypoint: './pages/work/progress/index.astro'},
    {id: 'measures', pattern: '/work/progress/measures', entrypoint: './pages/work/progress/measures/index.astro'},
    {id: 'measure', pattern: '/work/progress/measures/[measureId]', entrypoint: './pages/work/progress/measures/[measureId].astro'},
  ], apply() {} });
