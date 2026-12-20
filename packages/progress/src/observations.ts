import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { requireActiveGrant, selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { invalid, membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { filterEvidence, type Evidence } from '../../governance/src/argument-records.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { admittedVersions, readMeasure } from './records.ts';

import { compareTarget, type TargetComparison, type TargetResult } from './measure-target.ts';

type ObservationInput = { value: string; observedAt: string; evidence: Evidence[] };
export type Observation = ObservationInput & {
  id: string; measureId: string; recordedAt: string; actorId: string;
  strategyVersionId: string; targetAtObservation: string; unit: string;
  reportingSourceLabelAtObservation: string | null; targetComparisonAtObservation: TargetComparison | null;
  targetResultAtObservation: TargetResult | null; recordedVia: OperationChannel | null;
};
export type ObservationRow = {
  id: string; measure_id: string; value: string; observed_at_utc: string; recorded_at: Date; actor_id: string;
  evidence: Evidence[]; strategy_version_id: string; target_at_observation: string; unit: string;
  reporting_source_label_at_observation: string | null; target_comparison_at_observation: TargetComparison | null;
  target_result_at_observation: TargetResult | null; recorded_via: OperationChannel | null;
};

// At equal PostgreSQL timestamps, compare the complete UTC fraction before breaking ties by receipt time.
export const observationOrder = 'o.observed_at DESC, o.observed_at_utc COLLATE "C" DESC, o.recorded_at DESC, o.id COLLATE "C" DESC';

export async function projectObservation(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, row: ObservationRow): Promise<Observation> {
  return { id: row.id, measureId: row.measure_id, value: row.value, observedAt: `${row.observed_at_utc}Z`,
    recordedAt: row.recorded_at.toISOString(), actorId: row.actor_id, evidence: await filterEvidence(publishing, db, actor, row.evidence),
    strategyVersionId: row.strategy_version_id, targetAtObservation: row.target_at_observation, unit: row.unit,
    reportingSourceLabelAtObservation: row.reporting_source_label_at_observation,
    targetComparisonAtObservation: row.target_comparison_at_observation, targetResultAtObservation: row.target_result_at_observation,
    recordedVia: row.recorded_via };
}

export async function getObservation(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, measureId: string, id: string, at = new Date()) {
  const { measure, books } = await readMeasure(publishing, db, actor, measureId, 'progress:read', at);
  const { rows: [row] } = await db.query<ObservationRow>(`SELECT * FROM strategy_observations
    WHERE measure_id = $1 AND id = $2 AND strategy_version_id = ANY($3::text[])`, [measureId, id, admittedVersions(books, measure.document_id)]);
  if (!row) throw unavailableRecord();
  return projectObservation(publishing, db, actor, row);
}

export async function listObservations(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, measureId: string, page: PageInput, at = new Date()) {
  const { measure, books } = await readMeasure(publishing, db, actor, measureId, 'progress:read', at);
  const versions = admittedVersions(books, measure.document_id);
  return membershipPage(db, actor, page, ['measure-observations', measureId], async (after, limit) => {
    const { rows } = await db.query<ObservationRow>(`SELECT o.* FROM strategy_observations o
      LEFT JOIN strategy_observations previous ON previous.measure_id = $1 AND previous.id = $2
      WHERE o.measure_id = $1 AND o.strategy_version_id = ANY($3::text[])
      AND (previous.id IS NULL OR (o.observed_at, o.observed_at_utc COLLATE "C", o.recorded_at, o.id COLLATE "C")
        < (previous.observed_at, previous.observed_at_utc COLLATE "C", previous.recorded_at, previous.id COLLATE "C"))
      ORDER BY ${observationOrder} LIMIT $4`, [measureId, after, versions, limit]);
    return Promise.all(rows.map((row) => projectObservation(publishing, db, actor, row)));
  });
}

export function recordObservation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'sponsoredGrants'>, pool: Pool, actor: Principal, measureId: string, input: ObservationInput, key: string,
  at = new Date(), recordedVia: OperationChannel | null = null) {
  // Parse only the millisecond prefix with Date. Keep the remaining digits as text.
  const precise = /^(.+?\.\d{3})(\d+)Z$/.exec(input.observedAt);
  const observedAt = new Date(precise ? `${precise[1]}Z` : input.observedAt);
  if (!Number.isFinite(observedAt.valueOf()) || observedAt > at) throw invalid('The observed date must be at or before the reporting time.');
  const tail = (precise?.[2] ?? '').replace(/0+$/, '');
  if (tail && observedAt.getTime() === at.getTime()) throw invalid('The observed date must be at or before the reporting time.');
  const milliseconds = observedAt.toISOString().slice(0, -1);
  const observedUtc = milliseconds + tail;
  // Adoption times in PostgreSQL resolve to microseconds. Truncation avoids rounding across an adoption boundary.
  const cutoff = `${milliseconds}${tail.slice(0, 3)}Z`;
  return commitIntent<Observation>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordObservation', targetId: measureId,
    normalizedInput: { ...input, observedAt: `${observedUtc}Z` }, idempotencyKey: key,
  }, {
    async authorize(transaction, replay) {
      const { book, books } = await readMeasure(publishing, transaction, actor, measureId, 'progress:update', observedAt, cutoff);
      const recordedSponsor = replay && actor.grants
        ? (await transaction.query<{ sponsor_id: string | null }>('SELECT sponsor_id FROM strategy_observations WHERE id = $1 AND measure_id = $2',
          [replay.id, measureId])).rows[0]?.sponsor_id ?? null : undefined;
      const grant = selectRecordAuthority(actor, 'progress:update', book.id, book.team_id, book.visibility, recordedSponsor);
      await requireActiveGrant(publishing, transaction, actor, grant);
      if (replay && !books.exact(book.id, replay.strategyVersionId)) throw unavailableRecord();
      const visible = await filterEvidence(publishing, transaction, actor, input.evidence);
      if (visible.length !== input.evidence.length) throw unavailableRecord();
    },
    async replay(transaction, result) {
      const { rows: [row] } = await transaction.query<ObservationRow>('SELECT * FROM strategy_observations WHERE measure_id = $1 AND id = $2', [measureId, result.id]);
      if (!row) throw unavailableRecord();
      return projectObservation(publishing, transaction, actor, row);
    },
    async execute(transaction) {
      // Serialize the historical edition lookup with the strategy's adoption transaction.
      const { rows: [targetDocument] } = await transaction.query<{ document_id: string }>(
        'SELECT document_id FROM strategy_measures WHERE id = $1', [measureId]);
      if (!targetDocument || !await publishing.versions.shareWorkspaceDocument(transaction, actor.workspaceId, targetDocument.document_id)) {
        throw unavailableRecord();
      }
      const { measure, books, book } = await readMeasure(publishing, transaction, actor, measureId, 'progress:update', observedAt, cutoff);
      const grant = selectRecordAuthority(actor, 'progress:update', book.id, book.team_id, book.visibility);
      const edition = books.effective(book.id);
      const target = edition?.content.measureTargets.find(({ measureId: id }) => id === measureId);
      if (!edition || target === undefined) throw invalid('The strategy edition in force on the observed date has no target for this measure.');
      const { rows: [row] } = await transaction.query<ObservationRow>(`INSERT INTO strategy_observations
        (id, measure_id, document_id, strategy_version_id, value, target_at_observation, unit, observed_at, observed_at_utc, recorded_at,
          actor_id, sponsor_id, grant_id, evidence, reporting_source_label_at_observation, target_comparison_at_observation,
          target_result_at_observation, recorded_via)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [`obs_${randomUUID()}`, measureId, book.id, edition.id, input.value, target.target, measure.unit, cutoff, observedUtc, at, actor.id,
        grant?.sponsorId ?? null, grant?.id ?? null, JSON.stringify(input.evidence), measure.reporting_source_label, target.comparison ?? null,
        target.comparison ? compareTarget(input.value, target.target, target.comparison) : null, recordedVia]);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'observation.recorded', documentId: book.id,
        sponsorId: grant?.sponsorId, target: { kind: 'observation', id: row.id, versionId: edition.id }, result: 'recorded' });
      return projectObservation(publishing, transaction, actor, row);
    },
  });
}
