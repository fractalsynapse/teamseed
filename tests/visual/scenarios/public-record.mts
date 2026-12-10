import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { verify } from './screen.mts';
import { withReferenceTime } from '../reference-time.mts';
import { openPublicExport } from './public-export-controls.mts';
const phase=process.argv[4];
const cutoff='2026-12-15T22:00:00.000Z';
const mockup=(name)=>({1440:`docs/mockups/record/${name}.png`,390:`docs/mockups/record/${name}-mobile.png`});
const exactOld='/record/supplier-onboarding-public-check/versions/ver_library_check_supplier_3';
const exactLatest='/record/supplier-onboarding-public-check/versions/ver_library_check_supplier_4';
const after=phase==='after';
const exportState=after?'public-export-after-withdrawal':'public-export-before-v4';
const cases=[{state:exportState,path:'/record?type=goal',mockup:mockup(exportState),async check(page, { width }) {
  const panel=await openPublicExport(page);
  for(const box of await panel.getByRole('checkbox').all()) await box.uncheck();
  await expect(panel.getByRole('button',{name:'Preview export'})).toBeDisabled();
  await panel.getByRole('checkbox',{name:'Strategies and measures'}).check();
  await panel.getByRole('button',{name:'Preview export'}).click();
  const snapshot=page.getByRole('region',{name:'Public knowledge snapshot'});
  await expect(snapshot).toBeVisible();
  await expect(snapshot.locator('time')).toHaveAttribute('datetime',cutoff);
  await expect(snapshot.locator('time')).toHaveText('Dec 15, 2026 at 5:00 p.m. ET');
  await expect(page.getByRole('link',{name:'Guide teams through self-hosted deployment'})).toBeVisible();
  if(after) await expect(page.getByRole('link',{name:'Supplier onboarding',exact:true})).toHaveCount(0);
  else await expect(page.getByRole('link',{name:'Supplier onboarding',exact:true})).toHaveAttribute('href',exactOld);
  if(process.env.TEAMSEED_ASSERT_EXPORT_ACTION_ROW && width===390){
    const action = await snapshot.getByRole('button',{name:'Download Markdown'}).boundingBox();
    const change = await snapshot.getByRole('link',{name:'Change shelves'}).boundingBox();
    expect(action).toBeTruthy();
    expect(change).toBeTruthy();
    expect(Math.abs(action.y-change.y)).toBeLessThan(2);
  }
  const download=page.waitForEvent('download');
  await snapshot.getByRole('button',{name:'Download Markdown'}).click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('teamseed-public-knowledge.md');
  const text=await readFile(await file.path(),'utf8');
  expect(text).toContain(`Current public editions as of ${cutoff}.`);
  expect(text).toContain('Guide teams through self-hosted deployment');
  expect(text).not.toContain('Fractal Synapse bylaws');
  expect(text).not.toContain(exactLatest);
  if(after) {
    expect(text).not.toContain(exactOld);
    expect((await page.request.get(exactOld)).status()).toBe(200);
    expect((await page.request.get(exactLatest)).status()).toBe(404);
  } else expect(text).toContain(exactOld);
  expect(new URL(page.url()).searchParams.get('type')).toBe('goal');
}}];
await withReferenceTime(cutoff, () => verify({slug:'public-record',variant:process.argv[3],cases}));
