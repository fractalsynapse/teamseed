import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'account-recovery', pattern: '/sign-in/recovery', entrypoint: './pages/sign-in/recovery.astro'},
    {id: 'sign-in', pattern: '/sign-in', entrypoint: './pages/sign-in/index.astro'},
  ], apply() {} });
