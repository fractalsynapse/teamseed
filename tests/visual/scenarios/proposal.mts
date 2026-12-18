import { artifacts } from '../session.mts';
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { session, ballotFixture, openBallotFor, proposalFixture, submitCandidate } from './governance-fixture.mts';
import { referenceBallotOpen, referenceClose } from './governance-overview-fixture.mts';
import { proposalArgumentModerationStates } from './proposal-argument-moderation-states.mts';
import { openDiscussionReplies, proposalDiscussionStates } from './proposal-discussion-states.mts';
import { proposalThreadModerationStates } from './proposal-thread-moderation-states.mts';
import { approvedStrategyWording } from './saved-revision-fixture.mts';
import { proposalDiscussionPath } from '../../../packages/ui/src/site/routes.ts';
import { sandboxMcpClient, sponsoredToken } from '../../acceptance/live-clients.ts';
import { renderBookMarkdown } from '../../../packages/knowledge/src/reader-markdown.ts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { sql } from '../db.mts';
import { withSupplierObserver } from './supplier-observer-fixture.mts';
import { capacityArgument, clearStep, flagDelays, measureCommitment, moveContact, receiptClock,
  weeklyArgument, weeklyComment, weeklyOpening, weeklyReply, weeklySelection } from './proposal-argument-content.mts';
const variant=process.argv[2]??'verified';
const phase=process.argv[3]??'main';
const saved=new URL(`proposal-fixtures${process.env.TEAMSEED_PROPOSAL_FIXTURE_SUFFIX ?? ''}.json`, artifacts('./'));
const folder='docs/mockups/work/governance/proposals/pr_supplier_onboarding_v4';
const retainedAuthors={
  visual_morgan_lee:'Morgan Lee',
  visual_jordan_bell:'Jordan Bell',
  visual_drew_adams:'Drew Adams',
  visual_sam_patel:'Sam Patel',
};
const mock=(desktop,mobile=desktop+'-mobile')=>({1440:desktop&&`${folder}/${desktop}.png`,390:mobile&&`${folder}/${mobile}.png`});
const heading=(page,name)=>expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
function anchor(record,sectionId,sourceType,sourceId,versionId,quote){
  const source=renderBookMarkdown(record).passages.find(({id})=>id===sectionId);
  const selected=quote??source.text;
  const offset=source.text.indexOf(selected);
  expect(offset).toBeGreaterThanOrEqual(0);
  const start=Array.from(source.text.slice(0,offset)).length;
  return {sourceType,sourceId,versionId,sectionId,quote:selected,start,end:start+Array.from(selected).length};
}
const browser=await chromium.launch();
let fixture;
try {
  fixture=JSON.parse(await readFile(saved,'utf8').catch(()=>'null'));
  if(!fixture){
    const author=await session(browser,'employee');
    const operator=await session(browser,'operator');
    const supplier=await session(browser,'supplier');
    const customer=await session(browser,'customer');
    const documentId='doc_supplier_onboarding';
    const title='Supplier onboarding process revision';
    const rationale='Give suppliers a clearer process from first submission through review, with named owners for follow-up.';
    const summary='Updates application follow-up, review ownership, the timeline, and reporting.';
    const record=await proposalFixture(author,operator,{title,rationale,summary,bodyMarkdown:approvedStrategyWording,
      measureTargetChanges:[{measureId:'measure_supplier_review_duration',target:'10',comparison:'at_most'}]});
    expect(record.version.number).toBe(4);
    let ballot=await withReferenceTime(referenceBallotOpen, () => openBallotFor(operator,documentId));
    const params={proposalId:record.proposal.id};
    const post=(person,position,title,bodyMarkdown,anchor)=>person.write('postArgument',{
      candidateVersionId:record.version.id,position,title,bodyMarkdown,evidence:[],anchor,
    },params,201);
    const contributor=await session(browser,'observer');
    const {against,root}=await withSupplierObserver(async()=>{
      const argument=await post(contributor,'oppose','Keep applicants informed during the switch',weeklyArgument,
        anchor(record.base.bodyMarkdown,'weekly-status-email','document',documentId,record.base.id));
      const parent=await supplier.write('postArgumentComment',{argumentRevisionId:argument.argumentRevisionId,bodyMarkdown:weeklyComment,
        anchor:anchor(weeklyArgument,'test-the-new-process','argument',argument.id,argument.argumentRevisionId,weeklySelection)},
      {...params,argumentId:argument.id},201);
      await contributor.write('postArgumentComment',{argumentRevisionId:argument.argumentRevisionId,parentId:parent.id,
        bodyMarkdown:weeklyReply},{...params,argumentId:argument.id},201);
      return {against:argument,root:parent};
    });
    const capacity=await post(author,'oppose','Check reviewer capacity first',capacityArgument,
      anchor(record.version.bodyMarkdown,'review-ownership-and-escalation','document',documentId,record.version.id));
    const support=await post(supplier,'support','Give applicants a clear next step','A specific point of contact gives applicants a clear place to ask for help.');
    expect(support).toMatchObject({authorClass:'supplier',authorChamberName:'Supplier chamber'});
    const other=await post(customer,'support','Make the target measurable',measureCommitment);
    const delays=await post(author,'support','Catch delays before they miss the target',flagDelays);
    const receiptClockArgument=await post(customer,'oppose','Define what starts the review clock',receiptClock);
    const contact=await post(supplier,'support','Make help easier to find',moveContact);
    await customer.write('setArgumentUpvote',{argumentRevisionId:capacity.argumentRevisionId,upvoted:true},{...params,argumentId:capacity.id});
    const revised=await supplier.write('reviseArgument',{expectedArgumentRevisionId:support.argumentRevisionId,title:support.title,
      bodyMarkdown:clearStep,evidence:[]},{...params,argumentId:support.id});
    // Retained arguments carry the authors and capacities shown in the approved examples.
    sql(`UPDATE proposal_arguments SET author_id=fixture.author_id
      FROM (VALUES ('${support.id}', 'visual_morgan_lee'), ('${delays.id}', 'visual_jordan_bell'),
        ('${receiptClockArgument.id}', 'visual_drew_adams'), ('${contact.id}', 'visual_sam_patel')) AS fixture(id, author_id)
      WHERE proposal_arguments.id=fixture.id;`);
    // Retained support from other members predates Avery’s live interaction.
    const counts=[[against,20],[capacity,20],[revised,24],[other,9],[delays,16],[receiptClockArgument,7],[contact,5]];
    sql(`BEGIN;
      INSERT INTO proposal_argument_upvotes (argument_revision_id,participant_id)
      SELECT sample.revision,'visual_prior_support_'||n
      FROM (VALUES ${counts.map(([item,count])=>`('${item.argumentRevisionId}',${count})`).join(',')}) AS sample(revision,number)
      CROSS JOIN LATERAL generate_series(1,sample.number) n;
      UPDATE proposal_argument_revisions SET created_at='2026-12-03T17:00:00Z' WHERE id='${against.argumentRevisionId}';
      UPDATE proposal_argument_revisions SET created_at='2026-12-01T17:00:00Z' WHERE id='${capacity.argumentRevisionId}';
      UPDATE proposal_argument_comments SET created_at='2026-12-04T17:00:00Z' WHERE argument_revision_id='${against.argumentRevisionId}';
      COMMIT;`);
    if(!ballot){
      const proposal=await submitCandidate(author,operator,{documentId,title,rationale,baseVersionId:record.base.id,candidateVersionId:record.version.id});
      // Seed the discussion that accompanied the ballot before its voting window.
      sql(`BEGIN;
        INSERT INTO proposal_arguments (id,proposal_id,candidate_version_id,position,author_id,author_class,author_chamber_name,created_at,visibility,anchor)
        SELECT id||'_voting','${proposal.id}',candidate_version_id,position,author_id,author_class,author_chamber_name,created_at,visibility,anchor
        FROM proposal_arguments WHERE proposal_id='${record.proposal.id}';
        INSERT INTO proposal_argument_revisions (id,argument_id,revision,title,body_markdown,evidence,created_at)
        SELECT r.id||'_voting',r.argument_id||'_voting',r.revision,r.title,r.body_markdown,r.evidence,r.created_at
        FROM proposal_argument_revisions r JOIN proposal_arguments a ON a.id=r.argument_id WHERE a.proposal_id='${record.proposal.id}';
        INSERT INTO proposal_argument_upvotes
        SELECT u.argument_revision_id||'_voting',u.participant_id FROM proposal_argument_upvotes u
        JOIN proposal_argument_revisions r ON r.id=u.argument_revision_id JOIN proposal_arguments a ON a.id=r.argument_id WHERE a.proposal_id='${record.proposal.id}';
        COMMIT;`);
      ballot=await withReferenceTime(referenceBallotOpen,
        () => ballotFixture(operator,{proposal,version:record.version},referenceClose,referenceBallotOpen));
    }
    const pinned=await withReferenceTime(referenceBallotOpen, () => operator.read('getProposal',{proposalId:ballot.proposalId}));
    const voting={ballot,proposal:pinned.proposal,version:pinned.comparison.candidateVersion};
    const staged=await supplier.read('listArguments',params,new URLSearchParams({candidateVersionId:record.version.id, position:'oppose', limit:'1'}));
    expect(staged.positionCounts).toEqual({support:4,oppose:3});
    expect(staged.items).toHaveLength(1);
    expect(staged.items[0]).toMatchObject({authorLabel:'Morgan Author',upvoteCount:21});
    expect(root.authorLabel).toBe('Sam Supplier');
    fixture={voting,record,against,capacity,support,revised,root};
    await writeFile(saved,JSON.stringify(fixture,null,2));
  }
  if (phase === 'main') {
    const author = await session(browser,'employee');
    const {record,support,against}=fixture;
    await author.write('createAgentGrant',{agentId:'sponsored-drafter',targetIds:[record.version.documentId],
      scopes:['proposals:read','arguments:read'],expiresAt:new Date(Date.now()+15*60_000).toISOString()}, {}, 201);
    const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
    try{
      await client.connect(transport);
      const call=async(name,args)=>{
        const result=await client.callTool({name,arguments:{proposalId:record.proposal.id,...args}});
        expect(result.isError,JSON.stringify(result.structuredContent)).not.toBe(true);
        return result.structuredContent.result;
      };
      const proposalResult=await call('teamseed_get_proposal',{});
      expect(proposalResult.proposal).toMatchObject({candidateNumber:record.version.number,documentType:'strategy',creatorLabel:'Morgan Author'});
      const filtered=await call('teamseed_list_arguments',{position:'oppose',q:'weekly email',limit:1});
      expect(filtered.positionCounts).toEqual({support:0,oppose:1});
      expect(filtered.items[0].authorLabel).toBe('Taylor Observer');
      const byAuthor=await withProfileNames(retainedAuthors,()=>call('teamseed_list_arguments',{q:'Drew Adams'}));
      expect(byAuthor.items.map(({authorLabel})=>authorLabel)).toEqual(['Drew Adams']);
      const history=await withProfileNames(retainedAuthors,()=>call('teamseed_list_argument_revisions',{argumentId:support.id}));
      expect(history.items.map(({authorLabel,authorClass,authorChamberName})=>({authorLabel,authorClass,authorChamberName})))
        .toEqual(Array.from({length:2},()=>({authorLabel:'Morgan Lee',authorClass:'supplier',authorChamberName:'Supplier chamber'})));
      const comments=await call('teamseed_list_argument_comments',{argumentId:against.id,argumentRevisionId:against.argumentRevisionId});
      expect(comments.items[0].authorLabel).toBe('Sam Supplier');
      console.log('MCP proposal, argument counts, original revisions, and comment attribution verified.');
    }finally{await client.close();}
  }
  if(phase==='updated'&&!fixture.replacement){
    const {record}=fixture;
    const actor=await session(browser,'employee');
    const replacement=await actor.write('createDocumentVersion',{baseVersionId:record.base.id,
      title:record.version.title,summary:'Update the ownership section after member discussion.',
      bodyMarkdown:record.version.bodyMarkdown
        .replace('when the required information is received.','when the required information is received. The status page shows who is handling the application and where to send questions.')
        .replace('updates the applicant.','updates the applicant. If the assigned reviewer is unavailable, the backup sends the update and records the handover.'),
      measureTargetChanges:record.version.measureTargets,
      links:record.version.links.map(({relation,target})=>({relation,target})),
    },{documentId:record.version.documentId},201);
    await actor.write('replaceProposalCandidate',{candidateVersionId:replacement.id,expectedCandidateVersionId:record.version.id,
      rationale:'The author clarified who sends applicant updates and made the contact easier to find.'},{proposalId:record.proposal.id});
    fixture.replacement=replacement;
    await writeFile(saved,JSON.stringify(fixture,null,2));
  }
}finally{await browser.close();}
const {record,voting,against,capacity,root,replacement}=fixture;
const path=record.proposal.path;
const args=proposalDiscussionPath(record.proposal.id,record.version.id);
const weeklyFilter='&q=weekly+email&sectionId=weekly-status-email';
const linkTo=(argument)=>args+(argument.id===against.id?weeklyFilter:'')+'&'+new URLSearchParams({argumentId:argument.id,argumentRevisionId:argument.argumentRevisionId});
const reader=(page,argument=against)=>page.getByRole('dialog',{name:argument.title});
const visible=async(locator)=>expect(locator).toBeVisible();
const paragraph=(page)=>reader(page).locator('article[data-passage-content]').getByText(weeklyOpening,{exact:true});
const selectedParagraph=(page)=>reader(page).locator('article[data-passage-content]').getByText(weeklySelection,{exact:false});
const proposalPassage = 'The review period starts when the required information is received.';
const candidateReading=path+'?tab=full';
const candidatePassage=(page)=>page.getByRole('region',{name:'Full candidate document'}).getByText(proposalPassage,{exact:false});
async function selectPassage(locator, wording) {
  await locator.evaluate((element, wording) => {
    const block = element.querySelector('[data-reader-section]') ?? element;
    const text = block.firstChild;
    const start = text?.textContent?.indexOf(wording) ?? -1;
    if (!text || start < 0) throw new Error('The approved passage is unavailable.');
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + wording.length);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const scroller = element.closest('.reader-scroll');
    if (scroller) scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 21;
  }, wording);
}
const dialogOpen=async(page,argument=against)=>{await visible(reader(page,argument));};
const exactButton=(page,name)=>page.getByRole('button',{name,exact:true});
const prepareArgumentList=(page,{width})=>width===1440 ? paintWorkspaceAtReferenceWidths(page) : undefined;
const stage={
  main: ()=>[
    {state:'default',role:'supplier',path:voting.proposal.path,mockup:mock('index','mobile'),async check(page){
      await heading(page,'Review changes');
      await expect(page.locator('header').getByRole('link',{name:'Review ballot'})).toHaveAttribute('href',voting.ballot.path);
      await expect(page.locator('header').getByText('Voting',{exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Candidate history',exact:true})).toHaveAttribute('href',voting.proposal.path+'?tab=history');
      const affected=page.locator('.edition-change').filter({has:page.getByRole('heading',{name:'Onboarding commitment',exact:true})});
      await expect(affected.locator('del').first()).toHaveText('15');
      await expect(affected.locator('ins').first()).toHaveText('10');
      await expect(page.getByText('Deliberation is closed for this candidate.',{exact:true})).toBeVisible();
      await expect(affected.getByRole('link',{name:'Application review time',exact:true}))
        .toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
      await expect(affected).toContainText('≤ 15 business days → ≤ 10 business days');
    },async after(page,{width}){
      const viewport=page.viewportSize();
      const navigation=page.getByRole('navigation',{name:'Changed sections',exact:true});
      const disclosure=page.getByText('Jump to a section',{exact:true});
      if(width>900){
        await expect(navigation).toBeVisible();
        await expect(disclosure).not.toBeVisible();
        await page.setViewportSize({...viewport,width:850});
      }
      try {
        await expect(navigation).not.toBeVisible();
        await disclosure.press('Enter');
        const section=navigation.getByRole('link',{name:'Application follow-up Added',exact:true});
        await expect(section).toHaveAttribute('href','#change-3');
        await section.press('Enter');
        await expect(page).toHaveURL(`${voting.proposal.path}#change-3`);
        await expect(page.locator('#change-3')).toBeFocused();
        await expect(navigation).not.toBeVisible();
      } finally {
        if(width>900) await page.setViewportSize(viewport);
      }
    }},
    {state:'overview-deliberation',role:'supplier',path,mockup:mock('overview-deliberation'),async check(page){
      await heading(page,'Review changes');
      const changes=await page.getByRole('heading',{name:'Review changes'}).boundingBox();
      const discussion=await page.getByRole('heading',{name:'Leading arguments'}).boundingBox();
      expect(discussion.y).toBeGreaterThan(changes.y);
    }},
    {state:'full-document',role:'supplier',path:voting.proposal.path+'?tab=full',mockup:mock('full-document'),async check(page){
      const document=page.getByRole('region',{name:'Full candidate document'});
      await visible(document.getByRole('heading',{name:'Review ownership and escalation'}));
      await expect(document.locator('ins, del')).toHaveCount(0);
      await expect(document.getByRole('region',{name:'Measure targets'})).toHaveCount(0);
      await expect(page.getByRole('heading',{name:'Review changes'})).toHaveCount(0);
      await expect(page.getByRole('heading',{name:'Leading arguments'})).toHaveCount(0);
      await expect(page.getByRole('navigation',{name:'Proposal views'}).getByRole('link',{name:'Arguments',exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Candidate history',exact:true})).toHaveAttribute('href',voting.proposal.path+'?tab=history');
    },async after(page){
      const candidate=page.getByRole('navigation',{name:'Candidate view'});
      await expect(candidate.getByRole('link',{name:'Current · v3 in force',exact:true})).toHaveCount(0);
      await expect(candidate.getByRole('link',{name:'Proposed · v4',exact:true})).toHaveCount(0);
      await candidate.getByRole('link',{name:'Changes only',exact:true}).click();
      await expect(candidate.getByRole('link',{name:'Current · v3 in force',exact:true})).toBeVisible();
      await expect(candidate.getByRole('link',{name:'Proposed · v4',exact:true})).toHaveAttribute('href',voting.version.path);
      await expect(page.getByText('≤ 15 business days → ≤ 10 business days',{exact:true})).toBeVisible();
    }},
    {state:'arguments-both',role:'supplier',path:args,mockup:mock('arguments-both'),prepareImage:prepareArgumentList,async check(page){
      const ranked=page.getByRole('list',{name:'Ranked arguments'});
      await expect(ranked.locator('li[data-position]')).toHaveCount(7);
      await expect(page.getByRole('link',{name:'For (4)',exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Against (3)',exact:true})).toBeVisible();
      await expect(ranked.locator('li[data-position="oppose"]').first().getByRole('heading')).toHaveText(capacity.title);
      await expect(ranked.locator('.argument-excerpt').filter({hasText:weeklyOpening})).toHaveText(weeklyOpening);
      await expect(page.getByRole('button',{name:/^Upvote/})).toHaveCount(0);
    }},
    {state:'arguments-against',role:'supplier',path:args+'&position=oppose',mockup:mock('arguments-against'),prepareImage:prepareArgumentList,async check(page){
      await expect(page.locator('li[data-position="oppose"]')).toHaveCount(3);
      await expect(page.locator('li[data-position="support"]')).toHaveCount(0);
      await expect(page.getByRole('link',{name:'Clear argument filters'})).toHaveCount(0);
      const clock=page.getByRole('listitem').filter({has:page.getByRole('heading',{name:'Define what starts the review clock',exact:true})});
      await expect(clock.locator(':scope > [data-argument-byline]')).toHaveText('Drew Adams · Customer member');
    },async after(page){
      await page.getByRole('searchbox',{name:'Search arguments',exact:true}).fill('Drew Adams');
      await page.getByRole('button',{name:'Search arguments',exact:true}).click();
      await expect(page.getByText('1 result',{exact:true})).toBeVisible();
      await expect(page.getByRole('list',{name:'Ranked arguments'}).getByRole('heading')).toHaveText('Define what starts the review clock');
    }},
    {state:'arguments-for',role:'supplier',path:args+'&position=support',width:1440,mockup:mock('arguments-for',null),prepareImage:prepareArgumentList,async check(page){
      await expect(page.locator('li[data-position="support"]')).toHaveCount(4);
      await expect(page.locator('li[data-position="oppose"]')).toHaveCount(0);
    }},
    {state:'arguments-search',role:'supplier',path:args+weeklyFilter,mockup:mock('arguments-search'),prepareImage:prepareArgumentList,async check(page){
      await heading(page,against.title);
      await expect(page.getByRole('link',{name:'For (0)',exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Against (1)',exact:true})).toBeVisible();
      await expect(page.getByRole('searchbox',{name:'Search arguments',exact:true})).toHaveValue('weekly email');
      await expect(page.getByRole('heading',{name:capacity.title})).toHaveCount(0);
      await expect(page.getByRole('list',{name:'Ranked arguments'}).getByRole('listitem',{name:'For',exact:true}))
        .toHaveText('No matching arguments for v4.');
    }},
    ...[['argue-against','Argue against'],['argue-for','Argue for']].map(([state,label])=>({state,role:'supplier',path:args,
      width:state==='argue-for'?1440:undefined,mockup:mock(state,state==='argue-for'?null:state+'-mobile'),prepareImage:paintWorkspaceAtReferenceWidths,async check(page){
        await page.getByRole('link',{name:label,exact:true}).click();
        const composer=page.getByRole('region',{name:'Compose argument'});
        await expect(composer.getByRole('heading',{name:`${label} v4`,exact:true})).toBeFocused();
        await expect(composer).toContainText('Posted as Avery Chen · Supplier member.');
        await expect(page.getByRole('link',{name:label,exact:true})).toHaveCount(0);
        await expect(composer.getByLabel('Title',{exact:true})).toHaveValue('');
        await expect(composer.getByLabel('Argument',{exact:true})).toHaveValue('');
        await expect(composer.getByRole('option')).toHaveText(['No additional evidence','Supplier onboarding · v4','Supplier onboarding · v3']);
      },async after(page){
        await page.getByRole('region',{name:'Compose argument'}).getByRole('button',{name:'Cancel',exact:true}).click();
        await expect(page).toHaveURL(args);
        await expect(page.getByRole('link',{name:label,exact:true})).toBeFocused();
      }})),
    {state:'proposal-passage',role:'supplier',path:candidateReading,mockup:mock('proposal-passage'),async check(page){
      await selectPassage(candidatePassage(page),proposalPassage);
      const controls=page.locator('article[data-passage-content]');
      await visible(exactButton(controls,'Argue for'));
      await visible(exactButton(controls,'Argue against'));
      await visible(page.locator('.book-body.editorial').getByText('Choose a passage',{exact:true}));
      await visible(page.getByText('Read and select from governing base v3',{exact:true}));
    },async after(page){
      const title='Application follow-up';
      const numberedHeading=page.getByRole('heading',{name:`4. ${title}`,exact:true});
      await selectPassage(numberedHeading,`4. ${title}`);
      await exactButton(page.locator('article[data-passage-content]'),'Argue against').click();
      const quote=page.getByRole('region',{name:'Argument from a passage'}).locator('blockquote');
      await expect(quote).toBeVisible();
      expect(await quote.evaluate((element)=>element.firstChild.textContent)).toBe(title);
    }},
    {state:'argument-from-passage',role:'supplier',width:1440,path:candidateReading,mockup:mock('argument-from-passage',null),prepareImage:prepareArgumentList,async check(page){
      await selectPassage(candidatePassage(page),proposalPassage);
      await exactButton(page.locator('article[data-passage-content]'),'Argue against').click();
      const form=page.getByRole('region',{name:'Argument from a passage'});
      await expect(form.locator('blockquote')).toContainText(proposalPassage);
      await expect(form.getByLabel('Title',{exact:true})).toHaveValue('');
      await expect(form.locator('blockquote footer')).toHaveText('Supplier onboarding · Proposed v4 · Application follow-up');
    },async after(page){
      await page.getByRole('region',{name:'Argument from a passage'}).getByRole('link',{name:'Cancel',exact:true}).click();
      await expect(page).toHaveURL(`${candidateReading}#application-follow-up`);
      await expect(page.getByRole('region',{name:'Full candidate document'})).toBeVisible();
    }},
    {state:'argument-reader',role:'supplier',path:linkTo(against),mockup:mock('argument-reader'),async check(page){
      await dialogOpen(page);
      await visible(paragraph(page));
      await expect(reader(page).getByRole('link',{name:'Weekly status email in v3'})).toHaveAttribute('href',record.base.path+'#weekly-status-email');
    }},
    {state:'browse-opposing',role:'supplier',path:linkTo(against),async check(page){
      const link=reader(page).getByRole('link',{name:'Browse arguments for v'+record.version.number});
      const target=await link.getAttribute('href');
      await link.click();
      await expect(page).toHaveURL(target);
      await expect(page.getByRole('searchbox',{name:'Search arguments',exact:true})).toHaveValue('weekly email');
      await expect(page.getByRole('navigation',{name:'Argument positions'}).getByRole('link',{name:'For (0)',exact:true})).toHaveAttribute('aria-current','page');
    }},
    {state:'return-to-arguments',role:'supplier',path:args+'&position=oppose',viewportHeight:780,async check(page){
      const card=page.getByRole('list',{name:'Ranked arguments'}).locator('li[data-position="oppose"]').filter({hasText:against.title});
      const trigger=card.getByRole('button',{name:'Read argument'});
      await trigger.evaluate((element)=>element.scrollIntoView({block:'center'}));
      const scroll=await page.evaluate(()=>window.scrollY);
      expect(scroll).toBeGreaterThan(0);
      await trigger.click();
      await reader(page).getByRole('button',{name:'Close',exact:true}).click();
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(()=>window.scrollY)).toBe(scroll);
      await expect(page.getByRole('navigation',{name:'Argument positions'}).getByRole('link',{name:'Against (3)',exact:true})).toHaveAttribute('aria-current','page');
    }},
    {state:'close-argument-outside-filter',role:'supplier',path:`${args}&q=monthly+reporting&position=support&${new URLSearchParams({ argumentId: against.id, argumentRevisionId: against.argumentRevisionId })}`,async check(page){
      const filtered = `${args}&q=monthly+reporting&position=support`;
      await dialogOpen(page);
      await page.keyboard.press('Escape');
      await expect(reader(page)).not.toBeVisible();
      await expect(page).toHaveURL(filtered);
      await expect(page.getByRole('heading',{name:'Arguments on v4',exact:true})).toBeFocused();
      await expect(page.getByRole('searchbox',{name:'Search arguments',exact:true})).toHaveValue('monthly reporting');
      const ranked=page.getByRole('list',{name:'Ranked arguments'});
      await expect(ranked.getByRole('heading')).toHaveText('Make the target measurable');
      await expect(page.getByRole('button',{name:'Read argument'})).toHaveCount(1);
    }},
    {state:'argument-fullscreen',role:'supplier',path:linkTo(against),mockup:mock('argument-fullscreen'),async check(page){
      await reader(page).getByRole('button',{name:'Full screen',exact:true}).click();
      await expect(reader(page).getByRole('button',{name:'Exit full screen'})).toHaveAttribute('aria-pressed','true');
      const citations=reader(page).getByRole('region',{name:'Related proposal sections'}).getByRole('link');
      await expect(citations).toHaveText(['Weekly status email in v3']);
      await expect(citations).toHaveAttribute('href',record.base.path+'#weekly-status-email');
      await reader(page).getByRole('button',{name:'Read 1 reply',exact:true}).click();
      await heading(reader(page),'Discussion · 2 comments');
      await visible(reader(page).getByText(weeklyReply,{exact:true}));
      const viewport = reader(page).locator('.reader-scroll');
      await expect(viewport).toHaveCSS('scrollbar-gutter','auto');
      await viewport.evaluate((element)=>element.scrollTo(0,0));
    },async after(page){
      const dialog=reader(page);
      await dialog.getByText('Choose a passage',{exact:true}).press('Enter');
      await dialog.getByRole('combobox',{name:'Section',exact:true}).selectOption({label:'Test the new process'});
      await dialog.getByRole('textbox',{name:'Section text',exact:true}).evaluate((field,phrase)=>{
        const start=field.value.indexOf(phrase);
        if(start<0) throw new Error('The selected passage is missing from the section picker.');
        field.setSelectionRange(start,start+phrase.length);
      },weeklySelection);
      await dialog.getByRole('button',{name:'Comment on selection',exact:true}).press('Enter');
      await expect(dialog.getByRole('textbox',{name:'Comment on passage',exact:true})).toBeFocused();
      await expect(dialog.locator('form blockquote')).toContainText(weeklySelection);
      await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(dialog.getByRole('button',{name:'Exit full screen',exact:true})).toHaveAttribute('aria-pressed','true');
      await dialog.getByRole('button',{name:'Exit full screen',exact:true}).click();
      await expect(dialog.getByRole('button',{name:'Full screen'})).toHaveAttribute('aria-pressed','false');
      await expect(dialog.locator('.reader-scroll')).toHaveCSS('scrollbar-gutter','stable');
      await visible(dialog.getByText(weeklyReply,{exact:true}));
    }},
    {state:'argument-highlight',viewportCapture:'mobile',role:'supplier',path:linkTo(against),mockup:mock('argument-highlight'),async check(page){
      await selectPassage(selectedParagraph(page),weeklySelection);
      await visible(reader(page).locator('article[data-passage-content]').getByRole('button',{name:'Comment on selection'}));
    }},
    {state:'argument-reply',viewportCapture:'mobile',role:'supplier',path:linkTo(against),mockup:mock('argument-reply'),async check(page){
      await openDiscussionReplies(reader(page));
      await selectPassage(selectedParagraph(page),weeklySelection);
      await reader(page).locator('article[data-passage-content]').getByRole('button',{name:'Comment on selection'}).click();
      const quote=reader(page).locator('.argument-threads form blockquote');
      await expect(quote).toContainText(weeklySelection);
      await expect(quote.locator('footer')).toHaveText('Taylor Reed · Revision 1');
      await expect(reader(page).getByRole('textbox',{name:'Comment on passage',exact:true})).toBeFocused();
      await quote.click();
    },async after(page){
      await reader(page).getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(reader(page).getByRole('textbox',{name:'Comment on passage',exact:true})).toHaveCount(0);
      await expect(reader(page).getByRole('textbox',{name:'Add a comment',exact:true})).toBeVisible();
      await expect(reader(page).getByRole('heading',{name:'Discussion · 2 comments',exact:true})).toBeFocused();
    }},
    ...proposalDiscussionStates({ path: linkTo(against), reader, mockup: mock }),
    {state:'unauthorized',role:'applicant',path:args,status:404,async check(page){await heading(page,'Page not found');}},
  ],
  moderation:()=>[
    ...proposalArgumentModerationStates({ path: linkTo(capacity), reader: (page) => reader(page, capacity),
      mock, capacity, record, argumentsPath: args, prepareArgumentList }),
    ...proposalThreadModerationStates({ path: linkTo(against), reader, mockup: mock, root, replyText: weeklyReply }),
  ],
  updated:()=>[
    {state:'candidate-v5',role:'supplier',path,mockup:mock('candidate-v5'),async check(page){
      await heading(page,'Deliberation now covers v'+replacement.number);
      await visible(page.getByRole('link',{name:'Read v'+record.version.number+' discussion'}));
      const changes=page.getByRole('region',{name:'Review changes'});
      const affected=changes.locator('.edition-change').filter({has:page.getByRole('heading',{name:'Onboarding commitment',exact:true})});
      await expect(affected.getByRole('link',{name:'Application review time',exact:true}))
        .toHaveAttribute('href','/work/progress/measures/measure_supplier_review_duration');
      await expect(affected).toContainText('≤ 15 business days → ≤ 10 business days');
      await expect(changes.getByRole('link',{name:'Candidate history',exact:true})).toBeVisible();
    }},
    {state:'candidate-v5-delta',role:'supplier',path:path+'?tab=previous',mockup:mock('candidate-v5-delta'),async check(page){
      const comparison=page.getByRole('region',{name:'Review changes'});
      await expect(comparison).toContainText('2 sections affected');
      await expect(comparison.getByText('Earlier · v'+record.version.number,{exact:true})).toHaveCount(2);
      await expect(comparison.getByText('Later · v'+replacement.number,{exact:true})).toHaveCount(2);
      await expect(page.getByRole('navigation',{name:'Comparison base'}).getByRole('link',{name:'Since candidate v'+record.version.number})).toHaveAttribute('aria-current','page');
      await expect(comparison.getByRole('link',{name:'Application review time',exact:true})).toHaveCount(0);
      await expect(comparison.getByRole('link',{name:'Candidate history',exact:true})).toBeVisible();
    }},
    {state:'arguments-v5',role:'supplier',path:proposalDiscussionPath(record.proposal.id,replacement.id),mockup:mock('arguments-v5'),viewportCapture:'mobile',async check(page){
      await heading(page,'Arguments on v'+replacement.number);
      await expect(page.getByRole('heading',{name:against.title})).toHaveCount(0);
      const discussion=await page.getByRole('region',{name:'Arguments'}).boundingBox();
      expect(discussion.y+discussion.height).toBeLessThanOrEqual(page.viewportSize().height);
    }},
    {state:'earlier-arguments-v4',role:'supplier',path:args,mockup:mock('earlier-arguments-v4'),prepareImage:prepareArgumentList,async check(page){
      await heading(page,'Earlier discussion on v'+record.version.number);
      await heading(page,against.title);
      await expect(page.getByText('Argue against',{exact:true})).toHaveCount(0);
      await expect(page.getByRole('list',{name:'Ranked arguments'}).locator('.argument-excerpt').filter({hasText:weeklyOpening})).toHaveText(weeklyOpening);
    }},
    {state:'earlier-argument-reader-v4',role:'supplier',path:`${args}&${new URLSearchParams({argumentId:against.id,argumentRevisionId:against.argumentRevisionId})}`,mockup:mock('earlier-argument-reader-v4'),async check(page){
      await visible(reader(page).getByRole('link',{name:`Return to candidate v${replacement.number}`,exact:true}));
      await expect(reader(page).getByRole('button',{name:/^Upvote/})).toHaveCount(0);
    },async after(page){
      await reader(page).getByRole('link',{name:`Return to candidate v${replacement.number}`,exact:true}).click();
      await expect(page).toHaveURL(proposalDiscussionPath(record.proposal.id,replacement.id));
      await heading(page,`Arguments on v${replacement.number}`);
    }},
  ],
};
const profiles={...retainedAuthors,'supplier-delegate':'Avery Chen','employee-author':'Rowan Diaz','governance-operator':'Jordan Rivera','platfolio-observer':'Taylor Reed','customer-delegate':'Casey Gomez'};
try{
  if (phase==='moderation') sql(`INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at)
    SELECT 'mem_proposal_visual_moderator',workspace_id,'governance-operator',class,'active',source,now()
    FROM memberships WHERE id='mem_fixture_employee';`);
  for(const participant of Object.keys(profiles).filter((id)=>!Object.hasOwn(retainedAuthors,id))){
    showThreeUnread(participant,'doc_supplier_onboarding','ver_supplier_onboarding_3');
  }
  const cases=stage[phase]().map((item)=>item.path.includes('argumentId=')
    ? {...item,viewportCapture:true} : item);
  await withReferenceTime(referenceBallotOpen, () => withProfileNames(profiles,()=>verify({
    slug:'proposal',variant:variant+'-'+phase,cases,desktopChromium:true,partialRaster:false,desktop:[1440,5000],mobileHeight:5000,
  })));
}finally{
  if (phase==='moderation') sql("DELETE FROM memberships WHERE id='mem_proposal_visual_moderator'");
  clearUnreadFixture();
}
