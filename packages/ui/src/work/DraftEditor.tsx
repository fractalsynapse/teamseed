import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { expandPath } from '../../../contracts/src/path.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { comparisonLabels, type MeasureTarget, type TargetComparison } from '../../../contracts/src/measure-target.ts';
import { applyEditionTargets } from '../../../knowledge/src/targets.ts';
import { bookSections, compareSections, joinBookSections, type BookSection } from './book-sections.ts';
import { DraftVotingSandbox, PolicyAmendmentHeading, useVotingRuleMethod, VotingRuleFields } from './VotingRuleFields.tsx';
import { DraftRelatedRecords } from './DraftRelatedRecords.tsx';
import { CopyText } from './CopyCitation.tsx';
import { SectionChangeCount, SectionDiff } from './SectionDiff.tsx';
import { membershipTime } from './membership-labels.ts';

type ParentOption = { id: string; title: string; effectiveVersionId: string | null; type: string };
type MeasureOption = { id: string; title: string; unit: string };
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
  savedRebase?: { governing: BookEdition | null };
  initialReceipt?: { reviewPath: string; reviewLink: string; candidate: BookEdition };
  proposal?: { createPath: string; submitPath?: string; initialRationale?: string; replacement?: {
    proposalId: string; path: string; rationale: string; deliberationPath?: string; rebase?: { governing: BookEdition | null };
    reviewNote?: { text: string; author: string; date: string };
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
  relatedRecordsPath, exactDocumentPath, proposal, policySandbox, formId, initialReceipt, savedRebase }: Props) {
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
  const [related, setRelated] = useState(() => starting?.links.filter(({ relation }) => relation !== 'serves_goal' && relation !== 'serves_objective') ?? []);
  const [rationale, setRationale] = useState(replacement?.rationale ?? proposal?.initialRationale ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [recordId, setRecordId] = useState(starting?.documentId);
  const [rebase, setRebase] = useState(replacement?.rebase ?? savedRebase);
  const [confirmBase, setConfirmBase] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [sampleView, setSampleView] = useState(false);
  const [receipt, setReceipt] = useState(initialReceipt);
  const retries = useRef(new Map<string, string>());
  const comparisonHeading = useRef<HTMLHeadingElement>(null);
  const comparisonTrigger = useRef<HTMLButtonElement>(null);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const sampleTrigger = useRef<HTMLButtonElement>(null);
  const comparisonOpened = useRef(false);
  const active = sections[selected];
  const savedWording = joinBookSections(sections);
  const comparisonBase = rebase ? rebase.governing : current;
  const reviewBase = deliberationPath ? candidate : comparisonBase;
  const changes = reviewBase ? compareSections(reviewBase.bodyMarkdown, savedWording) : [];
  const parentType = documentType === 'goal' ? 'objective' : documentType === 'strategy' ? 'goal' : undefined;
  const incomplete = !title.trim() || !documentType || !summary.trim() || !sections.some(({ body }) => body.trim()) || !rationale.trim();
  const saveReview = proposal && <button className="primary-action" disabled={saving || Boolean(proposal.submitPath && incomplete)}
    type="submit" value="review">{replacement ? 'Save and replace candidate' : proposal.submitPath ? 'Send for review' : 'Review proposal'}</button>;
  const summaryField = <label>{newDocument ? 'Summary' : 'Revision summary'}<textarea required rows={newDocument ? 2 : 3} maxLength={8000} value={summary}
    onChange={(event) => setSummary(event.target.value)} /></label>;
  const strategyRevision = !newDocument && !replacement && documentType === 'strategy';
  const focusedReplacement = Boolean(candidate && replacement && !votingRules);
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
      {parentOptions.filter((option) => option.type === parentType).map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
    </select></label>}
    {documentType === 'goal' && <label>Success criterion<textarea required maxLength={8000} value={criterion} onChange={(event) => setCriterion(event.target.value)} /></label>}
  </div>;
  const relatedRecords = relatedRecordsPath && <DraftRelatedRecords records={related} update={setRelated} endpoint={relatedRecordsPath}
    exactDocumentPath={exactDocumentPath} recordId={recordId} limit={parent ? 99 : 100} />;
  const rationaleField = proposal && <label>{policyAmendment ? 'Why propose this change?' : newDocument ? 'Why are you proposing this?' : 'Proposal rationale'}<textarea rows={3} maxLength={8000} value={rationale}
    onChange={(event) => setRationale(event.target.value)} /></label>;
  const reviewComparisonTrigger = !votingRules && reviewBase && <button
    className={deliberationPath ? 'primary-action' : 'add-draft-section'} type="button" ref={comparisonTrigger}
    onClick={() => setShowComparison(true)}>{deliberationPath ? 'Review replacement' : 'Read full comparison'}</button>;

  useEffect(() => {
    if (showComparison) {
      comparisonOpened.current = true;
      comparisonHeading.current?.focus();
    } else if (comparisonOpened.current) {
      comparisonOpened.current = false;
      comparisonTrigger.current?.focus();
    }
  }, [showComparison]);
  useEffect(() => { if (receipt) receiptHeading.current?.focus(); }, [receipt]);

  function updateSection(values: Partial<BookSection>) {
    setSections((items) => items.map((section, index) => index === selected ? { ...section, ...values } : section));
  }

  function addSection() {
    setSelected(sections.length);
    setSections((items) => [...items, { heading: '', level: 2, body: '' }]);
  }

  function moveSection(offset: number) {
    const destination = selected + offset;
    if (destination < 0 || destination >= sections.length) return;
    const next = [...sections];
    [next[selected], next[destination]] = [next[destination], next[selected]];
    setSections(next);
    setSelected(destination);
  }

  function updateTarget(change: MeasureTarget) {
    setError('');
    try {
      const next = applyEditionTargets({ measureTargets: targets, bodyMarkdown: savedWording }, savedWording, [change], measures);
      setTargets(next.measureTargets);
      setSections(bookSections(next.bodyMarkdown));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The target could not be applied.');
    }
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

      const selectedParent = parentOptions.find((option) => option.id === parent && option.type === parentType);
      const links = selectedParent ? [...related, {
        relation: parentType === 'objective' ? 'serves_objective' : 'serves_goal',
        target: { type: 'document', id: selectedParent.id, versionId: starting?.ogsm?.parent?.documentId === selectedParent.id
          ? starting.ogsm.parent.versionId : selectedParent.effectiveVersionId ?? undefined },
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
      const submitted = proposal.submitPath
        ? await write(expandPath(proposal.submitPath, { proposalId: next.id }), {
          candidateVersionId: next.candidateVersionId, expectedRevision: next.revision,
        }) : next;
      if (!newDocument && proposal.submitPath) {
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
            setRebase({ governing: detail.effectiveVersion });
            setConfirmBase(false);
            setShowComparison(false);
          }
        }
      }
    } finally { setSaving(false); }
  }

  if (receipt) return <div className="draft-receipt">
    <section className="draft-stage positive" aria-label="In review">
      <div><span className="draft-stage-state">In review</span><h2 ref={receiptHeading} tabIndex={-1}>Version {receipt.candidate.number} sent for review</h2>
        <p>An authorized reviewer can open your exact candidate. {comparisonBase && `Version ${comparisonBase.number} stays in force.`}</p></div>
      <div className="draft-stage-actions"><a className="primary-action" href={receipt.reviewPath}>View review</a>
        <CopyText text={receipt.reviewLink} label="Copy review link" confirmation="Review link copied." /></div>
    </section>
    <section className="draft-review"><h2>Submitted draft</h2><p>{rationale}</p>
      <div className="draft-stage-actions"><a href={receipt.candidate.path}>Read candidate v{receipt.candidate.number}</a>
        {comparisonBase && <a href={comparisonBase.path}>Read version {comparisonBase.number} in force</a>}</div>
    </section>
  </div>;

  const TextGroup = votingRules ? 'details' : 'div';
  return <>{policyAmendment && votingRules && !needsRebase && <PolicyAmendmentHeading base={comparisonBase ?? undefined} edition={candidate} rules={votingRules}
    toggle={sampleView ? undefined : () => setVotingMethod(votingRules.aggregation.method === 'weighted_class_share' ? 'chamber_consent' : 'weighted_class_share')} />}
  <form id={formId} className={`draft-editor${newDocument ? ' first-edition' : ''}${votingRules ? ' policy-draft' : ''}${policyAmendment ? ' policy-amendment' : ''}${editorHidden ? ' comparing' : ''}`} onSubmit={save} hidden={sampleView}>
    {showComparison && <section className="draft-review draft-full-comparison" aria-label={deliberationPath ? 'Replace candidate' : 'Review your draft changes'}>
      <div className="draft-stage positive">
        <div><h2 ref={comparisonHeading} tabIndex={-1}>{deliberationPath ? 'Replace candidate' : 'Review your draft changes'}</h2>
          <p>{deliberationPath ? 'Review the differences before switching the discussion to the replacement.' : 'Compare the full text before sending it for review.'}</p></div>
        <button className="secondary-action" type="button" onClick={() => setShowComparison(false)}>Back to editing</button>
      </div>
      <h2>Changes from {reviewBase ? `v${reviewBase.number}` : 'the original text'}</h2>
      <SectionChangeCount changes={changes} />
      <SectionDiff changes={changes} baseNumber={reviewBase?.number} />
      {error && <p role="alert">{error}</p>}
      {deliberationPath ? <div className="draft-stage positive">
        <div><h2>Switch deliberation to the replacement?</h2>
          <p>Earlier arguments remain with v{candidate?.number}.</p>
          {rationaleField}
        </div>
        <div className="draft-stage-actions">{saveReview}<a href={deliberationPath}>Keep v{candidate?.number} in deliberation</a></div>
      </div> : <div className="draft-stage-actions">{saveReview}</div>}
    </section>}
    {needsRebase && rebase && <StaleRevision base={current} governing={rebase.governing}
      saved={replacement ? replacement.saved : candidate} active={active}
      continueDraft={() => { setConfirmBase(true); setError(''); }} />}
    <fieldset disabled={saving} className="draft-fields" hidden={editorHidden}>
      {newDocument && <h2>Document</h2>}
      {!strategyRevision && !votingRules && !focusedReplacement && editorMetadata}
      {votingRules && <VotingRuleFields rules={votingRules} update={setVotingRules} setMethod={setVotingMethod} />}
      <TextGroup className="draft-wording">
      {votingRules ? <summary>Policy document text</summary> : !newDocument &&
        <h2>{focusedReplacement ? 'Revise the wording' : documentType === 'strategy' ? 'Strategy text' : 'Document text'}</h2>}
      {votingRules && editorMetadata}
      {(!newDocument || sections.length > 1) && <div className="section-tools">
        <label>Section to edit<select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
          {sections.map((section, index) => <option key={index} value={index}>{index + 1}. {section.heading || (index === 0 ? 'Introduction' : 'Untitled section')}</option>)}
        </select></label>
        <details><summary>Section actions</summary>
          <button type="button" onClick={addSection}>Add section</button>
          <button type="button" disabled={selected === 0} onClick={() => moveSection(-1)}>Move earlier</button>
          <button type="button" disabled={selected === sections.length - 1} onClick={() => moveSection(1)}>Move later</button>
          <button type="button" disabled={sections.length === 1} onClick={() => {
            setSections(sections.filter((_, index) => index !== selected));
            setSelected(Math.max(0, selected - 1));
          }}>Remove section</button>
        </details>
      </div>}
      <label className="draft-section-heading">Section heading<input value={active.heading} placeholder={newDocument && sections.length === 1 ? 'Name the first section' : undefined}
        onChange={(event) => updateSection({ heading: event.target.value })} /></label>
      <label>Section text<textarea rows={newDocument ? 5 : 7} value={active.body} onChange={(event) => updateSection({ body: event.target.value })} /></label>
      {newDocument && sections.length === 1 && <button className="add-draft-section" type="button" onClick={addSection}>Add section</button>}
      {targets.map((target) => <details className="draft-target" key={target.measureId}>
        <summary>Change draft target for {measures.find((item) => item.id === target.measureId)?.title ?? target.measureId}</summary>
        <TargetField target={target} unit={measures.find((item) => item.id === target.measureId)?.unit} apply={updateTarget} />
      </details>)}
      {measures.filter(({ id }) => !targets.some(({ measureId }) => measureId === id)).map((measure) =>
        <details className="draft-target" key={measure.id}>
          <summary>Set draft target for {measure.title}</summary>
          <TargetField target={{ measureId: measure.id, target: '' }} unit={measure.unit} apply={updateTarget} />
        </details>)}
      {!newDocument && !strategyRevision && !focusedReplacement && summaryField}
      {policyAmendment && relatedRecords}
      </TextGroup>
      {strategyRevision && <><details className="draft-wording">
        <summary>Summary and related records</summary>{editorMetadata}{summaryField}{relatedRecords}
      </details>{rationaleField}</>}
      {focusedReplacement && <>
        <details className="draft-wording"><summary>Summary and related records</summary>{editorMetadata}{summaryField}{relatedRecords}</details>
        {rationaleField}
        <div className="draft-stage-actions">
          {deliberationPath ? reviewComparisonTrigger : saveReview}
          <button className="secondary-action" type="submit" value="draft">Save draft</button>
          {deliberationPath && <a href={deliberationPath}>Return to deliberation</a>}
        </div>
        {error && <p role="alert">{error}</p>}
      </>}
    </fieldset>
    <fieldset className="draft-review" disabled={saving} hidden={editorHidden}>
      {newDocument && <><h2>Review details</h2><p>Your reviewer will see the first edition and your rationale.</p></>}
      {votingRules && <h2>Review handoff</h2>}
      {policyAmendment && <p>Members vote on this amendment under the cooperative policy in force for its ballot.</p>}
      {focusedReplacement && (deliberationPath ? <><h2>Version {candidate?.number} is still in deliberation</h2>
        <p>Saving a draft keeps the current discussion open.</p><a href={deliberationPath}>Open deliberation</a></> : replacement?.reviewNote && <>
        <h2>Review note on v{candidate?.number}</h2>
        <p>{replacement.reviewNote.author} · <time dateTime={replacement.reviewNote.date}>{membershipTime(replacement.reviewNote.date)}</time></p>
        <blockquote>{replacement.reviewNote.text}</blockquote>
        <a href={candidate?.path}>Read candidate v{candidate?.number}</a>
      </>)}
      {reviewBase && !focusedReplacement && !policyAmendment && <><h2>Changes from v{reviewBase.number}</h2>
        <SectionChangeCount changes={changes} />
        {changes.length > 0 && <ul>{changes.map((item, index) => <li key={index}>{item.label} <strong className={`section-kind ${item.kind.toLowerCase()}`}>{item.kind}</strong></li>)}</ul>}
        {reviewComparisonTrigger}
      </>}
      {!strategyRevision && !focusedReplacement && <>{rationaleField}{!policyAmendment && relatedRecords}</>}
      {proposal?.submitPath && !policyAmendment && <p>{newDocument ? 'Version 1' : 'Your candidate'} will go to an authorized reviewer.</p>}
      {error && !focusedReplacement && <p role="alert">{error}</p>}
      {!replacement && !formId && <button className="secondary-action" type="submit" value="draft">{saving ? 'Saving…' : 'Save draft'}</button>}
      {policyAmendment ? <div className="draft-stage-actions">
        {!focusedReplacement && saveReview}
        {formId && <button className="secondary-action" type="submit" value="draft">Save draft</button>}
        {votingRules && policySandbox && <button ref={sampleTrigger} className="add-draft-section" type="button" onClick={() => setSampleView(true)}>Test draft with sample votes</button>}
      </div> : <>{!focusedReplacement && saveReview}
        {votingRules && policySandbox && <button ref={sampleTrigger} className="add-draft-section" type="button" onClick={() => setSampleView(true)}>Test draft with sample votes</button>}</>}
    </fieldset>
  </form>{votingRules && policySandbox && sampleView && <DraftVotingSandbox rules={votingRules} csrf={csrf} endpoint={policySandbox} edition={candidate?.number}
    close={() => { setSampleView(false); requestAnimationFrame(() => sampleTrigger.current?.focus()); }}
    action={policyAmendment && proposal?.submitPath && formId && <button form={formId} className="primary-action" type="submit" value="review"
      disabled={saving || incomplete}>Send for review</button>} />}</>;
}

function StaleRevision({ base, governing, saved, active, continueDraft }: {
  base?: BookEdition; governing: BookEdition | null; saved?: BookEdition; active: BookSection; continueDraft: () => void;
}) {
  const headingId = useId();
  const currentWording = governing && bookSections(governing.bodyMarkdown).find(({ heading }) => heading === active.heading)?.body;
  const savedWording = saved && bookSections(saved.bodyMarkdown).find(({ heading }) => heading === active.heading)?.body;
  const comparePath = base && governing && `${governing.path}?${new URLSearchParams({ tab: 'changes', baseVersionId: base.id })}`;
  return <div className="stale-revision">
    <div className="draft-stage attention">
      <div><h2>{governing ? `Version ${governing.number} took effect while you were editing` : 'The governing base changed'}</h2>
        <p>{saved ? `Your v${saved.number} draft is saved. ` : 'Your draft wording is preserved in this editor. '}
          Review the current edition and bring forward the changes you still want to propose.</p></div>
      <button className="primary-action" type="button" onClick={continueDraft}>
        {governing ? `Start a draft from v${governing.number}` : 'Continue with the new base'} <span aria-hidden="true">→</span>
      </button>
    </div>
    <section className="draft-review stale-comparison" aria-labelledby={headingId}>
      <h2 id={headingId}>Compare before you continue</h2>
      <dl className="stale-versions">
        {base && <div><dt>Original base</dt><dd><a href={base.path}>v{base.number} · Earlier edition</a></dd></div>}
        {governing && <div><dt>Edition in force</dt><dd><a href={governing.path}>v{governing.number} · Current edition</a></dd></div>}
        {saved && <div><dt>Your saved work</dt><dd>v{saved.number} draft{base && ` · Based on v${base.number}`}</dd></div>}
      </dl>
      <div className="stale-wording">
        <div><h3>{governing ? `What v${governing.number} changes` : 'Current version wording'}</h3><p>{currentWording || 'This section is absent from the current edition.'}</p></div>
        <div><h3>{saved && savedWording === active.body ? `Your saved v${saved.number} wording` : 'Your draft wording'}</h3><p>{active.body}</p></div>
      </div>
      {(saved || comparePath) && <div className="draft-stage-actions stale-links">
        {saved && <a href={saved.path}>Read the saved draft</a>}
        {base && governing && comparePath && <a href={comparePath}>Compare official v{base.number} and v{governing.number}</a>}
      </div>}
    </section>
  </div>;
}

function TargetField({ target, unit, apply }: { target: MeasureTarget; unit?: string; apply: (target: MeasureTarget) => void }) {
  const [proposed, setProposed] = useState(target.target);
  const [comparison, setComparison] = useState<TargetComparison | ''>(target.comparison ?? '');
  return <div className="target-field">
    <label>Proposed target{unit && ` in ${unit}`}<input inputMode="decimal" value={proposed} onChange={(event) => setProposed(event.target.value)} /></label>
    <label>Target comparison<select aria-label="Target comparison" value={comparison} onChange={(event) => setComparison(event.target.value as TargetComparison | '')}>
      <option value="" disabled>Choose comparison</option>
      {Object.entries(comparisonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <button type="button" className="primary-action" disabled={(!comparison && proposed !== target.target) || !/^-?(0|[1-9]\d{0,17})(\.\d{1,9})?$/.test(proposed)} onClick={() => apply({ ...target, target: proposed, ...(comparison && { comparison }) })}>Apply to draft</button>
  </div>;
}
