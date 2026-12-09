import { expect } from '@playwright/test';
import { expectViewportContent, verify } from './screen.mjs';
import { websiteVisualOrigin } from '../session.mjs';
const memberOrigin = websiteVisualOrigin() ? process.env.TEAMSEED_ACCEPTANCE_ORIGIN : '';
await verify({slug:'membership',desktopChromium:true,cases:[{state:'default',path:'/cooperative/membership',warmDesktop:true,warmPath:'/',
  pageEnd:(page)=>page.getByRole('contentinfo'),mockup:{1440:'docs/mockups/cooperative/membership/index.png',390:'docs/mockups/cooperative/membership/mobile.png'},
  async check(page,{width}) {
    await expect(page.getByRole('heading',{name:'Membership',level:1})).toBeVisible();
    const primary=page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:'Cooperative'});
    await expect(primary).toHaveAttribute('aria-current','location');
    const roles=await page.getByRole('article').getByRole('heading',{level:3}).allTextContents();
    expect(roles).toEqual(['Employees','Customers','Suppliers','Investors']);
    await expect(page.getByRole('link',{name:'Check customer membership'})).toHaveAttribute('href',`${memberOrigin}/sign-in?provider=platfolio`);
    await expect(page.getByRole('link',{name:'Check supplier membership'})).toHaveAttribute('href',`${memberOrigin}/sign-in?provider=platfolio`);
    await expect(page.getByRole('link',{name:'Learn about investor membership'})).toHaveAttribute('href','/cooperative/membership/investors');
    await expect(page.getByRole('link',{name:'Visit Platfolio'})).toHaveAttribute('href','https://platfolio.dev/');
    await expect(page.getByRole('link',{name:'Read the bylaws'})).toHaveAttribute('href','/record?type=bylaw');
    const getInvolved = page.getByRole('main').getByRole('link', { name: 'Get involved', exact: true });
    await expect(getInvolved).toHaveCount(1);
    await expect(getInvolved).toHaveAttribute('href', '/get-involved');
    await expect(getInvolved).toHaveClass(/\bprimary-action\b/);
    await expectViewportContent(page, getInvolved);
    await expect(page.locator('main form')).toHaveCount(0);
    const compact=width===390;
    await expect(page.getByRole('heading',{name:'How you participate'})).toHaveCSS('font-size',compact?'31px':'46px');
    await expect(page.getByRole('heading',{name:'Employees',level:3})).toHaveCSS('font-size',compact?'21px':'28px');
    const frames=await page.getByRole('article').evaluateAll(articles=>articles.map(item=>({x:item.offsetLeft,y:item.offsetTop})));
    if(compact) { expect(frames[1].x).toBe(frames[0].x); expect(frames[1].y).toBeGreaterThan(frames[0].y); }
    else { expect(frames[1].y).toBe(frames[0].y); expect(frames[1].x).toBeGreaterThan(frames[0].x); }
  },
  async after(page) {
    await page.getByRole('link',{name:'Get involved',exact:true}).click();
    await expect(page).toHaveURL(/\/get-involved$/);
    await expect(page.getByRole('heading',{name:'Get involved',level:1})).toBeVisible();
  }
}]});
