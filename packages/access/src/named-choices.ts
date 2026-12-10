import { digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { scopedPageCursor, type Executor, type PageInput } from './membership/records.ts';
import type { Principal } from './principal.ts';

export type ChoiceQuery = PageInput & { q?: string };
type Choice<T> = { id: string; name: string; item: T; group?: string };

export async function namedChoices<T>(db: Executor, actor: Principal, query: ChoiceQuery, scope: unknown[],
  exactId: string | undefined, load: () => Promise<Choice<T>[]>, { emptyExact = false } = {}) {
  if (exactId !== undefined && (query.q !== undefined || query.cursor !== undefined || query.limit !== undefined)) {
    throw new OperationProblem(400, 'invalid_request', 'Use a name search or an exact ID.');
  }
  const search = query.q?.trim().normalize('NFC');
  if (search === '') throw new OperationProblem(400, 'invalid_request', 'Enter a name to search.');
  const choices = new Map((await load()).map((choice) => [choice.id, choice]));
  if (exactId !== undefined) {
    const choice = choices.get(exactId);
    if (!choice && emptyExact) return { items: [], nextCursor: null };
    if (!choice) throw unavailableRecord();
    return { items: [choice.item], nextCursor: null };
  }

  // PostgreSQL 18 supplies Unicode case folding and UTF-8 byte ordering for the normalized sort keys.
  const { rows: [normalized] } = await db.query<{ q: string }>(`SELECT casefold($1::text COLLATE pg_catalog.pg_unicode_fast) AS q`, [search ?? '']);
  const { cursor, limit } = await scopedPageCursor<{ id: string; name: string; group?: string }>(db, actor, query,
    ['named-choices', ...scope, normalized.q, digestJson([...choices.values()].map(({ id, name, group }) =>
      group === undefined ? [id, name] : [id, name, group]).sort())]);
  const after = query.cursor ? cursor.decode(query.cursor) : null;
  const { rows } = await db.query<{ id: string; name: string; group: string }>(`
    WITH names AS (
      SELECT id, casefold(normalize(name, NFC) COLLATE pg_catalog.pg_unicode_fast) COLLATE "C" AS name,
        sort_group COLLATE "C" AS "group"
      FROM unnest($1::text[], $2::text[], $7::text[]) AS choice(id, name, sort_group)
    )
    SELECT id, name, "group" FROM names
    WHERE ($3 = '' OR strpos(name, $3::text COLLATE "C") > 0)
      AND ($4::text IS NULL OR ("group", name, id COLLATE "C") > ($8, $4, $5))
    ORDER BY "group", name, id COLLATE "C" LIMIT $6`,
  [[...choices.keys()], [...choices.values()].map(({ name }) => name), normalized.q, after?.name ?? null, after?.id ?? null, limit + 1,
    [...choices.values()].map(({ group }) => group ?? ''), after?.group ?? '']);
  const visible = rows.slice(0, limit);
  return { items: visible.map(({ id }) => choices.get(id)!.item),
    nextCursor: rows.length > limit ? cursor.encode(visible[limit - 1]) : null };
}

export const namedChoice = <T>(id: string, name: string, item: T, group?: string): Choice<T> => ({ id, name, item, group });
export const documentChoice = (id: string, title: string) => namedChoice(id, title, { id, title });
