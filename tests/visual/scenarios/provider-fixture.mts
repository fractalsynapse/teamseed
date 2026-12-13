import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
const project=process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
expect(project).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
const issuerSetting=process.env.TEAMSEED_ACCEPTANCE_ISSUER;
const mailSetting=process.env.TEAMSEED_ACCEPTANCE_MAIL;
if (!issuerSetting || !mailSetting) throw new Error('The disposable audit must provide Keycloak and Mailpit addresses.');
const issuer=new URL(issuerSetting);
expect(issuer.origin).toBe(`http://127.0.0.1:${process.env.TEAMSEED_IDENTITY_PORT}`);
const mail=new URL(mailSetting);
expect(mail.origin).toBe(`http://127.0.0.1:${process.env.TEAMSEED_MAIL_PORT}`);
async function adminHeaders() {
  const token=await fetch(new URL('/realms/master/protocol/openid-connect/token',issuer),{method:'POST',body:new URLSearchParams({
    grant_type:'password',client_id:'admin-cli',username:'local-admin',password:process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD??'local-keycloak-admin',
  })});
  expect(token.status).toBe(200);
  return {Authorization:`Bearer ${(await token.json()).access_token}`,'Content-Type':'application/json'};
}
let headers=await adminHeaders();
const created: string[]=[];
export async function identityAdmin(path: string, options: RequestInit={}) {
  const url = new URL(path, issuer);
  const response = await fetch(url, {...options, headers});
  if (response.status !== 401) return response;
  headers = await adminHeaders();
  return fetch(url, {...options, headers});
}
interface ProviderUserOptions {
  nickname?: string;
  email?: string;
  emailVerified?: boolean;
  requiredActions?: string[];
  firstName?: string;
  lastName?: string;
}

export async function addUser(realm: string, {nickname='audit-fixture', email, emailVerified=true, requiredActions=[], firstName='Audit', lastName='Fixture'}: ProviderUserOptions={}) {
  const username=`${nickname}-${randomUUID().slice(0,8)}`;
  const address=email??`${username}@example.invalid`;
  const password=randomUUID();
  const response=await identityAdmin(`/admin/realms/${realm}/users`,{method:'POST',body:JSON.stringify({username,email:address,
    emailVerified,enabled:true,firstName,lastName,requiredActions,credentials:[{type:'password',value:password,temporary:false}],
  })});
  expect(response.status).toBe(201);
  const location=response.headers.get('location');
  if (!location) throw new Error('Keycloak did not return the created account address.');
  const path=new URL(location).pathname;
  created.push(path);
  return {username,email:address,password,path};
}
export async function removeUsers(){for(const path of created) expect((await identityAdmin(path,{method:'DELETE'})).status).toBe(204);}
interface ProviderMail {
  ID: string;
  Subject: string;
  Created: string;
  To: { Address: string }[];
}

export async function mailActionLink(email: string,subject: RegExp,minTime=0){
  let match: ProviderMail | undefined;
  await expect.poll(async()=>{
    const response=await fetch(new URL('/api/v1/messages?limit=100',mail));
    const {messages}=await response.json() as { messages?: ProviderMail[] };
    match=messages?.find(row=>subject.test(row.Subject) && Date.parse(row.Created)>=minTime && row.To.some(to=>to.Address===email));
    return Boolean(match);
  }).toBe(true);
  if (!match) throw new Error('The provider action email was missing.');
  const response=await fetch(new URL(`/api/v1/message/${match.ID}`,mail));
  const {Text}=await response.json() as { Text: string };
  const address=Text.match(/https?:\/\/[^\s<>]+\/login-actions\/action-token\?[^\s<>]+/)?.[0];
  if (!address) throw new Error('The provider action email did not contain a link.');
  const link=new URL(address);
  expect(link.origin).toBe(issuer.origin);
  return link;
}
export async function signIntoProvider(page: Page, user: { username: string; password: string }){
  await page.getByLabel('Username or email',{exact:true}).fill(user.username);
  await page.getByLabel('Password',{exact:true}).fill(user.password);
  await page.getByRole('button',{name:/^sign in$/i}).click();
}
