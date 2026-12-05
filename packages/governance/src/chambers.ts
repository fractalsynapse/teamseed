import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { accountMemberships, listMemberships, type projectMembership } from '../../access/src/membership/memberships.ts';
import { membershipPage, type ChamberClass, type PageInput } from '../../access/src/membership/records.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { Executor } from './proposal-records.ts';

export type ChamberMembership = ReturnType<typeof projectMembership>;
type ChamberActivity = { target: { type: string; id: string; versionId?: string }; title: string; stateLabel: string; path: string };
const classes: ChamberClass[] = ['employee', 'customer', 'supplier', 'investor'];
const chamberId = (chamber: ChamberClass) => `chamber_${chamber}`;

export function chamberPath(chamber: ChamberClass) {
  return sitePath('chamber', { chamberId: chamberId(chamber) });
}

export function chamberRegistry() {
  return classes.map((chamberClass) => {
    return { id: chamberId(chamberClass), class: chamberClass,
      name: `${chamberClass[0].toUpperCase()}${chamberClass.slice(1)} chamber`, path: chamberPath(chamberClass) };
  });
}

type Chamber = ReturnType<typeof chamberRegistry>[number] & { memberships: ChamberMembership[] };

async function actorChambers(db: Executor, actor: Principal) {
  const memberships = await accountMemberships(db, actor);
  return chamberRegistry().map((chamber) => ({ ...chamber, memberships: memberships.filter((membership) => membership.class === chamber.class) }));
}

export async function listChambers(db: Executor, actor: Principal, input: PageInput) {
  const chambers = await actorChambers(db, actor);
  return membershipPage(db, actor, input, ['chambers'], async (after, limit) => {
    const index = chambers.findIndex(({ id }) => id === after);
    return chambers.slice(index + 1, index + 1 + limit);
  });
}

async function activeRoster(db: Executor, actor: Principal, chamber: ChamberClass) {
  const roster: ChamberMembership[] = [];
  let cursor: string | undefined;
  do {
    const page = await listMemberships(db, actor, { limit: 100, class: chamber, state: 'active', cursor });
    roster.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return roster;
}

export async function getChamber(db: Executor, actor: Principal, chamberId: string): Promise<{
  chamber: Chamber; visibleActivity: ChamberActivity[]; roster?: ChamberMembership[];
}> {
  const chamber = (await actorChambers(db, actor)).find(({ id }) => id === chamberId);
  if (!chamber) throw unavailableRecord();
  const roster = scopedCapability(actor, 'membership:admin', null) ? await activeRoster(db, actor, chamber.class) : undefined;
  return { chamber, visibleActivity: [], ...(roster ? { roster } : {}) };
}
