import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { invalid, membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { sitePath } from '../../contracts/src/site.ts';
import type { BookSnapshot } from '../../knowledge/src/books.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { projectObservation, type Observation, type ObservationRow } from './observations.ts';
import { admittedVersions, progressBooks, progressStrategy, readMeasure, type MeasureRow } from './records.ts';

type MeasureInput = { title: string; unit: string };
export type Measure = MeasureInput & {
  kind: 'measure'; id: string; strategyId: string; target: string | null;
  strategyVersionId: string | null; latestObservation: Observation | null; path: string;
};

function projectMeasure(measure: MeasureRow, books: BookSnapshot, latestObservation: Observation | null = null): Measure {
  const edition = books.effective(measure.document_id);
  return { kind: 'measure', id: measure.id, strategyId: measure.document_id, title: measure.title, unit: measure.unit,
    target: edition?.content.measureTargets.find(({ measureId }) => measureId === measure.id)?.target ?? null,
    strategyVersionId: edition?.id ?? null, latestObservation, path: sitePath('measure', { measureId: measure.id }) };
}

async function projectMeasures(db: Executor, actor: Principal, measures: MeasureRow[], books: BookSnapshot) {
  if (!measures.length) return [];
  const versions = [...new Set(measures.flatMap((measure) => admittedVersions(books, measure.document_id)))];
  const { rows } = await db.query<ObservationRow>(`SELECT latest.* FROM unnest($1::text[]) AS wanted(id)
    JOIN LATERAL (SELECT * FROM strategy_observations WHERE measure_id = wanted.id AND strategy_version_id = ANY($2::text[])
    ORDER BY observed_at DESC, recorded_at DESC, id COLLATE "C" DESC LIMIT 1) latest ON true`, [measures.map(({ id }) => id), versions]);
  const latest = new Map(await Promise.all(rows.map(async (row) => [row.measure_id, await projectObservation(db, actor, row)] as const)));
  return measures.map((measure) => projectMeasure(measure, books, latest.get(measure.id)));
}

export async function getMeasure(db: Executor, actor: Principal, measureId: string, at = new Date()) {
  const { measure, books } = await readMeasure(db, actor, measureId, 'progress:read', at);
  const [projected] = await projectMeasures(db, actor, [measure], books);
  return projected;
}

export async function listMeasures(db: Executor, actor: Principal, input: PageInput & { strategyId?: string }, at = new Date()) {
  const books = await progressBooks(db, actor, 'progress:read', at);
  const visible = input.strategyId
    ? [progressStrategy(books, actor, input.strategyId, 'progress:read').id]
    : [...books.books.values()].filter((book) => book.document_type === 'strategy'
      && scopedCapability(actor, 'progress:read', book.team_id)).map(({ id }) => id);
  return membershipPage(db, actor, input, ['measures', input.strategyId ?? null, visible], async (after, limit) => {
    const { rows } = await db.query<MeasureRow>(`SELECT * FROM strategy_measures
      WHERE document_id = ANY($1::text[]) AND id COLLATE "C" > $2 ORDER BY id COLLATE "C" LIMIT $3`, [visible, after, limit]);
    return projectMeasures(db, actor, rows, books);
  });
}

export function createMeasure(pool: Pool, actor: Principal, strategyId: string, input: MeasureInput, key: string, at = new Date()) {
  const title = input.title.trim();
  const unit = input.unit.trim();
  if (!title || !unit) throw invalid('Enter a measure name and unit.');
  return commitIntent<Measure>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createMeasure', targetId: strategyId,
    normalizedInput: { title, unit }, idempotencyKey: key,
  }, {
    async authorize(transaction) {
      if (actor.kind !== 'human') throw unavailableRecord();
      progressStrategy(await progressBooks(transaction, actor, 'progress:manage', at), actor, strategyId, 'progress:manage');
    },
    async execute(transaction) {
      const { rows: [measure] } = await transaction.query<MeasureRow>(`INSERT INTO strategy_measures (id, document_id, title, unit)
        VALUES ($1,$2,$3,$4) RETURNING *`, [`measure_${randomUUID()}`, strategyId, title, unit]);
      return projectMeasure(measure, await progressBooks(transaction, actor, 'progress:manage', at));
    },
  });
}
