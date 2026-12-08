import { expect } from '@playwright/test';
import { verify } from './screen.mjs';
import { submitProvider } from '../../acceptance/browser/sign-in.ts';
const slug=process.argv[2];
const team='docs/mockups/realms/teamseed';
const heading=(page,name)=>expect(page.getByRole('heading',{level:1,name,exact:true})).toBeVisible();
const states={
  'provider-teamseed-login':[{state:'default',path:'/sign-in?provider=teamseed',mockup:{1280:`${team}/protocol/openid-connect/auth/index.png`,390:`${team}/protocol/openid-connect/auth/mobile.png`},
    async check(page,{width}) {
      await heading(page,'Use your Teamseed account');
      await expect(page).toHaveURL(/\/realms\/teamseed\/protocol\/openid-connect\/auth\?/);
      await expect(page.getByLabel('Username or email')).toBeVisible();
      await expect(page.getByLabel('Password',{exact:true})).toHaveAttribute('type','password');
      await expect(page.getByRole('link',{name:/Forgot password/i})).toBeVisible();
      await expect(page.getByRole('link',{name:'Back to sign-in options'})).toHaveAttribute('href',/\/sign-in$/i);
      if(width===390) {
        const measured=await page.locator('#kc-page-title').evaluate(node=>{
          const text=Array.from(node.childNodes).find(item=>item.nodeType===Node.TEXT_NODE && item.textContent.includes('Teamseed'));
          if(!text) return null;
          const rect=(string)=>{const range=new Range();const start=text.textContent.indexOf(string);range.setStart(text,start);range.setEnd(text,start+string.length);return range.getBoundingClientRect().y;};
          return {use:rect('Use'),name:rect('Teamseed'),account:rect('account')};
        });
        expect(measured.name).toBeGreaterThan(measured.use);
        expect(measured.name).toBe(measured.account);
      }
    },async after(page) {
      const password=page.getByLabel('Password',{exact:true});
      await page.getByRole('button',{name:'Show password'}).click();
      await expect(password).toHaveAttribute('type','text');
      await page.getByRole('button',{name:'Hide password'}).click();
      await expect(password).toHaveAttribute('type','password');
      await submitProvider(page,'employee');
      await expect(page).toHaveURL(/\/work$/);
    }}],
  'provider-invalid-credentials':[{state:'invalid-credentials',path:'/sign-in?provider=teamseed',mockup:{1280:`${team}/login-actions/authenticate/invalid-credentials.png`},async check(page){
    const invalidAccount='avery@example.com';
    await page.getByLabel('Username or email').fill(invalidAccount);
    await page.getByLabel('Password',{exact:true}).fill('incorrect-local-fixture');
    await page.getByRole('button',{name:/^sign in$/i}).click();
    await heading(page,'Use your Teamseed account');
    await expect(page).toHaveURL(/\/realms\/teamseed\/login-actions\/authenticate\?/);
    await expect(page.getByRole('alert')).toContainText('The username or password was incorrect. Try again or reset your password.');
    await expect(page.getByLabel('Username or email')).toHaveValue(invalidAccount);
    await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
    await expect(page.getByRole('link',{name:/Forgot password/i})).toBeVisible();
    expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
    await page.mouse.move(0,0);
  },async after(page){
    await page.getByRole('link',{name:/Forgot password/i}).click();
    await heading(page,'Reset your password');
    await expect(page).toHaveURL(/\/realms\/teamseed\/login-actions\/reset-credentials\?/);
  }}],
  'provider-platfolio-login':[{state:'default',path:'/sign-in?provider=platfolio&continue=%2Fwork%2Fknowledge',mockup:{1280:'docs/mockups/realms/platfolio/protocol/openid-connect/auth/index.png'},async check(page){
    await heading(page,'Sign in to Platfolio');
    await expect(page).toHaveURL(/\/realms\/platfolio-local\/protocol\/openid-connect\/auth\?/);
    await expect(page.getByRole('link',{name:'Back to Teamseed'})).toHaveAttribute('href',/\/sign-in$/);
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await expect(page.getByRole('link',{name:/Forgot password/i})).toHaveAttribute('href',/\/realms\/platfolio-local\//);
  },async after(page){
    await submitProvider(page,'supplier');
    await expect(page).toHaveURL(/\/work\/knowledge$/);
  }}],
  'provider-reset-credentials':[{state:'default',path:'/sign-in/recovery',mockup:{1280:`${team}/login-actions/reset-credentials/index.png`},async check(page){
    await page.getByRole('link',{name:'Recover a Teamseed account'}).click();
    await heading(page,'Reset your password');
    await expect(page.getByRole('textbox',{name:'Email address',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Send reset link'})).toBeVisible();
  }},{state:'check-email',path:'/sign-in/recovery',mockup:{1280:`${team}/login-actions/reset-credentials/check-email.png`},async check(page){
    await page.getByRole('link',{name:'Recover a Teamseed account'}).click();
    await page.getByRole('textbox',{name:'Email address',exact:true}).fill('employee-author@example.invalid');
    await page.getByRole('button',{name:'Send reset link'}).click();
    await heading(page,'Check your email');
    await expect(page.getByText('If the address matches a Teamseed account, we’ll send a password reset link.')).toBeVisible();
    await expect(page.getByRole('link',{name:'try entering your address again'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Back to sign in',exact:true})).toBeVisible();
    expect((await page.context().cookies()).some(({name})=>name==='teamseed_session')).toBe(false);
    await page.mouse.move(0,0);
  }}],
};
await verify({slug,desktopChromium:true,
  desktop:[1280,slug==='provider-invalid-credentials'?770:750],mobileHeight:714,cases:states[slug]});
