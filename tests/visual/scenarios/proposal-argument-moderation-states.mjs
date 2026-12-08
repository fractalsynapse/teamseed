import { expect } from '@playwright/test';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { recordModeration } from './proposal-moderation-receipt.mjs';

const visible = (locator) => expect(locator).toBeVisible();
const heading = (page, name) => visible(page.getByRole('heading', { name, exact: true }));

export function proposalArgumentModerationStates({ path, reader, mock, capacity, record, argumentsPath, prepareArgumentList }) {
  const leadingOpposition = (page) => page.locator('[aria-label="Ranked arguments"] > [data-position="oppose"]').first();
  async function verifyModeratorRanking(page, label) {
    const argument = leadingOpposition(page);
    await expect(argument.locator(':scope > h3')).toHaveText(capacity.title);
    await expect(argument.locator(':scope > [data-argument-byline]')).toHaveText(label);
  }
  return [
    {state:'moderation-entry',role:'operator',path,mockup:mock('moderation-entry'),async check(page){
      const dialog=reader(page);
      await visible(dialog.locator('header').getByRole('button',{name:'Manage visibility'}));
      await visible(dialog.getByRole('button',{name:'Upvote · 21',exact:true}));
      await visible(dialog.getByRole('textbox',{name:'Add a comment'}));
      const citation=dialog.getByRole('link',{name:'Review ownership and escalation in v4',exact:true});
      const edition=sitePath('document-version',{documentId:capacity.anchor.sourceId,versionId:capacity.anchor.versionId});
      await expect(citation).toHaveAttribute('href',edition+'#'+capacity.anchor.sectionId);
    }},
    {state:'restrict-argument',viewportCapture:'mobile',role:'operator',path,mockup:mock('restrict-argument'),async check(page){
      const dialog=reader(page);
      await dialog.getByRole('button',{name:'Manage visibility',exact:true}).click();
      const reason=dialog.getByRole('textbox',{name:'Reason recorded in Audit',exact:true});
      await expect(reason).toBeFocused();
      await reason.fill('Supporting evidence links to a private application record.');
      await dialog.getByRole('heading',{name:'Restrict visibility for this argument?',exact:true}).click();
    },async after(page){
      const dialog=reader(page);
      await dialog.getByRole('button',{name:'Keep visible',exact:true}).click();
      await expect(dialog.getByRole('button',{name:'Manage visibility',exact:true})).toBeFocused();
      await expect(dialog.getByRole('textbox',{name:'Reason recorded in Audit',exact:true})).toHaveCount(0);
      await expect(page).toHaveURL(path);
    }},
    {state:'argument-restricted',viewportCapture:'mobile',role:'operator',path,mockup:mock('argument-restricted'),async check(page){
      const dialog=reader(page);
      await dialog.getByRole('button',{name:'Manage visibility'}).click();
      await dialog.getByLabel('Reason recorded in Audit').fill('Supporting evidence links to a private application record.');
      await recordModeration(page,dialog,'restricted',capacity.id);
      await visible(dialog.getByRole('button',{name:'Restore visibility',exact:true}));
      await expect(dialog.locator('[data-argument-byline]')).toHaveText('Employee member · Dec 1, 2026');
      await verifyModeratorRanking(page, 'Employee member');
      await visible(dialog.getByText('No comments on this revision.',{exact:true}));
      const search=new URLSearchParams({candidateVersionId:record.version.id,q:'Rowan Diaz'});
      const results=await page.request.get(`/api/v1/proposals/${record.proposal.id}/arguments?${search}`);
      expect(results.status()).toBe(200);
      expect((await results.json()).items.map(({id})=>id)).not.toContain(capacity.id);
    }},
    {state:'member-arguments-after-restriction',role:'supplier',path,mockup:mock('member-arguments-after-restriction'),prepareImage:prepareArgumentList,async check(page){
      await heading(page,'Argument unavailable'); await expect(reader(page)).toHaveCount(0);
    },async after(page){
      await page.getByRole('link',{name:'Back to arguments'}).click(); await expect(page).toHaveURL(`${argumentsPath}#arguments`); await heading(page,'Arguments on v4');
    }},
    {state:'restore-argument',viewportCapture:'mobile',role:'operator',path,mockup:mock('restore-argument'),async check(page){
      await reader(page).getByRole('button',{name:'Restore visibility',exact:true}).click();
      const reason=reader(page).getByLabel('Reason recorded in Audit');
      await reason.fill('The private application record is now access-controlled. The argument can be shared again.');
      await reader(page).getByRole('heading',{name:'Restore visibility for this argument?'}).click();
      await reason.evaluate((field) => { field.scrollTop = 0; });
      await verifyModeratorRanking(page, 'Employee member');
      await visible(reader(page).getByText('No comments on this revision.',{exact:true}));
    }},
    {state:'argument-restored',viewportCapture:'mobile',role:'operator',path,mockup:mock('argument-restored'),async check(page){
      const dialog=reader(page);
      await dialog.getByRole('button',{name:'Restore visibility',exact:true}).click();
      await dialog.getByLabel('Reason recorded in Audit').fill('The private application record is now access-controlled. The argument can be shared again.');
      await recordModeration(page,dialog,'visible',capacity.id);
      await visible(dialog.getByRole('button',{name:'Manage visibility'}));
      await expect(dialog.locator('[data-argument-byline]')).toHaveText('Rowan Diaz · Employee member · Dec 1, 2026');
      await verifyModeratorRanking(page, 'Rowan Diaz · Employee member');
    }},
  ];
}
