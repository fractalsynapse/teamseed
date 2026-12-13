import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identifyResume, resolveResume, safeResume } from '../src/return-paths.ts';

test('browser return paths resolve only approved route parameters and local filter URLs', () => {
  const exact = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
  const origin = new URL('http://127.0.0.1:4321');
  const match = identifyResume(exact);
  assert.ok(match);
  assert.equal(resolveResume(match.routeId, match.params), exact);
  assert.equal(resolveResume(match.routeId, { ...match.params, extra: 'other' }), undefined);
  assert.equal(safeResume(`${exact}?tab=changes`, origin), `${exact}?tab=changes`);
  assert.equal(safeResume('/work/admin/memberships?view=invitations', origin), '/work/admin/memberships?view=invitations');
  assert.equal(safeResume('/work/admin/chambers/growers?view=admissions', origin), '/work/admin/chambers/growers?view=admissions');
  assert.equal(safeResume('/work/admin/chambers/growers?view=unexpected', origin), '/work');
  assert.equal(safeResume('/work/admin/memberships?class=investor&state=pending', origin), '/work/admin/memberships?class=investor&state=pending');
  assert.equal(safeResume('/work/knowledge?view=invitations', origin), '/work');
  const publication = '/work/admin/publications?kind=document&documentId=doc_supplier&versionId=ver_exact&slug=reviewed-address';
  assert.equal(safeResume(publication, origin), publication);
  assert.equal(safeResume('/work/knowledge?slug=reviewed-address', origin), '/work');
  const authority = '/work/admin/authority?participantId=supplier-delegate&cursor=next-page';
  assert.equal(safeResume(authority, origin), authority);
  assert.equal(safeResume('/work/knowledge?participantId=supplier-delegate', origin), '/work');
  const policySandbox = '/work/admin/policies?test=1';
  assert.equal(safeResume(policySandbox, origin), policySandbox);
  assert.equal(safeResume('/work/knowledge?test=1', origin), '/work');
  const representation = '/work/admin/memberships/mem_northline?representation=updated&representationId=repr_exact';
  assert.equal(safeResume(representation, origin), representation);
  assert.equal(safeResume('/work/account?representationId=repr_exact', origin), '/work');
  const discussion = '/work/governance/proposals/proposal_supplier?tab=arguments&candidateVersionId=version_supplier&cursor=next-page';
  assert.equal(safeResume(discussion, origin), discussion);
  assert.equal(safeResume('/work/knowledge?candidateVersionId=version_supplier', origin), '/work');
  const observation = '/work/progress/measures/measure_supplier_review_duration?observationId=obs_exact';
  assert.equal(safeResume(observation, origin), observation);
  assert.equal(safeResume('/work/knowledge?observationId=obs_exact', origin), '/work');
  const foundingDraft = '/setup?step=bylaws&view=read&draft=founding_draft_current#clause_example';
  assert.equal(safeResume(foundingDraft, origin), foundingDraft);
  assert.equal(safeResume('/setup?step=review&redirect=https://example.invalid', origin), '/work');
  for (const candidate of ['//example.invalid/work', '//%', '/\\example.invalid/work', '/work?continue=//example.invalid', '/work#section']) {
    assert.equal(safeResume(candidate, origin), '/work');
  }
});

test('membership outcome continuations preserve both exact IDs on the Membership page', () => {
  const origin = new URL('http://127.0.0.1:4321');
  const membership = '/work/account/membership';
  const pair = 'membershipId=mem_delivery_northline&outcomeId=outcome_exact';
  assert.equal(safeResume(`${membership}?${pair}`, origin), `${membership}?${pair}`);
  for (const candidate of [`/work/account?${pair}`, `${membership}?membershipId=only`, `${membership}?outcomeId=only`,
    `${membership}?${pair}&outcomeId=duplicate`, `${membership}?membershipId=mem_x&outcomeId=a%2Fb`]) {
    assert.equal(safeResume(candidate, origin), '/work');
  }
});
