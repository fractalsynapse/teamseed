import type { Executor } from './records.ts';

export type ChamberLabel = { class: string; name: string };

export async function chamberLabelsAt(db: Executor, workspaceId: string, keys: readonly string[], at: Date) {
  const { rows } = await db.query<ChamberLabel>(`SELECT requested.class, label.name
    FROM unnest($2::text[]) WITH ORDINALITY AS requested(class, position)
    JOIN LATERAL (SELECT name FROM chamber_revisions
      WHERE workspace_id = $1 AND class = requested.class AND recorded_at <= $3
      ORDER BY recorded_at DESC, revision DESC LIMIT 1) label ON true
    ORDER BY requested.position`, [workspaceId, keys, at]);
  return rows;
}

export function labelByClass(labels: readonly ChamberLabel[] | null | undefined, chamberClass: string) {
  return labels?.find(label => label.class === chamberClass)?.name;
}

export function withChamberLabels<T extends { class: string }>(items: T[], labels: readonly ChamberLabel[] | null | undefined) {
  const names = new Map(labels?.map(({ class: key, name }) => [key, name]));
  return items.map(item => {
    const chamberName = names.get(item.class);
    return { ...item, ...(chamberName && { chamberName }) };
  });
}
