import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    projectLayout: '../../../ui/src/work/ProgressLayout.astro',
    projectRelated: '../../../ui/src/work/ProjectStrategyPanels.astro',
    projectReporting: '../../../ui/src/work/ProjectStrategyReporting.astro',
  },
  routes: [
    {id: 'progress', pattern: '/work/progress', entrypoint: './pages/work/progress/index.astro'},
    {id: 'projects', pattern: '/work/progress/projects', entrypoint: '@fractalsynapse/treeseed/web/pages/project-directory.astro', components: ['projectLayout']},
    {id: 'measures', pattern: '/work/progress/measures', entrypoint: './pages/work/progress/measures/index.astro'},
    {id: 'project', pattern: '/work/progress/projects/[projectId]', entrypoint: '@fractalsynapse/treeseed/web/pages/project.astro', components: ['projectLayout', 'projectRelated', 'projectReporting']},
    {id: 'project-new', pattern: '/work/progress/projects/new', entrypoint: '@fractalsynapse/treeseed/web/pages/project-new.astro', components: ['projectLayout']},
    {id: 'measure', pattern: '/work/progress/measures/[measureId]', entrypoint: './pages/work/progress/measures/[measureId].astro'},
  ], apply() {} });
