import { scopedCapability } from '../../access/src/authority.ts';
import { participantName } from '../../access/src/local-accounts.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { BookSnapshot } from '../../knowledge/src/books.ts';
import { hasProgressAccess } from '../../progress/src/records.ts';
import { proposalDiscussionPath, sitePath } from '../../contracts/src/site.ts';
import type { AuditRow } from './argument-audit.ts';
import { canReadProposal, proposalReviewPath } from './proposal-records.ts';

function shortLabel(label?: string | null) {
  const chars = [...(label?.trim() ?? '')];
  return chars.length > 240 ? `${chars.slice(0, 239).join('')}…` : chars.join('') || undefined;
}

function directoryLabel(id: string | null, recordedName: string | null) {
  return shortLabel(recordedName) ?? (id ? shortLabel(participantName(id)) : undefined);
}

function targetName(actor: Principal, snapshot: BookSnapshot, row: AuditRow) {
  const permits = (capability: string, teamId: string | null = null) => scopedCapability(actor, capability, teamId);
  const participant = () => directoryLabel(row.target_participant, row.target_participant_name);
  switch (row.target_kind) {
    case 'publication': return permits('publication:manage') ? row.label : undefined;
    case 'identity_connection': return permits('identity:admin') ? row.label : undefined;
    case 'agent_grant': return row.target_sponsor === actor.id && permits('agents:manage') ? row.label : undefined;
    case 'authority_grant': return permits('authority:admin') && (!row.target_team || actor.teamIds.includes(row.target_team)) ? participant() : undefined;
    case 'membership': return permits('membership:admin') ? row.label ?? participant() : undefined;
  }

  if (!row.document_id) return;
  const book = snapshot.books.get(row.document_id);
  if (!book) return;
  const edition = row.version_id ? snapshot.exact(book.id, row.version_id) : snapshot.effective(book.id);
  const bookLabel = edition ? `${edition.content.title} · v${edition.number}` : row.version_id ? undefined : book.title;
  switch (row.target_kind) {
    case 'document': return permits('knowledge:read', book.team_id) ? bookLabel : undefined;
    case 'proposal': return row.proposal && permits('proposals:read', book.team_id) && canReadProposal(actor, book, row.proposal) ? bookLabel : undefined;
    case 'ballot': return permits('ballots:read', book.team_id) ? bookLabel : undefined;
    case 'decision': return permits('decisions:read', book.team_id) ? bookLabel : undefined;
    case 'measure':
    case 'observation':
    case 'progress_update': return (!row.version_id || edition) && hasProgressAccess(actor, book, 'progress:read') ? row.label : undefined;
    case 'argument':
    case 'argument_comment': {
      const moderator = permits('arguments:moderate', book.team_id);
      if (!row.label || !permits('arguments:read', book.team_id) || !row.proposal || !canReadProposal(actor, book, row.proposal)) return;
      if ((row.restricted || row.target_kind === 'argument_comment') && !moderator) return;
      return row.target_kind === 'argument_comment' ? `Comment on ${row.label}` : row.label;
    }
  }
}

export function auditLabels(actor: Principal, snapshot: BookSnapshot, row: AuditRow) {
  // Actor and sponsor references come from the already scoped event, using only the directory's display names.
  const actorLabel = directoryLabel(row.actor_id, row.actor_name);
  const onBehalfOfLabel = directoryLabel(row.sponsor_id, row.sponsor_name);
  const targetLabel = shortLabel(targetName(actor, snapshot, row));
  const book = row.document_id ? snapshot.books.get(row.document_id) : undefined;
  const edition = book && row.candidate_version_id && scopedCapability(actor, 'knowledge:read', book.team_id)
    ? snapshot.exact(book.id, row.candidate_version_id) : undefined;
  const candidate = edition ? { versionId: edition.id, number: edition.number, title: edition.content.title,
    path: sitePath('document-version', { documentId: edition.document_id, versionId: edition.id }) } : undefined;
  const reviewPath = targetLabel ? sourceReviewPath(row, candidate) : undefined;
  return { ...(actorLabel ? { actorLabel } : {}), ...(onBehalfOfLabel ? { onBehalfOfLabel } : {}), ...(targetLabel ? { targetLabel } : {}),
    ...(candidate && { candidate }), ...(reviewPath && { reviewPath }) };
}

function sourceReviewPath(row: AuditRow, candidate?: { versionId: string }) {
  switch (row.target_kind) {
    case 'publication':
      if (!row.publication_slug) return;
      if (row.publication_withdrawn) return `${sitePath('admin-publications')}?${new URLSearchParams({ record: row.target_id })}`;
      return row.version_id
        ? sitePath('public-version', { slug: row.publication_slug, versionId: row.version_id })
        : sitePath('public-edition', { slug: row.publication_slug });
    case 'identity_connection': return sitePath('admin-identity');
    case 'proposal': return candidate && proposalReviewPath(row.target_id, candidate.versionId);
    case 'argument':
    case 'argument_comment':
      if (row.proposal && row.argument_id && row.version_id && candidate && row.discussion_opened
        && ['deliberation', 'voting', 'decided'].includes(row.proposal.state))
        return `${proposalDiscussionPath(row.proposal.id, candidate.versionId)}&${new URLSearchParams({ argumentId: row.argument_id, argumentRevisionId: row.version_id })}`;
      return;
    case 'ballot': return candidate && sitePath('ballot', { ballotId: row.target_id });
    case 'decision': return candidate && sitePath('decision', { decisionId: row.target_id });
    case 'measure': return sitePath('measure', { measureId: row.target_id });
    case 'membership': return sitePath('admin-member', { membershipId: row.target_id });
  }
}
