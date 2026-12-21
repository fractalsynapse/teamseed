import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    publicPageFrame: '../../../ui/src/PageFrame.astro',
    publicBrand: '../../../ui/src/public/CooperativeBrand.astro',
  },
});
