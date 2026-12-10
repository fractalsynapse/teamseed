import { expect } from '@playwright/test';
import { verify } from './screen.mts';
await verify({slug:'what-we-do',desktopChromium:true,cases:[{state:'default',path:'/what-we-do',warmDesktop:true,warmPath:'/',
  pageEnd:(page)=>page.getByRole('contentinfo'),mockup:{1440:'docs/mockups/what-we-do/index.png',390:'docs/mockups/what-we-do/mobile.png'},
  async check(page,{width,variant}) {
    await expect(page.getByRole('heading',{name:'What we do',level:1})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:'What we do'})).toHaveAttribute('aria-current','page');
    const platfolio = page.locator('#platfolio');
    const teamseed = page.locator('#teamseed');
    await expect(platfolio.getByRole('img',{name:'Platfolio'})).toBeVisible();
    await expect(platfolio.getByRole('link',{name:'Visit Platfolio'})).toHaveAttribute('href','https://platfolio.dev/');
    await expect(platfolio.getByRole('link',{name:'GitHub'})).toHaveAttribute('href','https://github.com/fractalsynapse/platfolio');
    await expect(teamseed.getByRole('link',{name:'GitHub'})).toHaveAttribute('href','https://github.com/fractalsynapse/teamseed');
    await expect(teamseed.getByRole('link',{name:'Read the governance documents'})).toHaveAttribute('href','/record');
    await expect(page.getByRole('link',{name:'Explore our purpose'})).toHaveAttribute('href','/purpose');
    const [first,second]=await Promise.all([platfolio.boundingBox(),teamseed.boundingBox()]);
    if(width===390) expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
    else { expect(second.y).toBe(first.y); expect(second.x).toBeGreaterThan(first.x); }
    if(width===390) {
      const title=teamseed.getByRole('heading',{level:2});
      const secondLineTogether=await title.evaluate((node)=>{
        const text=node.firstChild;
        const y=(word)=>{const range=new Range();const offset=text.textContent.indexOf(word);range.setStart(text,offset);range.setEnd(text,offset+word.length);return range.getBoundingClientRect().y;};
        return y('through')===y('documents');
      });
      if(variant==='baseline') console.log('Mockup words “through” and “documents” share a line:',secondLineTogether);
      else expect(secondLineTogether).toBe(true);
    }
  }
}]});
