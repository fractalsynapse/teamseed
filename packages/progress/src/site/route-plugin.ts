import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'progress', pattern: '/work/progress', entrypoint: './pages/work/progress/index.astro'},
    {id: 'projects', pattern: '/work/progress/projects', entrypoint: './pages/work/progress/projects/index.astro'},
    {id: 'measures', pattern: '/work/progress/measures', entrypoint: './pages/work/progress/measures/index.astro'},
    {id: 'project', pattern: '/work/progress/projects/[projectId]', entrypoint: './pages/work/progress/projects/[projectId].astro'},
    {id: 'project-new', pattern: '/work/progress/projects/new', entrypoint: './pages/work/progress/projects/new.astro'},
    {id: 'measure', pattern: '/work/progress/measures/[measureId]', entrypoint: './pages/work/progress/measures/[measureId].astro'},
  ], apply() {} });
