import { artifacts } from '../session.mts';
import { chromium, expect } from '@playwright/test';
import { readFile, copyFile, writeFile } from 'node:fs/promises';
import { session } from './governance-fixture.mts';

const read = async (name) => JSON.parse(await readFile(new URL(name, artifacts('./')), 'utf8'));
const write = async (name, data) => writeFile(new URL(name, artifacts('./')), JSON.stringify(data, null, 2));
export async function bridge() {
  const { voting: current } = await read('proposal-fixtures-approved-014-' + process.env.TEAMSEED_AUDIT_PROJECT + '.json');
  const browser = await chromium.launch();
  try {
    const supplier = await session(browser, 'supplier');
    const detail = await supplier.read('getBallot', { ballotId: current.ballot.id });
    const receiptId = detail.slots.find((slot) => slot.receiptId)?.receiptId;
    expect(receiptId).toBeTruthy();
    const receipt = await supplier.read('getVoteReceipt', { ballotId: current.ballot.id, receiptId });
    await write('governance-state.json', { current, receiptPath: receipt.path });
  } finally {
    await browser.close();
  }
  await copyFile(new URL('proposal-review-fixtures-approved-014.json', artifacts('./')), new URL('proposal-review-fixtures.json', artifacts('./')));
  await copyFile(new URL('ballot-page-fixtures-approved-014.json', artifacts('./')), new URL('ballot-page-fixtures.json', artifacts('./')));
}
