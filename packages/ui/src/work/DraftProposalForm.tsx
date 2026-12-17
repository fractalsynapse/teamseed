import type { FormEvent } from 'react';
import { useState } from 'react';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { projectProposal } from '../../../governance/src/proposal-records.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';

type SavedProposal = ReturnType<typeof projectProposal>;
type Props = { candidate: { id: string; documentId: string; title: string; parentVersionId: string | null; path: string };
  csrf: string; createEndpoint: string; sendEndpoint: string; revisionPath: string };

export function DraftProposalForm({ candidate, csrf, createEndpoint, sendEndpoint, revisionPath }: Props) {
  const create = useBrowserOperation(csrf);
  const send = useBrowserOperation(csrf);
  const [proposal, setProposal] = useState<SavedProposal>();
  const busy = create.busy || send.busy;
  const stale = create.failureDetails?.currentVersionId || send.failureDetails?.currentVersionId;
  const error = create.error || send.error;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title') ?? '').trim();
    const rationale = String(fields.get('rationale') ?? '').trim();
    void create.submit<SavedProposal>(createEndpoint, { documentId: candidate.documentId, candidateVersionId: candidate.id,
      baseVersionId: candidate.parentVersionId, title, rationale, reuseCandidateProposal: true },
    (saved) => {
      setProposal(saved);
      if (saved.state !== 'draft' || saved.candidateVersionId !== candidate.id || saved.title !== title || saved.rationale !== rationale) {
        window.location.assign(saved.reviewPath);
        return;
      }
      void send.submit(expandPath(sendEndpoint, { proposalId: saved.id }), { candidateVersionId: candidate.id, expectedRevision: saved.revision },
        () => window.location.assign(saved.reviewPath));
    });
  }

  return <form className="draft-handoff-form" onSubmit={submit} aria-busy={busy}>
    <label>Proposal title<input name="title" defaultValue={`${candidate.title} revision`.slice(0, 240)} required maxLength={240} /></label>
    <label>Why are you proposing this?<textarea name="rationale" required maxLength={8000} /></label>
    {error && <p role="alert">{error}</p>}
    {stale ? <p>Your saved draft is unchanged. <a href={revisionPath}>Start a revision of the edition in force</a>.</p>
      : error && proposal && <p><a href={proposal.reviewPath}>Open proposal</a> to check its current review stage.</p>}
    <div className="draft-handoff-actions">
      <button className="primary-action editorial-button" type="submit" disabled={busy || Boolean(stale)}>{busy ? 'Sending for review…' : 'Send for review'}</button>
      <a href={candidate.path}>Cancel</a>
    </div>
  </form>;
}
