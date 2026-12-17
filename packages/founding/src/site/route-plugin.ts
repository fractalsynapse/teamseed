import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'founding-setup', pattern: '/setup', entrypoint: './pages/setup.astro'},
  ], apply() {} });
