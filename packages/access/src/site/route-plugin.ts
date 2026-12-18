import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: { authLayout: '../../../ui/src/public/AuthLayout.astro' },
  routes: [
    {id: 'account-recovery', pattern: '/sign-in/recovery', entrypoint: '@fractalsynapse/treeseed/web/pages/sign-in-recovery.astro', components: ['authLayout']},
    {id: 'sign-in', pattern: '/sign-in', entrypoint: '@fractalsynapse/treeseed/web/pages/sign-in.astro', components: ['authLayout']},
  ], apply() {} });
