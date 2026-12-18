import { artifacts } from '../session.mts';
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { withReferenceTime } from '../reference-time.mts';
import { session, ballotFixture, openBallotFor, proposalFixture } from './governance-fixture.mts';
import { referenceBallotOpen, referenceClose } from './governance-overview-fixture.mts';

const write = (file, data) => writeFile(new URL(file, artifacts('./')), JSON.stringify(data, null, 2));
const browser = await chromium.launch();
await withReferenceTime(referenceBallotOpen, async () => {
  const operator = await session(browser, 'operator');
  const supplier = await session(browser, 'supplier');
  const employee = await session(browser, 'employee');
  const active = await operator.read('listBallots', {}, new URLSearchParams({limit:'100'}));
  let ballot = await openBallotFor(operator);
  const reviewed = JSON.parse(await readFile(artifacts('proposal-review-fixtures-approved-014.json'), 'utf8'));
  const { pinned } = reviewed;
  for (const item of active.items.filter((item) => ['open','scheduled'].includes(item.state) && item.id !== ballot?.id && item.id !== pinned.id)) {
    await operator.write('cancelBallot', {candidateVersionId:item.candidateVersionId,reason:'Finish an earlier scenario before checking the ballot list.'}, {ballotId:item.id});
  }

  for (const item of active.items.filter(item=>item.state==='closed')) {
    await operator.write('finalizeBallot',{candidateVersionId:item.candidateVersionId,policyVersionId:item.policyVersionId},{ballotId:item.id});
  }
  if (!ballot) ballot = await ballotFixture(operator, await proposalFixture(employee, operator, { title: 'Supplier onboarding review' }),
    referenceClose, referenceBallotOpen);
  const detail = await supplier.read('getBallot', {ballotId:ballot.id});
  const existing = detail.slots.find((slot) => slot.receiptId);
  const capacity = detail.slots.find((slot) => slot.state === 'eligible' && slot.class === 'supplier');
  expect(existing || capacity).toBeTruthy();
  const receipt = existing
    ? await supplier.read('getVoteReceipt', {ballotId:ballot.id,receiptId:existing.receiptId})
    : await supplier.write('castVote',{candidateVersionId:ballot.candidateVersionId,participationId:capacity.id,choice:'approve'},{ballotId:ballot.id});
  await write('governance-state.json', {current:{ballot,version:detail.candidate},receiptPath:receipt.path});

  await write('proposal-review-fixtures.json', { pinned });
}).finally(() => browser.close());
