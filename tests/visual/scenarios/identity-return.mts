import { artifacts } from '../session.mts';
import { chromium, devices, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { designReferenceFile } from '../../../packages/runtime/src/catalog-files.ts';
import { signIn } from '../../acceptance/browser/sign-in.ts';
const context=process.env.TEAMSEED_AUDIT_PROJECT;
expect(context).toMatch(/^teamseed-audit-\d+$/);
expect(context).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
const baseURL=process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const index=await readFile(designReferenceFile('design-index.md'),'utf8');
expect(index.split('#### identity-return')[1]?.split('#### account-recovery')[0]).toContain('Native redirect and verified handoff');
const browser=await chromium.launch();
const outcomes=[];
const target='/work/account';
const callback='/auth/oidc/callback';
try {
  for(const [width,model] of [[1280,'Desktop Chrome'],[390,'Pixel 7']]) {
    const {defaultBrowserType,...device}=devices[model];
    const open=()=>browser.newPage({...device,baseURL,viewport:{width,height:750},deviceScaleFactor:1});
    const anon=await open();
    try{
      const invalid=await anon.request.get(callback,{maxRedirects:0});
      expect(invalid.status()).toBe(400);
      expect(await invalid.text()).toContain('This sign-in request is unavailable.');
      expect((await anon.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
      outcomes.push({width,role:'visitor',state:'missing proof',status:400});
    }finally{await anon.context().close();}
    for(const role of ['operator','employee','supplier','customer','investor','observer','applicant']){
      const page=await open();
      try{
        const handoff=page.waitForResponse(res=>new URL(res.url()).pathname===callback);
        await signIn(page,target,role);
        const response=await handoff;
        expect(response.status()).toBe(303);
        expect(response.headers().location).toBe(target);
        expect(new URL(page.url()).search).toBe('');
        expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(true);
        expect((await page.request.get(response.url(),{maxRedirects:0})).status()).toBe(400);
        outcomes.push({width,role,state:'authorized return and consumed proof',status:303,destination:target,replayedStatus:400});
      }finally{await page.context().close();}
    }
  }
}finally{
  await browser.close();
  const directory=new URL('identity-return/', artifacts('./'));
  await mkdir(directory,{recursive:true});
  await writeFile(new URL('results.json',directory),JSON.stringify(outcomes,null,2)+'\n');
}
console.log(`Identity return: ${outcomes.length} role/viewport checks`);
