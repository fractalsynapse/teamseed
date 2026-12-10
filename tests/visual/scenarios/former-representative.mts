import { expect, type Browser, type Page } from '@playwright/test';
import { readReference } from '../catalog.mts';
import { sql } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { clearNorthlineCustomer, stageNorthlineCustomer } from './account-membership-fixtures.mts';
import { proposalFixture, session } from './governance-fixture.mts';

let original: string | undefined;

export const formerRepresentative = {
  opensAt: '2026-12-04T14:00:00.000Z',
  votesAt: '2026-12-04T15:20:00.000Z',
  authorityEndedAt: '2026-12-05T16:00:00.000Z',
  closesAt: '2026-12-09T21:00:00.000Z',
  withTime: withReferenceTime,
  async prepareCandidate(browser: Browser, page: Page, operator: Page) {
    const writer = await session(browser, 'employee', page);
    const reviewer = await session(browser, 'operator', operator);
    const edition = await proposalFixture(writer, reviewer, { title: 'Supplier onboarding revision' });
    expect(edition.version.number).toBe(4);
    return { proposalId: edition.proposal.id, candidateVersionId: edition.version.id };
  },
  async viewports() {
    const reference = 'docs/mockups/work/account/membership/representation-changed';
    return Promise.all(['', '-mobile'].map(async (suffix) => {
      const { width, height } = await readReference(reference + suffix + '.png');
      return { width, height };
    }));
  },
  stageCurrentMembership() {
    stageNorthlineCustomer();
    original = Buffer.from(sql(`SELECT jsonb_build_object(
      'employeeDate', (SELECT effective_at FROM memberships WHERE id='mem_fixture_employee'),
      'supplierActivity', (SELECT snapshot FROM platfolio_membership_activity WHERE membership_id='mem_fixture_supplier'))`)).toString('base64');
    sql(`BEGIN;
      UPDATE memberships SET effective_at='2024-03-04T17:00:00Z' WHERE id='mem_fixture_employee';
      UPDATE platfolio_membership_activity SET snapshot=jsonb_set(snapshot,'{level,label}','"Level 2"')
        WHERE membership_id='mem_fixture_supplier';
      COMMIT;`);
    showThreeUnread('employee-author', 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  },
  restoreCurrentMembership() {
    if (original) {
      const recorded = `convert_from(decode('${original}','base64'),'UTF8')::jsonb`;
      sql(`BEGIN;
        UPDATE memberships SET effective_at=((${recorded})->>'employeeDate')::timestamptz WHERE id='mem_fixture_employee';
        UPDATE platfolio_membership_activity SET snapshot=(${recorded})->'supplierActivity' WHERE membership_id='mem_fixture_supplier';
        COMMIT;`);
      original = undefined;
    }
    clearNorthlineCustomer();
    clearUnreadFixture();
  },
};
