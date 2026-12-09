import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
import { websiteVisualOrigin } from '../session.mjs';
const website = websiteVisualOrigin();
const memberOrigin = website ? process.env.TEAMSEED_ACCEPTANCE_ORIGIN : '';
const entryRoles = ['employee','supplier','customer','observer','investor','applicant','operator'];
const evolution = (page) => page.getByRole('region', { name: 'How the cooperative evolves' });
const footer = (page) => page.getByRole('contentinfo');
const diagramReferences = { 1440: 'docs/mockups/home-governance.png', 390: 'docs/mockups/home-governance-mobile.png' };
async function checkEvolution(page) {
  const steps = evolution(page).getByRole('list').first().getByRole('listitem');
  await expect(steps.locator('strong')).toHaveText([
    'Purpose and objectives', 'Bylaws', 'Goals', 'Strategies', 'Measures', 'Knowledge export',
  ]);
  await expect(steps.filter({ has: page.getByText('Goals', { exact: true }) })).toContainText('for each objective');
  await expect(steps.filter({ has: page.getByText('Strategies', { exact: true }) })).toContainText('how to reach a goal');
}
await verify({slug:'corporate-home', desktopChromium: true, cases:[{
  state:'default', path:'/', mockup:{1440:'docs/mockups/index.png',390:'docs/mockups/mobile.png'},
  warmDesktop: true, pageEnd: footer,
  async check(page, {variant}) {
    await expect(page.getByRole('heading',{level:1,name:'Build on technology you can own.'})).toBeVisible();
    const main = page.getByRole('main');
    const titleOrder = await main.getByRole('heading',{level:2}).allTextContents();
    expect(titleOrder).toEqual([
      'Manage software platforms on infrastructure you control.', 'Our public benefit objectives',
      'The people we serve help decide what we build.', 'What membership lets you do', 'How the cooperative evolves', 'Governance documents',
    ]);
    await expect(main.getByRole('link',{name:'Get involved'})).toHaveAttribute('href','/get-involved');
    await expect(main.getByRole('link',{name:'Visit Platfolio'})).toHaveAttribute('href','https://platfolio.dev/');
    await expect(main.getByRole('link',{name:'GitHub'})).toHaveAttribute('href','https://github.com/fractalsynapse/platfolio');
    await expect(main.getByRole('link',{name:'sign in with Platfolio'})).toHaveAttribute('href',`${memberOrigin}/sign-in?provider=platfolio`);
    await expect(main.getByRole('link',{name:/Learn more about/})).toHaveCount(3);
    await expect(main.getByRole('link',{name:/employees build and maintain/i})).toHaveAttribute('href','/cooperative/membership#employees');
    await expect(main.getByRole('link',{name:'Browse documents'})).toHaveAttribute('href','/record');
    await checkEvolution(page);
    const documents = main.getByRole('heading', { name: 'Governance documents', exact: true }).locator('xpath=ancestor::section');
    await expect(documents).toHaveCSS('border-top-width', '1px');
    const cards=await page.locator('.member-value').evaluateAll(nodes=>nodes.map(node=>({x:node.offsetLeft,y:node.offsetTop})));
    if (variant !== 'baseline') {
      expect(cards[0].y).toBe(cards[1].y);
      expect(cards[1].x).toBeGreaterThan(cards[0].x);
    }
  }
}, { state: 'governance-diagram', path: '/', region: evolution, check: checkEvolution,
  mockup: diagramReferences, pageEnd: footer },
...entryRoles.map(role=>({state:'signed-in-redirect',path:'/',role,async check(page) {
  if (website) {
    await expect(page).toHaveURL(`${website}/`);
    await expect(page.getByRole('heading', { level: 1, name: 'Build on technology you can own.' })).toBeVisible();
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  }
  await expect(page).toHaveURL(/\/work\/?$/);
  await expect(page.getByRole('heading',{level:1,name:'Home'})).toBeVisible();
}}))]});
