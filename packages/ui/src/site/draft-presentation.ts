import type { DraftFrame } from '@fractalsynapse/treeseed/web/document-pages';
import type { ComponentProps } from 'react';
import type { DraftEditor } from '../work/DraftEditor.tsx';
import { sitePath } from './routes.ts';

export function draftFrame({ title, editor, account, back, profileLayout }: {
  title: string; editor: ComponentProps<typeof DraftEditor>;
  account?: { displayName: string; capabilities: string[] };
  back?: { path: string; label: string }; profileLayout: boolean;
}): DraftFrame {
  const current = editor.current;
  const candidate = editor.candidate;
  const first = !current && !candidate;
  const replacement = editor.proposal?.replacement;
  const savedDraft = replacement?.saved ?? candidate;
  const strategy = current && editor.type === 'strategy' && !replacement;
  const policy = Boolean(current?.votingRules && !replacement);
  const focused = policy && profileLayout;
  const library = sitePath('knowledge');
  const destination = replacement ? { path: sitePath('proposals'), label: 'Proposals' } :
    back ?? { path: current ? sitePath('document', { documentId: current.documentId }) : library, label: current?.title ?? 'Knowledge' };
  const subtitle = strategy ? `${current.title} · Strategy` : replacement && candidate
    ? `${candidate.title} · ${replacement.deliberationPath ? `v${candidate.number} in deliberation` : `Candidate v${candidate.number}`}${replacement.saved ? ` · v${replacement.saved.number} draft` : ''}`
    : candidate ? `Editing candidate v${candidate.number}. Saving creates a separate edition.` : undefined;
  return {
    title, account, library, focused, subtitle, back: destination, showLibraryFallback: Boolean(current && !back),
    highlighted: Boolean(first || strategy || replacement || policy && !focused), isFirstEdition: Boolean(first || strategy || replacement),
    intro: first ? 'Start a first edition in Knowledge.' : undefined,
    baseLabel: 'Governing base',
    base: current && !replacement ? { path: current.path, label: `version ${current.number}` } : undefined,
    recordBadge: strategy ? `version ${current.number} in force` : undefined,
    staleTitle: savedDraft?.title ?? current?.title, staleVersion: replacement?.saved || !replacement && savedDraft ? savedDraft?.number : undefined,
    replacementHeading: replacement?.deliberationPath ? 'Replace candidate' : undefined,
    replacementBadge: replacement ? 'Draft' : undefined, replacementCompareBadge: replacement?.deliberationPath ? 'In deliberation' : undefined,
    inReviewLabel: strategy ? 'In review' : undefined, formId: 'document-draft', canSave: !replacement,
  };
}
