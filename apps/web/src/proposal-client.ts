import type { APIContext } from 'astro';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { getProposal } from '../../../packages/governance/src/proposal-records.ts';
import type { listReviewNotes } from '../../../packages/governance/src/proposal-lists.ts';
import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';

export async function proposalEntry({ request, url, params, response }: Pick<APIContext, 'request' | 'url' | 'params'> & { response: { headers: Headers } }, review: boolean) {
  response.headers.set('Cache-Control', 'private, no-store');
  const entry = await workspaceEntry(request, url);
  if (!entry.account) return entry;
  const proposalId = params.proposalId ?? '';
  const data = await fetchOperation(request, 'getProposal', { proposalId });
  if (!data.ok) return { unavailable: true as const };
  const detail: Awaited<ReturnType<typeof getProposal>> = await data.json();
  const expected = url.searchParams.get('candidateVersionId');
  const displaced = review && Boolean(expected && expected !== detail.proposal.candidateVersionId);
  const path = review ? detail.proposal.reviewPath : detail.proposal.path;
  const notes = review && entry.account.capabilities.includes('proposals:read_review')
    ? await fetchOperation(request, 'listProposalReviewNotes', { proposalId }) : null;
  const notesPage: Awaited<ReturnType<typeof listReviewNotes>> | null = notes?.ok ? await notes.json() : null;
  return { ...entry, detail, notes: notesPage?.items ?? [], path, review, displaced,
    workPath: sitePath('proposals'), full: url.searchParams.get('tab') === 'full' };
}
