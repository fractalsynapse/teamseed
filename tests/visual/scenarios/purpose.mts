import { expect } from '@playwright/test';
import { verify } from './screen.mts';
const objectives = ['Individual ownership','Environment and communities','Accessible AI'];
const paths=['individual-ownership','environment-and-communities','accessible-ai'];
await verify({slug:'purpose',desktopChromium:true,cases:[{state:'default',path:'/purpose',warmDesktop:true,warmPath:'/',
  pageEnd:(page)=>page.getByRole('contentinfo'),mockup:{1440:'docs/mockups/purpose/index.png',390:'docs/mockups/purpose/mobile.png'},
  async check(page,{width,variant}) {
    await expect(page.getByRole('heading',{name:'Purpose',level:1})).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Primary'}).getByRole('link',{name:'Purpose'})).toHaveAttribute('aria-current','page');
    const title = page.getByRole('heading',{name:'Technology should serve the people who depend on it.'});
    await expect(title).toBeVisible();
    const browserWords=await title.evaluate(node=>{
      const text=node.firstChild;
      const y=(word)=>{const selection=new Range();const start=text.textContent.indexOf(word);selection.setStart(text,start);selection.setEnd(text,start+word.length);return selection.getBoundingClientRect().y;};
      return {people:y('people'),who:y('who')};
    });
    if(width===390) {
      if(variant==='baseline') console.log('Compact purpose statement line separation:',browserWords.who-browserWords.people);
      else expect(browserWords.who).toBeGreaterThan(browserWords.people);
    }
    const list=page.getByRole('main').getByRole('list');
    expect(await list.getByRole('heading',{level:3}).allTextContents()).toEqual(objectives);
    for (const [index,objective] of objectives.entries()) {
      const href=`/record/${paths[index]}`;
      await expect(list.getByRole('link',{name:`Read objective on ${objective.toLowerCase()}`})).toHaveAttribute('href',href);
      const item=await page.request.get(href);
      expect(item.status()).toBe(200);
    }
    await expect(page.getByRole('link',{name:'Browse governance documents'})).toHaveAttribute('href','/record');
  }
}]});
