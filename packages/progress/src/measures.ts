import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { requireActiveGrant, selectRecordAuthority, type GrantAuthority } from '../../access/src/agent-grants.ts';
import { documentChoice, namedChoices, type ChoiceQuery } from '../../access/src/named-choices.ts';
import { invalid, membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { bookTitle, type BookSnapshot } from '../../knowledge/src/books.ts';
import { compareTarget, type ComparisonStatus, type TargetComparison } from './measure-target.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { observationOrder, projectObservation, type Observation, type ObservationRow } from './observations.ts';
import { admittedVersions, hasProgressAccess, progressBooks, progressStrategy, readMeasure, type MeasureRow } from './records.ts';

type MeasureInput = { title: string; unit: string; reportingSourceLabel?: string; measurementInstructions?: string };
export type Measure = {
  title: string; unit: string; reportingSourceLabel: string | null; measurementInstructions: string | null;
  kind: 'measure'; id: string; strategyId: string; strategyTitle: string; target: string | null;
  targetComparison: TargetComparison | null; comparisonStatus: ComparisonStatus;
  strategyVersionId: string | null; latestObservation: Observation | null; path: string;
  registeredVia: OperationChannel | null;
};

function projectMeasure(measure: MeasureRow, books: BookSnapshot, latestObservation: Observation | null = null): Measure {
  const edition = books.effective(measure.document_id);
  const target = edition?.content.measureTargets.find(({ measureId }) => measureId === measure.id);
  function comparisonStatus(): ComparisonStatus {
    if (!target) return 'awaiting_target';
    if (!latestObservation) return 'awaiting_observation';
    if (!target.comparison || latestObservation.unit !== measure.unit) return 'comparison_unavailable';
    return compareTarget(latestObservation.value, target.target, target.comparison);
  }
  return { kind: 'measure', id: measure.id, strategyId: measure.document_id, title: measure.title, unit: measure.unit,
    strategyTitle: bookTitle(books, books.book(measure.document_id)), reportingSourceLabel: measure.reporting_source_label,
    measurementInstructions: measure.measurement_instructions, registeredVia: measure.registered_via,
    target: target?.target ?? null, targetComparison: target?.comparison ?? null, comparisonStatus: comparisonStatus(),
    strategyVersionId: edition?.id ?? null, latestObservation, path: sitePath('measure', { measureId: measure.id }) };
}

async function projectMeasures(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, measures: MeasureRow[], books: BookSnapshot) {
  if (!measures.length) return [];
  const versions = [...new Set(measures.flatMap((measure) => admittedVersions(books, measure.document_id)))];
  const { rows } = await db.query<ObservationRow>(`SELECT latest.* FROM unnest($1::text[]) AS wanted(id)
    JOIN LATERAL (SELECT o.* FROM strategy_observations o WHERE o.measure_id = wanted.id AND o.strategy_version_id = ANY($2::text[])
    ORDER BY ${observationOrder} LIMIT 1) latest ON true`, [measures.map(({ id }) => id), versions]);
  const latest = new Map(await Promise.all(rows.map(async (row) => [row.measure_id, await projectObservation(publishing, db, actor, row)] as const)));
  return measures.map((measure) => projectMeasure(measure, books, latest.get(measure.id)));
}

export async function getMeasure(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, measureId: string, at = new Date()) {
  const { measure, books } = await readMeasure(publishing, db, actor, measureId, 'progress:read', at);
  const [projected] = await projectMeasures(publishing, db, actor, [measure], books);
  return projected;
}

function visibleStrategies(books: BookSnapshot, actor: Principal) {
  return [...books.books.values()].filter((book) => book.document_type === 'strategy' && hasProgressAccess(actor, book, 'progress:read'));
}

export async function listMeasureStrategyOptions(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, input: ChoiceQuery & { strategyId?: string }, at = new Date()) {
  return namedChoices(publishing.workspaces, db, actor, input, ['measure-strategies'], input.strategyId, async () => {
    const books = await progressBooks(publishing, db, actor, 'progress:read', at);
    const strategies = input.strategyId ? [progressStrategy(books, actor, input.strategyId, 'progress:read')] : visibleStrategies(books, actor);
    return strategies.map((strategy) => documentChoice(strategy.id, bookTitle(books, strategy)));
  });
}

export async function listMeasures(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, input: PageInput & { strategyId?: string; needsReview?: boolean }, at = new Date()) {
  const books = await progressBooks(publishing, db, actor, 'progress:read', at);
  const visible = input.strategyId
    ? [progressStrategy(books, actor, input.strategyId, 'progress:read').id]
    : visibleStrategies(books, actor).map(({ id }) => id);
  const needsReview = input.needsReview === true;
  return membershipPage(db, actor, input, ['measures', input.strategyId ?? null, visible, needsReview], async (after, limit) => {
    const matches: Measure[] = [];
    const batchSize = needsReview ? Math.max(limit, 100) : limit;
    while (matches.length < limit) {
      const { rows } = await db.query<MeasureRow>(`SELECT * FROM strategy_measures
        WHERE document_id = ANY($1::text[]) AND id COLLATE "C" > $2 ORDER BY id COLLATE "C" LIMIT $3`, [visible, after, batchSize]);
      const projected = await projectMeasures(publishing, db, actor, rows, books);
      matches.push(...(needsReview ? projected.filter(({ comparisonStatus }) => comparisonStatus !== 'within_target') : projected));
      if (rows.length < batchSize) break;
      after = rows[rows.length - 1].id;
    }
    return matches.slice(0, limit);
  });
}

export function createMeasure(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'sponsoredGrants'>, pool: Pool, actor: Principal, strategyId: string, input: MeasureInput, key: string, at = new Date(), channel: OperationChannel | null = null) {
  const title = input.title.trim();
  const unit = input.unit.trim();
  const reportingSourceLabel = input.reportingSourceLabel?.trim();
  const measurementInstructions = input.measurementInstructions?.replace(/\r\n?/g, '\n').trim();
  if (!title || !unit) throw invalid('Enter a measure name and unit.');
  if (reportingSourceLabel === '') throw invalid('Enter a reporting source label or leave it out.');
  if (measurementInstructions === '') throw invalid('Enter measurement instructions or leave them out.');
  let grant: GrantAuthority | undefined;
  return commitIntent<Measure>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createMeasure', targetId: strategyId,
    normalizedInput: {
      title, unit, ...(reportingSourceLabel && { reportingSourceLabel }), ...(measurementInstructions && { measurementInstructions }),
    },
    idempotencyKey: key,
  }, {
    async authorize(transaction, replay) {
      const book = progressStrategy(await progressBooks(publishing, transaction, actor, 'progress:manage', at), actor, strategyId, 'progress:manage');
      const recordedSponsor = replay && actor.kind === 'agent'
        ? (await transaction.query<{ sponsor_id: string | null }>('SELECT sponsor_id FROM strategy_measures WHERE id = $1 AND document_id = $2',
          [replay.id, strategyId])).rows[0]?.sponsor_id ?? null : undefined;
      grant = selectRecordAuthority(actor, 'progress:manage', book.id, book.team_id, book.visibility, recordedSponsor);
      if (actor.kind === 'agent' && !grant) throw unavailableRecord();
      await requireActiveGrant(publishing, transaction, actor, grant);
    },
    async replay(transaction, result) {
      // Older receipts lack these projections. Preserve their point-in-time target and observation values.
      const receipt = { ...result, measurementInstructions: result.measurementInstructions ?? null, registeredVia: result.registeredVia ?? null };
      if (result.strategyTitle !== undefined) return receipt;
      const books = await progressBooks(publishing, transaction, actor, 'progress:manage', at);
      const book = books.book(strategyId);
      const original = result.strategyVersionId ? books.exact(strategyId, result.strategyVersionId) : null;
      return { ...receipt, strategyTitle: original?.content.title ?? book.title, reportingSourceLabel: null,
        targetComparison: null, comparisonStatus: result.target === null ? 'awaiting_target' : 'awaiting_observation' };
    },
    async execute(transaction) {
      const { rows: [measure] } = await transaction.query<MeasureRow>(`INSERT INTO strategy_measures
        (id, document_id, title, unit, actor_id, sponsor_id, grant_id, reporting_source_label, measurement_instructions, registered_via)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [`measure_${randomUUID()}`, strategyId, title, unit, actor.id, grant?.sponsorId ?? null, grant?.id ?? null,
        reportingSourceLabel ?? null, measurementInstructions ?? null, channel]);
      return projectMeasure(measure, await progressBooks(publishing, transaction, actor, 'progress:manage', at));
    },
    workEvent: (measure) => ({ event: 'measure.registered', documentId: strategyId, sponsorId: grant?.sponsorId,
      target: { kind: 'measure', id: measure.id, versionId: measure.strategyVersionId }, result: 'registered' }),
  });
}
