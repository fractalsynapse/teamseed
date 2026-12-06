import { useRef, useState, type FormEvent } from 'react';
import { expandPath } from '../../../contracts/src/path.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { comparisonLabels, type MeasureTarget, type TargetComparison } from '../../../contracts/src/measure-target.ts';
import { applyEditionTargets } from '../../../knowledge/src/targets.ts';
import { bookSections, compareSections, joinBookSections, type BookSection } from './book-sections.ts';
import { DraftVotingSandbox, VotingRuleFields } from './VotingRuleFields.tsx';
import { DraftRelatedRecords } from './DraftRelatedRecords.tsx';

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
  proposal?: { createPath: string; submitPath?: string; initialRationale?: string; replacement?: { proposalId: string; path: string; rationale: string; rebase?: { governing: BookEdition | null } } };
};

class DraftProblem extends Error {
  readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

export function DraftEditor({ current, candidate, type, parentOptions, measures, csrf, createPath, versionPath, documentPath,
  relatedRecordsPath, exactDocumentPath, proposal, policySandbox, formId }: Props) {
  const starting = candidate ?? current;
  const replacement = proposal?.replacement;
  const [title, setTitle] = useState(starting?.title ?? '');
  const [documentType, setType] = useState(type ?? '');
  const [summary, setSummary] = useState(starting?.summary ?? '');
  const [criterion, setCriterion] = useState(starting?.successCriterion ?? '');
  const [votingRules, setVotingRules] = useState(starting?.votingRules);
  const [parent, setParent] = useState(starting?.ogsm?.parent?.documentId ?? '');
  const [sections, setSections] = useState<BookSection[]>(() => bookSections(starting?.bodyMarkdown ?? ''));
  const [selected, setSelected] = useState(0);
  const [targets, setTargets] = useState(starting?.measureTargets ?? []);
  const [related, setRelated] = useState(() => starting?.links.filter(({ relation }) => relation !== 'serves_goal' && relation !== 'serves_objective') ?? []);
  const [rationale, setRationale] = useState(replacement?.rationale ?? proposal?.initialRationale ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [recordId, setRecordId] = useState(starting?.documentId);
  const [rebase, setRebase] = useState(replacement?.rebase);
  const [confirmBase, setConfirmBase] = useState(false);
  const retries = useRef(new Map<string, string>());
  const active = sections[selected];
  const savedWording = joinBookSections(sections);
  const comparisonBase = rebase ? rebase.governing : current;
  const changes = comparisonBase ? compareSections(comparisonBase.bodyMarkdown, savedWording) : [];
  const parentType = documentType === 'goal' ? 'objective' : documentType === 'strategy' ? 'goal' : undefined;
  const summaryField = <label>{formId ? 'Summary' : 'Revision summary'}<textarea required rows={3} maxLength={8000} value={summary}
    onChange={(event) => setSummary(event.target.value)} /></label>;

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
      });
      if (!prepare || !proposal) {
        window.location.assign(result.path);
        return;
      }
      const next = replacement && candidate
        ? await write(expandPath(replacement.path, { proposalId: replacement.proposalId }), {
          expectedCandidateVersionId: candidate.id, candidateVersionId: result.id, rationale,
          ...(rebase ? { baseVersionId: rebase.governing?.id ?? null } : {}),
        })
        : await write(proposal.createPath, { documentId: id, baseVersionId: current?.id ?? null, candidateVersionId: result.id, title, rationale });
      const submitted = proposal.submitPath
        ? await write(expandPath(proposal.submitPath, { proposalId: next.id }), {
          candidateVersionId: next.candidateVersionId, expectedRevision: next.revision,
        }) : next;
      window.location.assign(submitted.reviewPath);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The draft could not be saved.');
      if (replacement && recordId && failure instanceof DraftProblem && failure.code === 'version_conflict') {
        const latest = await fetch(expandPath(documentPath, { documentId: recordId })).catch(() => null);
        if (latest?.ok) {
          const detail: { effectiveVersion: BookEdition | null } | null = await latest.json().catch(() => null);
          if (detail && detail.effectiveVersion?.id !== comparisonBase?.id) {
            setRebase({ governing: detail.effectiveVersion });
            setConfirmBase(false);
          }
        }
      }
    } finally { setSaving(false); }
  }

  return <><form id={formId} className="draft-editor" onSubmit={save}>
    <fieldset disabled={saving} className="draft-fields">
      {rebase && <div className="draft-target">
        <h2>The governing base changed</h2>
        <p>{rebase.governing ? <a href={rebase.governing.path}>Version {rebase.governing.number} is now in force.</a> : 'There is no edition in force.'} Your candidate wording is still in the editor.</p>
        <label className="confirm-base"><input type="checkbox" required checked={confirmBase} onChange={(event) => setConfirmBase(event.target.checked)} />Use the current governing base</label>
      </div>}
      {formId && <h2>Document</h2>}
      <div className="draft-identity">
        <label>Title<input required maxLength={240} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        {!starting && <label>Document type<select required value={documentType} disabled={Boolean(recordId)} onChange={(event) => { setType(event.target.value); setParent(''); }}>
          <option value="">Choose a document type</option>
          {['purpose', 'objective', 'goal', 'bylaw', 'strategy', 'policy', 'guide', 'report'].map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </select></label>}
      </div>
      {formId && summaryField}
      {parentType && <label>{parentType === 'goal' ? 'Goal' : 'Objective'}<select required value={parent} onChange={(event) => setParent(event.target.value)}>
        <option value="">Choose a {parentType}</option>
        {parentOptions.filter((option) => option.type === parentType).map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
      </select></label>}
      {documentType === 'goal' && <label>Success criterion<textarea required maxLength={8000} value={criterion} onChange={(event) => setCriterion(event.target.value)} /></label>}
      {votingRules && <VotingRuleFields rules={votingRules} update={setVotingRules} />}
      {!formId && <h2>Document text</h2>}
      {(!formId || sections.length > 1) && <div className="section-tools">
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
      <label>Section heading<input value={active.heading} placeholder={formId && sections.length === 1 ? 'Name the first section' : undefined}
        onChange={(event) => updateSection({ heading: event.target.value })} /></label>
      <label>Section text<textarea rows={7} value={active.body} onChange={(event) => updateSection({ body: event.target.value })} /></label>
      {formId && sections.length === 1 && <button className="add-draft-section" type="button" onClick={addSection}>Add section</button>}
      {targets.map((target) => <details className="draft-target" key={target.measureId}>
        <summary>Change draft target for {measures.find((item) => item.id === target.measureId)?.title ?? target.measureId}</summary>
        <TargetField target={target} unit={measures.find((item) => item.id === target.measureId)?.unit} apply={updateTarget} />
      </details>)}
      {measures.filter(({ id }) => !targets.some(({ measureId }) => measureId === id)).map((measure) =>
        <details className="draft-target" key={measure.id}>
          <summary>Set draft target for {measure.title}</summary>
          <TargetField target={{ measureId: measure.id, target: '' }} unit={measure.unit} apply={updateTarget} />
        </details>)}
      {!formId && summaryField}
    </fieldset>
    <fieldset className="draft-review" disabled={saving}>
      {formId && <><h2>Review details</h2><p>Your reviewer will see the first edition and your rationale.</p></>}
      {comparisonBase && <><h2>Changes from v{comparisonBase.number}</h2>
        {changes.length ? <ul>{changes.map((item, index) => <li key={index}>{item.label} <strong>{item.kind}</strong></li>)}</ul> : <p>Text changes appear here as you edit.</p>}
      </>}
      {proposal && <label>{formId ? 'Why are you proposing this?' : 'Proposal rationale'}<textarea rows={3} maxLength={8000} value={rationale}
        onChange={(event) => setRationale(event.target.value)} /></label>}
      {relatedRecordsPath && <DraftRelatedRecords records={related} update={setRelated} endpoint={relatedRecordsPath}
        exactDocumentPath={exactDocumentPath} recordId={recordId} limit={parent ? 99 : 100} />}
      {proposal?.submitPath && <p>Version 1 will go to an authorized reviewer.</p>}
      {error && <p role="alert">{error}</p>}
      {!replacement && !formId && <button className="secondary-action" type="submit" value="draft">{saving ? 'Saving…' : 'Save draft'}</button>}
      {proposal && <button className="primary-action" disabled={saving || Boolean(proposal.submitPath &&
        (!title.trim() || !documentType || !summary.trim() || !sections.some(({ body }) => body.trim()) || !rationale.trim()))}
        type="submit" value="review">{replacement ? 'Save and replace candidate' : proposal.submitPath ? 'Send for review' : 'Review proposal'}</button>}
    </fieldset>
  </form>{votingRules && policySandbox && <DraftVotingSandbox rules={votingRules} csrf={csrf} endpoint={policySandbox} />}</>;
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
