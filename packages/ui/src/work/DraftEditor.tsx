import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { expandPath } from '../../../contracts/src/path.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import type { ChamberLabel } from '../../../access/src/membership/chamber-labels.ts';
import type { MeasureTarget } from '../../../contracts/src/measure-target.ts';
import { applyEditionTargets, linkedTargetWordingStart, rebaseDraftTargets } from '../../../knowledge/src/targets.ts';
import { bookSections, compareSections, joinBookSections, type BookSection } from './book-sections.ts';
import { DraftVotingSandbox, PolicyAmendmentHeading, useVotingRuleMethod, VotingRuleFields } from './VotingRuleFields.tsx';
import { DraftRelatedRecords } from './DraftRelatedRecords.tsx';
import { compareDraftMeasures, DraftChangeOutline, DraftTargetChanges } from './DraftChangeOutline.tsx';
import { CopyText } from './CopyCitation.tsx';
import { SectionChangeCount, SectionDiff } from './SectionDiff.tsx';
import { DraftReplacementComparison } from './DraftReplacementComparison.tsx';
import { membershipDate } from './membership-labels.ts';
import { LinkedSectionEditor } from './LinkedSectionEditor.tsx';
import { draftOgsmParent, DraftOgsmChanges, type ParentOption } from './OgsmChanges.tsx';
import { DraftTargetField } from './DraftTargetField.tsx';
type MeasureOption = { id: string; title: string; unit: string; path: string };
type Props = {
  current?: BookEdition;
  candidate?: BookEdition;
  type?: string;
  parentOptions: ParentOption[];
  measures: MeasureOption[];
  csrf: string;
  createPath: string;
  versionPath: string;
  documentPath: string;
  relatedRecordsPath?: string;
  exactDocumentPath: string;
  formId?: string;
  policySandbox?: string;
  availableChambers?: ChamberLabel[];
  savedRebase?: { governing: BookEdition | null };
  initialReceipt?: { reviewPath: string; reviewLink: string; candidate: BookEdition };
  proposal?: { createPath: string; submitPath?: string; initialRationale?: string; replacement?: {
    proposalId: string; path: string; rationale: string; deliberationPath?: string; rebase?: { governing: BookEdition | null };
    discussionPath?: string;
    reviewNote?: { text: string; author: string; date: string; path: string };
    saved?: BookEdition;
  } };
};
class DraftProblem extends Error {
  readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}
export function DraftEditor({ current, candidate, type, parentOptions, measures, csrf, createPath, versionPath, documentPath,
  relatedRecordsPath, exactDocumentPath, proposal, policySandbox, availableChambers, formId, initialReceipt, savedRebase }: Props) {
  const replacement = proposal?.replacement;
  const starting = replacement?.saved ?? candidate ?? current;
  const deliberationPath = replacement?.deliberationPath;
  const newDocument = !starting;
  const [title, setTitle] = useState(starting?.title ?? '');
  const [documentType, setType] = useState(type ?? '');
  const [summary, setSummary] = useState(starting?.summary ?? '');
  const [criterion, setCriterion] = useState(starting?.successCriterion ?? '');
  const [votingRules, setVotingRules] = useState(starting?.votingRules);
  const setVotingMethod = useVotingRuleMethod(votingRules, setVotingRules);
  const [parent, setParent] = useState(starting?.ogsm?.parent?.documentId ?? '');
  const [sections, setSections] = useState<BookSection[]>(() => bookSections(starting?.bodyMarkdown ?? ''));
  const [selected, setSelected] = useState(() => {
    if (!savedRebase || !candidate || !current) return 0;
    const changes = compareSections(current.bodyMarkdown, candidate.bodyMarkdown);
    const first = changes.find(({ kind }) => kind === 'Added' || kind === 'Changed');
    return first ? Math.max(0, sections.findIndex(({ heading, body }) => (heading || 'Introduction') === first.label && body === first.after)) : 0;
  });
  const [targets, setTargets] = useState(starting?.measureTargets ?? []);
  const [linkedTargetId, setLinkedTargetId] = useState<string>();
  const linkedInstructions = useId();
  const linkedTargetPanelId = useId();
  const [related, setRelated] = useState(() => starting?.links.filter(({ relation }) => relation !== 'serves_goal' && relation !== 'serves_objective') ?? []);
  const [rationale, setRationale] = useState(replacement?.rationale ?? proposal?.initialRationale ?? '');
  const [error, setError] = useState('');
  const [reviewRecoveryPath, setReviewRecoveryPath] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [recordId, setRecordId] = useState(starting?.documentId);
  const initialRebase = replacement?.rebase ?? savedRebase;
  const [rebase, setRebase] = useState(initialRebase && { ...initialRebase, original: current });
  const [confirmBase, setConfirmBase] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [sampleView, setSampleView] = useState(false);
  const [receipt, setReceipt] = useState(initialReceipt);
  const retries = useRef(new Map<string, string>());
  const comparisonHeading = useRef<HTMLHeadingElement>(null);
  const comparisonTrigger = useRef<HTMLButtonElement>(null);
  const selectedChange = useRef<{ index: number; trigger: HTMLButtonElement } | null>(null);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const sampleTrigger = useRef<HTMLButtonElement>(null);
  const comparisonOpened = useRef(false);
  const active = sections[selected];
  const savedWording = joinBookSections(sections);
  const comparisonBase = rebase ? rebase.governing : current;
  const reviewBase = deliberationPath ? candidate : comparisonBase;
  const changes = reviewBase ? compareSections(reviewBase.bodyMarkdown, savedWording) : [];
  const parentType = documentType === 'goal' ? 'objective' : documentType === 'strategy' ? 'goal' : undefined;
  const { parentChoices, selectedParent } = draftOgsmParent(parent, parentType, parentOptions, starting?.ogsm?.parent, exactDocumentPath);
  const incomplete = !title.trim() || !documentType || !summary.trim() || !sections.some(({ body }) => body.trim()) || !rationale.trim();
  const saveReview = proposal && <button className={`primary-action${newDocument || replacement || documentType === 'strategy' || votingRules ? ' editorial-button' : ''}`} disabled={saving || Boolean(proposal.submitPath && incomplete)}
    type="submit" value="review">{proposal.submitPath ? 'Send for review' : replacement ? 'Save and replace candidate' : 'Review proposal'}</button>;
  const summaryField = <label>{newDocument ? 'Summary' : 'Revision summary'}<textarea required rows={newDocument ? 2 : 3} maxLength={8000} value={summary}
    onChange={(event) => setSummary(event.target.value)} /></label>;
  const strategyRevision = !newDocument && !replacement && documentType === 'strategy';
  const draftMeasures = strategyRevision || (deliberationPath && documentType === 'strategy')
    ? compareDraftMeasures(changes, reviewBase?.measureTargets ?? [], targets, measures) : undefined;
  const governingChanges = <>
    {reviewBase && parentType && <DraftOgsmChanges base={reviewBase} criterion={documentType === 'goal' ? criterion : undefined} parent={selectedParent} />}
    {draftMeasures && <DraftTargetChanges changes={draftMeasures.standalone} />}
  </>;
  const linksInSection = strategyRevision ? targets.flatMap(({ measureId, target }) => {
    const measure = measures.find(({ id }) => id === measureId);
    if (!measure || linkedTargetWordingStart(savedWording, target, measure.unit) === undefined) return [];
    const start = linkedTargetWordingStart(active.body, target, measure.unit);
    return start === undefined ? [] : [{ id: measureId, start, text: `${target} ${measure.unit}`, label: measure.title }];
  }).sort((left, right) => left.start - right.start) : [];
  const linkedWording = linksInSection.filter(({ start }, index) =>
    linksInSection[index - 1]?.start !== start && linksInSection[index + 1]?.start !== start);
  const linkedTarget = linkedWording.some(({ id }) => id === linkedTargetId) ? targets.find(({ measureId }) => measureId === linkedTargetId) : undefined;
  const linkedMeasure = linkedTarget && measures.find(({ id }) => id === linkedTarget.measureId);
  const originalTarget = linkedTarget && comparisonBase?.measureTargets.find(({ measureId }) => measureId === linkedTarget.measureId);
  const targetControls = <>
    {targets.filter(({ measureId }) => !linkedWording.some(({ id }) => id === measureId)).map((target) => <details className="draft-target" key={target.measureId}>
      <summary>{`Change draft target for ${measures.find((item) => item.id === target.measureId)?.title ?? target.measureId}`}</summary>
      <DraftTargetField target={target} unit={measures.find((item) => item.id === target.measureId)?.unit} apply={updateTarget} />
    </details>)}
    {measures.filter(({ id }) => !targets.some(({ measureId }) => measureId === id)).map((measure) =>
      <details className="draft-target" key={measure.id}>
        <summary>{`Set draft target for ${measure.title}`}</summary>
        <DraftTargetField target={{ measureId: measure.id, target: '' }} unit={measure.unit} apply={updateTarget} />
      </details>)}
  </>;
  const focusedReplacement = candidate && replacement && !votingRules ? { candidate, replacement } : undefined;
  const reviewNote = focusedReplacement?.replacement.reviewNote;
  const needsRebase = Boolean(rebase && !confirmBase);
  const policyAmendment = !replacement && Boolean(votingRules);
  const editorHidden = showComparison || needsRebase;
  const editorMetadata = <div className="draft-metadata">
    <div className="draft-identity">
      <label>Title<input required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      {!starting && <label>Document type<select required value={documentType} disabled={Boolean(recordId)} onChange={(event) => { setType(event.target.value); setParent(''); }}>
        <option value="">Choose a type</option>
        {['purpose', 'objective', 'goal', 'bylaw', 'strategy', 'policy', 'guide', 'report'].map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
      </select></label>}
    </div>
    {newDocument && summaryField}
    {parentType && <label>{parentType === 'goal' ? 'Goal' : 'Objective'}<select required value={parent} onChange={(event) => setParent(event.target.value)}>
      <option value="">Choose a {parentType}</option>
      {parentChoices.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
    </select></label>}
    {documentType === 'goal' && <label>Success criterion<textarea required maxLength={8000} value={criterion} onChange={(event) => setCriterion(event.target.value)} /></label>}
  </div>;
  const relatedRecords = relatedRecordsPath && <DraftRelatedRecords records={related} update={setRelated} endpoint={relatedRecordsPath}
    exactDocumentPath={exactDocumentPath} recordId={recordId} limit={parent ? 99 : 100} />;
  const reviewHandoff = proposal?.submitPath && !policyAmendment &&
    <p className="draft-handoff-note">{`${newDocument ? 'Version 1' : 'Your candidate'} will go to an authorized reviewer.`}</p>;
  const rationaleField = proposal && <label>{policyAmendment ? 'Why propose this change?' : newDocument || strategyRevision ? 'Why are you proposing this?' : 'Proposal rationale'}<textarea rows={policyAmendment ? 2 : 3} maxLength={8000} value={rationale}
    onChange={(event) => setRationale(event.target.value)} /></label>;
  const reviewComparisonTrigger = !votingRules && reviewBase && <button
    className={deliberationPath ? 'primary-action editorial-button' : 'add-draft-section'} type="button" ref={comparisonTrigger}
    onClick={() => setShowComparison(true)}>{deliberationPath ? 'Review replacement' : 'Read full comparison'}
    {strategyRevision && <span aria-hidden="true">→</span>}</button>;

  useEffect(() => {
    if (showComparison) {
      comparisonOpened.current = true;
      const section = selectedChange.current && document.getElementById(`change-${selectedChange.current.index + 1}`);
      (section || comparisonHeading.current)?.focus();
    } else if (comparisonOpened.current) {
      comparisonOpened.current = false;
      (selectedChange.current?.trigger ?? comparisonTrigger.current)?.focus();
      selectedChange.current = null;
    }
  }, [showComparison]);
  useEffect(() => { if (receipt) receiptHeading.current?.focus(); }, [receipt]);

  function updateSection(values: Partial<BookSection>) {
    setSections((items) => items.map((section, index) => index === selected ? { ...section, ...values } : section));
  }

  function selectSection(index: number) {
    setSelected(index);
    setLinkedTargetId(undefined);
  }

  function addSection() {
    selectSection(sections.length);
    setSections((items) => [...items, { heading: '', level: 2, body: '' }]);
  }

  function moveSection(offset: number) {
    const destination = selected + offset;
    if (destination < 0 || destination >= sections.length) return;
    const next = [...sections];
    [next[selected], next[destination]] = [next[destination], next[selected]];
    setSections(next);
    selectSection(destination);
  }

  function updateTarget(change: MeasureTarget) {
    setError('');
    try {
      const next = applyEditionTargets({ measureTargets: targets, bodyMarkdown: savedWording }, savedWording, [change], measures);
      setTargets(next.measureTargets);
      setSections(bookSections(next.bodyMarkdown));
      setLinkedTargetId(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The target could not be applied.');
    }
  }

  function continueDraft() {
    setConfirmBase(true);
    setLinkedTargetId(undefined);
    setError('');
    if (documentType !== 'strategy' || !rebase?.governing) return;
    const next = rebaseDraftTargets(rebase.original?.measureTargets ?? [], rebase.governing.measureTargets,
      { measureTargets: targets, bodyMarkdown: savedWording }, measures);
    setTargets(next.measureTargets);
    if (next.bodyMarkdown !== savedWording) setSections(bookSections(next.bodyMarkdown));
    if (next.issue) setError(next.issue);
  }

  async function write(path: string, body: object) {
    const json = JSON.stringify(body);
    const key = `${path}\n${json}`;
    const idempotency = retries.current.get(key) ?? crypto.randomUUID();
    retries.current.set(key, idempotency);
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotency, 'X-CSRF-Token': csrf }, body: json,
    });
    const result = await response.json();
    if (!response.ok) throw new DraftProblem(result.message ?? 'The draft could not be saved.', result.code);
    return result;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const prepare = proposal && (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'review';
    if (sampleView) setSampleView(false);
    setError('');
    setSaving(true);
    try {
      if (!savedWording.trim()) throw new Error('Enter the text of the book.');
      if (prepare && !rationale.trim()) throw new Error('Explain why the change is needed.');
      if (rebase && !confirmBase) throw new Error('Confirm the new governing base before saving.');
      let id = recordId;
      if (!id) {
        const record = await write(createPath, { title, type: documentType });
        id = String(record.id);
        setRecordId(id);
      }

      const links = selectedParent ? [...related, {
        relation: parentType === 'objective' ? 'serves_objective' : 'serves_goal',
        target: { type: 'document', id: selectedParent.documentId, versionId: selectedParent.versionId },
      }] : related;
      const result = await write(expandPath(versionPath, { documentId: id }), {
        title, summary, baseVersionId: comparisonBase?.id ?? null, bodyMarkdown: savedWording, links,
        ...(documentType === 'goal' ? { successCriterion: criterion } : {}),
        ...(targets.length ? { measureTargetChanges: targets } : {}),
        ...(votingRules ? { votingRules } : {}),
        ...(replacement && candidate ? { draftReviewContext: { proposalId: replacement.proposalId, candidateVersionId: candidate.id } } : {}),
      });
      if (!prepare || !proposal) {
        if (replacement) {
          const location = new URL(window.location.href);
          location.searchParams.set('replacementVersionId', result.id);
          window.location.assign(location);
        } else window.location.assign(result.path);
        return;
      }
      const next = replacement && candidate
        ? await write(expandPath(replacement.path, { proposalId: replacement.proposalId }), {
          expectedCandidateVersionId: candidate.id, candidateVersionId: result.id, rationale, baseVersionId: comparisonBase?.id ?? null,
        })
        : await write(proposal.createPath, { documentId: id, baseVersionId: comparisonBase?.id ?? null, candidateVersionId: result.id, title, rationale });
      if (replacement && proposal.submitPath) setReviewRecoveryPath(next.reviewPath);
      const submitted = proposal.submitPath
        ? await write(expandPath(proposal.submitPath, { proposalId: next.id }), {
          candidateVersionId: next.candidateVersionId, expectedRevision: next.revision,
        }) : next;
      if (!replacement && !newDocument && proposal.submitPath) {
        const location = new URL(window.location.href);
        location.search = new URLSearchParams({ draftVersionId: result.id, proposalId: submitted.id }).toString();
        window.history.replaceState(window.history.state, '', location);
        setReceipt({ reviewPath: submitted.reviewPath, reviewLink: new URL(submitted.reviewPath, window.location.origin).href, candidate: result });
      } else if (deliberationPath) {
        window.location.assign(`${deliberationPath}?${new URLSearchParams({ candidateVersionId: result.id })}`);
      } else window.location.assign(submitted.reviewPath);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The draft could not be saved.');
      if (starting && recordId && failure instanceof DraftProblem && failure.code === 'version_conflict') {
        const latest = await fetch(expandPath(documentPath, { documentId: recordId })).catch(() => null);
        if (latest?.ok) {
          const detail: { effectiveVersion: BookEdition | null } | null = await latest.json().catch(() => null);
          if (detail && detail.effectiveVersion?.id !== comparisonBase?.id) {
            setRebase({ governing: detail.effectiveVersion, original: comparisonBase ?? undefined });
            setConfirmBase(false);
            setShowComparison(false);
          }
        }
      }
    } finally { setSaving(false); }
  }

  const ReceiptLinks = strategyRevision ? 'p' : 'div';
  if (receipt) return <div className={`draft-receipt${strategyRevision ? ' strategy-receipt' : ''}`}>
    <section className="draft-stage positive" aria-label="In review">
      <div>{!strategyRevision && <span className="draft-stage-state">In review</span>}<h2 ref={receiptHeading} tabIndex={-1}>{`Version ${receipt.candidate.number} sent for review`}</h2>
        <p>{`An authorized reviewer can open the candidate you submitted.${comparisonBase ? ` Version ${comparisonBase.number} stays in force.` : ''}`}</p></div>
      <div className="draft-stage-actions"><a className={`primary-action${strategyRevision ? ' editorial-button' : ''}`} href={receipt.reviewPath}>
        View review{strategyRevision && <span aria-hidden="true">→</span>}</a>
        <CopyText text={receipt.reviewLink} label="Copy review link" confirmation="Review link copied." /></div>
    </section>
    <section className="draft-review"><h2>Submitted draft</h2><p>{rationale}</p>
      <ReceiptLinks className="draft-stage-actions"><a href={receipt.candidate.path}>{`Read candidate v${receipt.candidate.number}`}</a>
        {comparisonBase && <>{strategyRevision && ' · '}<a href={comparisonBase.path}>{`Read version ${comparisonBase.number} in force`}</a></>}</ReceiptLinks>
    </section>
  </div>;
  const TextGroup = votingRules ? 'details' : 'div';
  return <>{policyAmendment && votingRules && !needsRebase && <PolicyAmendmentHeading base={comparisonBase ?? undefined} edition={candidate} rules={votingRules}
    toggle={sampleView ? undefined : () => setVotingMethod(votingRules.aggregation.method === 'weighted_class_share' ? 'chamber_consent' : 'weighted_class_share')} />}
  <form id={formId} className={`draft-editor${newDocument ? ' first-edition' : ''}${strategyRevision ? ' strategy-draft' : ''}${votingRules ? ' policy-draft' : ''}${policyAmendment ? ' policy-amendment' : ''}${focusedReplacement ? ' replacement-editor' : ''}${editorHidden ? ' comparing' : ''}`} onSubmit={save} hidden={sampleView}>
    {showComparison && deliberationPath && candidate && <DraftReplacementComparison previous={candidate} wording={savedWording}
      changes={changes} heading={comparisonHeading} edit={() => setShowComparison(false)} confirm={saveReview}
      rationale={rationale} updateRationale={setRationale} keep={deliberationPath} error={error} structuredChanges={governingChanges} />}
    {showComparison && !deliberationPath && <section className="draft-review draft-full-comparison" aria-label="Review your draft changes">
      <div className="draft-stage positive">
        <div><h2 ref={comparisonHeading} tabIndex={-1}>Review your draft changes</h2>
          <p>{strategyRevision && reviewBase ? <>Compare the draft with <a href={reviewBase.path}>{`version ${reviewBase.number} in force`}</a>.</>
            : 'Compare the full text before sending it for review.'}</p></div>
        <button className={`secondary-action${strategyRevision ? ' editorial-button' : ''}`} type="button" onClick={() => setShowComparison(false)}>Back to editing</button>
      </div>
      <div className="draft-comparison-body">
      <h2>Changes from {reviewBase ? `v${reviewBase.number}` : 'the original text'}</h2>
      <SectionChangeCount changes={changes} />
      {governingChanges}
      <SectionDiff changes={changes} baseNumber={reviewBase?.number} draft={strategyRevision} sectionTargets={draftMeasures?.sectionTargets} />
      {error && <p role="alert">{error}</p>}
      {strategyRevision ? <div className="draft-handoff">{reviewHandoff}{saveReview}</div>
        : <div className="draft-stage-actions">{saveReview}</div>}
      </div>
    </section>}
    {needsRebase && rebase && <StaleRevision base={rebase.original} governing={rebase.governing} strategy={documentType === 'strategy'}
      saved={replacement ? replacement.saved : candidate} active={active} continueDraft={continueDraft} />}
    {focusedReplacement && (deliberationPath || reviewNote) &&
      <section className="draft-review replacement-context" aria-label="Current candidate context" hidden={editorHidden}>
        {deliberationPath ? <>
          <header><div><h2>{`Version ${candidate?.number} is still in deliberation`}</h2></div>
            <a href={focusedReplacement.replacement.discussionPath}>{`Open v${focusedReplacement.candidate.number} discussion`}</a>
          </header>
          <p>Saving a draft keeps it private until you confirm a replacement.</p>
        </> : reviewNote && <>
          <header><div><h2>{`Review note on v${candidate?.number}`}</h2>
            <p>{`${reviewNote.author} · `}<time dateTime={reviewNote.date}>{membershipDate(reviewNote.date)}</time></p></div>
            <a href={candidate?.path}>{`Read candidate v${candidate?.number}`}</a>
          </header>
          <blockquote>{reviewNote.text}</blockquote>
        </>}
      </section>}
    <DraftPanel className="draft-fields" disabled={saving || Boolean(reviewRecoveryPath)} hidden={editorHidden} asSection={newDocument || strategyRevision || Boolean(focusedReplacement)}>
      {newDocument && <h2>Document</h2>}
      {!strategyRevision && !votingRules && !focusedReplacement && editorMetadata}
      {votingRules && <VotingRuleFields rules={votingRules} update={setVotingRules} setMethod={setVotingMethod} availableChambers={availableChambers}
        savedLabels={starting?.votingChamberLabels} />}
      <TextGroup className="draft-wording">
      {votingRules ? <summary>Policy document text</summary> : !newDocument && (focusedReplacement
        ? <header><h2>Revise the wording</h2>
          <p>{`Edits start from candidate v${focusedReplacement.candidate.number}.${comparisonBase ? ' ' : ''}`}{comparisonBase && <>
            <a href={comparisonBase.path}>{`Version ${comparisonBase.number}`}</a> remains in force.
          </>}</p>
        </header>
        : <h2>{documentType === 'strategy' ? 'Strategy text' : 'Document text'}</h2>)}
      {votingRules && editorMetadata}
      {(!newDocument || sections.length > 1) && <div className="section-tools">
        <label>Section to edit<select value={selected} onChange={(event) => selectSection(Number(event.target.value))}>
          {sections.map((section, index) => <option key={index} value={index}>{index + 1}. {section.heading || (index === 0 ? 'Introduction' : 'Untitled section')}</option>)}
        </select></label>
        <details><summary>Section actions</summary><div className="section-menu" onClick={(event) => {
          if (event.target instanceof HTMLButtonElement) event.currentTarget.closest('details')?.removeAttribute('open');
        }}>
          <button type="button" onClick={addSection}>Add section</button>
          <button type="button" disabled={selected === 0} onClick={() => moveSection(-1)}>Move earlier</button>
          <button type="button" disabled={selected === sections.length - 1} onClick={() => moveSection(1)}>Move later</button>
          <button type="button" disabled={sections.length === 1} onClick={() => {
            setSections(sections.filter((_, index) => index !== selected));
            selectSection(Math.max(0, selected - 1));
          }}>Remove section</button>
        </div></details>
      </div>}
      <label className="draft-section-heading">Section heading<input value={active.heading} placeholder={newDocument && sections.length === 1 ? 'Name the first section' : undefined}
        onChange={(event) => updateSection({ heading: event.target.value })} /></label>
      {strategyRevision ? <div className="linked-section-field"><span>Section text</span>
        <LinkedSectionEditor key={selected} value={active.body} links={linkedWording} disabled={saving} update={(body) => updateSection({ body })}
          editTarget={setLinkedTargetId} instructionsId={linkedInstructions} activeTarget={linkedTarget?.measureId} targetEditorId={linkedTargetPanelId} />
        {linkedWording.length > 0 && <p id={linkedInstructions}>Select the linked value to change the measure target for this draft.</p>}
      </div> : <label>Section text<textarea rows={newDocument ? 4 : 7} value={active.body} onChange={(event) => updateSection({ body: event.target.value })} /></label>}
      {newDocument && sections.length === 1 && <button className="add-draft-section" type="button" onClick={addSection}>Add section</button>}
      {linkedTarget && linkedMeasure && <section id={linkedTargetPanelId} className="draft-target linked-draft-target" aria-label="Change draft target">
        <h3>Change draft target</h3>
        <p><a href={linkedMeasure.path}>{linkedMeasure.title}</a>{originalTarget && comparisonBase && ` · Version ${comparisonBase.number} sets ${originalTarget.target} ${linkedMeasure.unit}.`}</p>
        <DraftTargetField key={linkedTarget.measureId} target={linkedTarget} unit={linkedMeasure.unit} apply={updateTarget} cancel={() => setLinkedTargetId(undefined)} />
      </section>}
      {!strategyRevision && targetControls}
      {!newDocument && !strategyRevision && !focusedReplacement && summaryField}
      {policyAmendment && relatedRecords}
      </TextGroup>
      {strategyRevision && <><details className="draft-wording">
        <summary>Summary and related records</summary>{editorMetadata}{summaryField}{relatedRecords}{targetControls}
      </details>{rationaleField}</>}
      {focusedReplacement && <>
        <details className="draft-wording"><summary>Summary and related records</summary>{editorMetadata}{summaryField}{relatedRecords}</details>
        {rationaleField}
        <div className="draft-stage-actions">
          {deliberationPath ? reviewComparisonTrigger : saveReview}
          <button className="secondary-action editorial-button" type="submit" value="draft">Save draft</button>
          {deliberationPath ? <a href={deliberationPath}>{`Return to v${focusedReplacement.candidate.number} deliberation`}</a>
            : reviewNote && <a href={reviewNote.path}>Back to review note</a>}
        </div>
        {error && <p role="alert">{error}{reviewRecoveryPath && <> <a href={reviewRecoveryPath}>Open saved candidate</a></>}</p>}
      </>}
    </DraftPanel>
    {!focusedReplacement && <DraftPanel className="draft-review" disabled={saving} hidden={editorHidden} asSection={newDocument || strategyRevision || policyAmendment}>
      {newDocument && <header className="draft-review-heading"><h2>Review details</h2><p>Your reviewer will see the first edition and your rationale.</p></header>}
      {votingRules && <header className="policy-review-heading"><h2>Review handoff</h2>
        {policyAmendment && <p>Members vote on this amendment under the cooperative policy in force for its ballot.</p>}
      </header>}
      {reviewBase && !policyAmendment && <><div className="draft-changes-heading">
        <h2>Changes from v{reviewBase.number}</h2><SectionChangeCount changes={changes} />
      </div><div className="draft-changes-links">
        {changes.length > 0 && (draftMeasures
          ? <DraftChangeOutline changes={changes} sectionTargets={draftMeasures.sectionTargets} openSection={(index, trigger) => {
            selectedChange.current = { index, trigger };
            setShowComparison(true);
          }} />
          : <ul>{changes.map((item, index) => <li key={index}>{item.label} <strong className={`section-kind ${item.kind.toLowerCase()}`}>{item.kind}</strong></li>)}</ul>)}
        {reviewComparisonTrigger}
      </div>
      </>}
      {!strategyRevision && <>{rationaleField}{!policyAmendment && relatedRecords}</>}
      {!newDocument && !strategyRevision && reviewHandoff}
      {error && <p role="alert">{error}</p>}
      {!replacement && !formId && <button className="secondary-action" type="submit" value="draft">{saving ? 'Saving…' : 'Save draft'}</button>}
      {policyAmendment ? <div className="draft-stage-actions">
        {saveReview}
        {formId && <button className="secondary-action editorial-button" type="submit" value="draft">Save draft</button>}
        {votingRules && policySandbox && <button ref={sampleTrigger} className="add-draft-section" type="button" onClick={() => setSampleView(true)}>Test draft with sample votes</button>}
      </div> : newDocument || strategyRevision ? <div className="draft-handoff">{reviewHandoff}{saveReview}</div> : <>{saveReview}
        {votingRules && policySandbox && <button ref={sampleTrigger} className="add-draft-section" type="button" onClick={() => setSampleView(true)}>Test draft with sample votes</button>}</>}
    </DraftPanel>}
  </form>{votingRules && policySandbox && sampleView && <DraftVotingSandbox rules={votingRules} csrf={csrf} endpoint={policySandbox} edition={candidate?.number}
    chamberLabels={candidate?.votingChamberLabels ?? availableChambers}
    close={() => { setSampleView(false); requestAnimationFrame(() => sampleTrigger.current?.focus()); }}
    action={policyAmendment && proposal?.submitPath && formId && <button form={formId} className="primary-action editorial-button" type="submit" value="review"
      disabled={saving || incomplete}>Send for review</button>} />}</>;
}
function DraftPanel({ className, disabled, hidden, asSection, children }: {
  className: string; disabled: boolean; hidden: boolean; asSection: boolean; children: ReactNode;
}) {
  const fields = <fieldset className={asSection ? 'draft-panel-fields' : className} disabled={disabled} hidden={hidden}>{children}</fieldset>;
  return asSection ? <section className={className} hidden={hidden}>{fields}</section> : fields;
}
function StaleRevision({ base, governing, saved, active, continueDraft, strategy }: {
  base?: BookEdition; governing: BookEdition | null; saved?: BookEdition; active: BookSection; continueDraft: () => void; strategy: boolean;
}) {
  const headingId = useId();
  const currentWording = governing && bookSections(governing.bodyMarkdown).find(({ heading }) => heading === active.heading)?.body;
  const savedWording = saved && bookSections(saved.bodyMarkdown).find(({ heading }) => heading === active.heading)?.body;
  const addedByGoverning = currentWording && base && !bookSections(base.bodyMarkdown).some(({ heading }) => heading === active.heading);
  const comparePath = base && governing && `${governing.path}?${new URLSearchParams({ tab: 'changes', baseVersionId: base.id })}`;
  return <div className="stale-revision">
    <div className="draft-stage attention">
      <div><h2>{governing ? `Version ${governing.number} took effect while you were editing` : 'The governing base changed'}</h2>
        <p>{saved && governing ? `Your v${saved.number} draft is saved. Start from v${governing.number} and bring forward the changes you still want to propose.` :
          `${saved ? `Your v${saved.number} draft is saved.` : 'Your draft wording is preserved in this editor.'} Review the current edition and bring forward the changes you still want to propose.`}</p></div>
      <button className="primary-action editorial-button" type="button" onClick={continueDraft}>
        {governing ? `Start a draft from v${governing.number}` : 'Continue with the new base'} <span aria-hidden="true">→</span>
      </button>
    </div>
    <section className="draft-review stale-comparison" aria-labelledby={headingId}>
      <h2 id={headingId}>Compare before you continue</h2>
      <dl className="record-facts stale-versions">
        {base && <div><dt>Original base</dt><dd><a href={base.path}>v{base.number} · Earlier edition</a></dd></div>}
        {governing && <div><dt>Edition in force</dt><dd><a href={governing.path}>v{governing.number} · Current {strategy ? 'strategy' : 'edition'}</a></dd></div>}
        {saved && <div><dt>Your saved work</dt><dd>v{saved.number} draft{base && ` · Based on v${base.number}`}</dd></div>}
      </dl>
      <div className="stale-wording">
        <div><h3>{governing ? `What v${governing.number} ${addedByGoverning ? 'adds' : 'changes'}` : 'Current version wording'}</h3><p>{currentWording || 'This section is absent from the current edition.'}</p></div>
        <div><h3>{saved && savedWording === active.body ? `Your saved v${saved.number} wording` : 'Your draft wording'}</h3><p>{active.body}</p></div>
      </div>
      {(saved || comparePath) && <div className="draft-stage-actions stale-links">
        {saved && <a href={saved.path}>Read the saved draft</a>}
        {base && governing && comparePath && <a href={comparePath}>Compare official v{base.number} and v{governing.number}</a>}
      </div>}
    </section>
  </div>;
}
