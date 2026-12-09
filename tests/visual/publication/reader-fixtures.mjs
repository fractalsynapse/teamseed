import { expect } from '@playwright/test';
import { sql } from '../db.mjs';
import { supplierFixture } from '../../../packages/knowledge/src/fixtures.ts';
import { publicEditionPaths } from '../../../packages/publication/src/editions.ts';
import legacyEditions from '../../../fixtures/fractal-synapse-public-editions.json' with { type: 'json' };
import { assistedSetup, catalogGoals } from './catalog-goals.mjs';
import { clearPublications, seedPublications } from './seed-publications.mjs';

const { workspace } = supplierFixture();
const summary = 'How we review supplier applications, keep applicants informed, and measure review time.';
const bylawsTarget = { kind: 'document', id: 'doc_fractal_synapse_bylaws' };

const bylaws = `## Article I · Purpose

Fractal Synapse exists to build and maintain open software and advance its public benefit objectives. The cooperative uses those objectives to guide its work.

## Article II · Membership

Employees, customers, suppliers, and investors may participate through the applicable membership class. The rules for admission and representation determine how each person or organization participates.

## Article III · Decisions

Eligible members vote under the rule that applies to the decision. The record of each decision identifies the adopted text, if any, and when it takes effect.`;

export function pinReaderFixture(state) {
  const definition = {
    v3: { slug: 'supplier-onboarding', version: 'ver_supplier_onboarding_3', at: '2026-11-10T17:00:00Z', edition: { summary }, target: bylawsTarget },
    v4: { slug: 'supplier-onboarding', version: 'ver_supplier_onboarding_4', at: '2026-12-18T14:00:00Z', edition: { summary } },
    bylaws: { slug: 'bylaws', version: 'ver_fractal_synapse_bylaws_1', at: '2026-11-04T17:00:00Z', edition: {
      summary: 'The cooperative’s rules for membership, representation, and decisions.', bodyMarkdown: bylaws,
    } },
    goal: { slug: catalogGoals[0][0], version: 'ver_reader_self_hosted_deployments_1', at: '2026-11-10T12:00:00Z', edition: {} },
    strategy: { slug: 'guided-self-hosted-deployment', version: 'ver_self_hosted_deployment_1', at: '2026-11-10T12:00:00Z', edition: {
      summary: 'Give pilot teams a deployment checklist and a step to verify that they control the infrastructure.',
      bodyMarkdown: [
        '## Approach\n\nUse the checklist in a pilot. Give each team a clear way to verify that the deployment runs in its own infrastructure account.',
        '## Measurable outcome\n\nAt least 80% of pilot teams that start the guided setup complete a verified deployment within 14 days.',
        '## How we measure it\n\nDivide teams with a verified deployment within 14 days by all pilot teams that start the guided setup. Review the result monthly.',
      ].join('\n\n'),
    } },
    decision: { slug: 'supplier-onboarding-v4-decision', version: null, at: '2026-12-18T14:00:00Z', edition: {
      summary: 'The adoption decision for the Supplier onboarding strategy.', bodyMarkdown: [
        '## Outcome\n\nFractal Synapse adopted Supplier onboarding version 4 on December 15, 2026.',
        '## Effective date\n\nThe adopted strategy took effect on December 18, 2026 at 9:00 a.m. Eastern Time.',
      ].join('\n\n'),
    } },
  }[state];
  if (!definition) throw new Error(`Unknown public reader fixture: ${state}`);
  const { slug, version, at, edition, target } = definition;
  const snapshot = sql(`WITH pinned AS (UPDATE publications SET created_at = '${at}', payload = payload || jsonb_build_object(
      'edition', (payload->'edition') || $edition$${JSON.stringify(edition)}$edition$::jsonb
      ${target ? `, 'targets', (payload->'targets') || $targets$${JSON.stringify([target])}$targets$::jsonb` : ''}
    ) WHERE workspace_id = '${workspace}' AND slug = '${slug}'
      AND version_id IS NOT DISTINCT FROM ${version === null ? 'NULL' : `'${version}'`} RETURNING id) SELECT id FROM pinned;`);
  expect(snapshot.trim()).toMatch(/^publication_[0-9a-f-]+$/);
}

export async function withSupportingBooks(goal, check) {
  const scopedGoals = catalogGoals.slice(1).map(([slug, title, objectiveIndex]) => {
    const { versionId } = legacyEditions.objectives[objectiveIndex];
    return { slug, title, documentType: 'goal', parent: { kind: 'document', id: versionId, versionId } };
  });
  const books = [...scopedGoals, { slug: 'assisted-pilot-setup', title: assistedSetup, documentType: 'strategy', parent: goal }];
  const rows = books.map(({ slug, title, documentType, parent }) => {
    const id = `visual_reader_${slug.replaceAll('-', '_')}`;
    const versionId = `ver_${id}_1`;
    const source = { kind: 'document', documentId: `doc_${id}`, versionId };
    const edition = { kind: 'document', slug, title, summary: title, versionId, editionNumber: 1, documentType,
      ...publicEditionPaths(slug, versionId), bodyMarkdown: `## ${title}`,
      ...(documentType === 'goal' && { successCriterion: 'Record verified progress at the end of the pilot.' }) };
    return { id, slug, source_id: source.documentId, version_id: versionId, payload: { source, edition, parent, targets: [] } };
  });
  seedPublications(rows);
  try {
    await check();
  } finally {
    clearPublications(rows);
  }
}

export async function withEarlierOwnershipEdition(check) {
  const { slug, title, versionId: documentId } = legacyEditions.objectives[0];
  const versions = [
    { versionId: documentId, editionNumber: 1, publishedAt: '2026-10-06T16:00:00Z',
      work: 'This objective guides us toward open software people can run and maintain on infrastructure they control. Cooperative membership gives people who rely on the software a voice in how we develop it.' },
    { versionId: 'ver_individual_ownership_2', editionNumber: 2, publishedAt: '2026-11-19T17:00:00Z',
      work: 'Platfolio is designed around teams running software in their own infrastructure accounts. At Fractal Synapse, cooperative governance gives eligible members a voice in the organization behind the technology.' },
  ];
  const entries = versions.map(({ versionId, editionNumber, publishedAt, work }) => ({
    id: `publication_visual_ownership_${editionNumber}`,
    version_id: versionId,
    published_at: publishedAt,
    payload: {
      source: { kind: 'document', documentId, versionId },
      edition: {
        kind: 'document', slug, versionId, editionNumber, documentType: 'objective', title,
        summary: 'Decentralize computing and promote individual ownership of hardware, software systems, and technology organizations themselves.',
        ...publicEditionPaths(slug, versionId),
        bodyMarkdown: `## Why it matters\n\nPeople should be able to decide where their software runs, who controls their systems, and how the organizations behind them are governed.\n\n## What it means for our work\n\n${work}`,
      },
      targets: [],
    },
  }));
  const ids = entries.map(({ id }) => `'${id}'`).join(', ');
  sql(`BEGIN;
    CREATE TEMP TABLE ownership_fixture ON COMMIT DROP AS
      SELECT * FROM jsonb_to_recordset($fixture$${JSON.stringify(entries)}$fixture$::jsonb)
        AS entry(id text, version_id text, published_at timestamptz, payload jsonb);
    INSERT INTO publication_series (workspace_id, slug, source_kind, source_id)
      VALUES ('${workspace}', '${slug}', 'document', '${documentId}');
    INSERT INTO publication_previews (id, workspace_id, creator_id, preview, expires_at)
      SELECT id, '${workspace}', 'visual-fixture', '{}'::jsonb, now() FROM ownership_fixture;
    INSERT INTO publications (id, workspace_id, slug, version_id, preview_id, payload, created_at)
      SELECT id, '${workspace}', '${slug}', version_id, id, payload, published_at FROM ownership_fixture ORDER BY published_at;
    UPDATE publications SET payload = jsonb_set(payload, '{parent,versionId}', '"ver_individual_ownership_2"')
      WHERE workspace_id = '${workspace}' AND slug = 'pilot-self-hosted-deployments'
        AND payload #>> '{parent,versionId}' = '${documentId}';
    COMMIT;`);
  try {
    await check();
  } finally {
    sql(`BEGIN;
      UPDATE publications SET payload = jsonb_set(payload, '{parent,versionId}', '"${documentId}"')
        WHERE workspace_id = '${workspace}' AND slug = 'pilot-self-hosted-deployments'
          AND payload #>> '{parent,versionId}' = 'ver_individual_ownership_2';
      DELETE FROM publications WHERE workspace_id = '${workspace}' AND id IN (${ids});
      DELETE FROM publication_previews WHERE workspace_id = '${workspace}' AND id IN (${ids});
      DELETE FROM publication_series WHERE workspace_id = '${workspace}' AND slug = '${slug}' AND source_id = '${documentId}';
      COMMIT;`);
  }
}
