import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
await verify({slug:'cooperative',desktopChromium:true,cases:[{state:'default',path:'/cooperative',warmDesktop:true,warmPath:'/',
  pageEnd:(page)=>page.getByRole('contentinfo'),mockup:{1440:'docs/mockups/cooperative/index.png',390:'docs/mockups/cooperative/mobile.png'},
  async check(page,{width,variant}) {
    await expect(page.getByRole('heading',{name:'Cooperative',level:1})).toBeVisible();
    const figure=page.getByRole('figure',{name:'Who shapes Fractal Synapse?'});
    await expect(figure.getByRole('link')).toHaveCount(4);
    for(const group of ['employees','customers','suppliers','investors']) {
      await expect(figure.getByRole('link',{name:new RegExp(group,'i')})).toHaveAttribute('href',`/cooperative/membership#${group}`);
    }
    await expect(page.getByRole('link',{name:'Explore membership'})).toHaveAttribute('href','/cooperative/membership');
    const milestones=page.getByRole('heading',{name:'Milestones since our founding'}).locator('..');
    expect(await milestones.locator('time').allTextContents()).toEqual(['2023','2024','2025','2026']);
    await expect(milestones.getByText('Milestones after 2023 are illustrative.')).toBeVisible();
    expect(await milestones.evaluate(node=>getComputedStyle(node).borderInlineStartWidth)).toBe('0px');
    const decisions=page.getByRole('heading',{name:'How members make decisions'}).locator('..');
    await expect(decisions.getByRole('listitem')).toHaveCount(4);
    expect(await decisions.evaluate(node=>getComputedStyle(node).backgroundColor)).toBe('rgb(227, 240, 229)');
    const panel=await decisions.boundingBox();
    const lastMilestone=await milestones.getByRole('listitem').last().boundingBox();
    const gap=panel.y-(lastMilestone.y+lastMilestone.height);
    if(variant==='baseline') console.log(`Story to decisions gap at ${width}px: ${gap}px`);
    else expect(gap).toBe(width===390 ? 30 : 46);
    await expect(page.getByRole('link',{name:'Browse governance documents'})).toHaveAttribute('href','/record');
  }
}]});
