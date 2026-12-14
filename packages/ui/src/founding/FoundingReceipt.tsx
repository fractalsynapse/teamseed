import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { DraftSection, Snapshot } from '../../../founding/src/draft-model.ts';
import type { FoundingEdition, FoundingReceipt as ReceiptRecord } from '../../../founding/src/model.ts';
import type { RecordedInputs } from '../../../founding/src/redesign-model.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { readDraftUrl, type SetupEndpoints } from './draft-browser.ts';
import { useRecordedPurposes } from './recorded-purposes.ts';
import { SetupTitle } from './setup-controls.tsx';
import { useDraftResource } from './useDraftResource.ts';
import '../disclosure.css';
import './founding-receipt.css';

type Chamber = Pick<RecordedInputs['chambers'][number], 'chamberId' | 'name' | 'sections'>;
type Admission = NonNullable<ReceiptRecord['chamberAdmissions']>[number];
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const admissionLabels = { unconfigured: 'Admissions not set up', human_review: 'Human review', connection_required: 'Connection needed' };
const articleMarker = /^Article [IVXLCDM]+\./;
const chapterLabel = (label: string) => label.replace(/^(Article [IVXLCDM]+)\. /, '$1 · ').replace(/(\p{L})'/gu, '$1’');
const isArticle = (section: DraftSection) => section.entryKind === 'article' || articleMarker.test(section.label);

function sectionGroups(links: Chamber['sections'], index: ReadonlyMap<string, DraftSection>) {
  const groups = new Map<string, { title?: string; links: (Chamber['sections'][number] & { number?: string; label: string })[] }>();
  const known = links.map((link, fallback) => ({ link, fallback, section: index.get(link.sectionId) }))
    .sort((left, right) => (left.section?.position ?? Number.MAX_SAFE_INTEGER) - (right.section?.position ?? Number.MAX_SAFE_INTEGER));
  for (const { link, section, fallback } of known) {
    let parent = section;
    while (parent?.parentId && !isArticle(parent)) parent = index.get(parent.parentId);
    const article = parent && isArticle(parent) ? parent : undefined;
    const key = article?.id ?? '';
    let group = groups.get(key);
    if (!group) {
      group = { title: article && chapterLabel(article.label), links: [] };
      groups.set(key, group);
    }
    const number = section?.displayNumber && !isArticle(section) ? `§${section.displayNumber}` : undefined;
    const label = (number && section?.title) || section?.label || `Read linked bylaw section ${fallback + 1}`;
    group.links.push({ ...link, number, label });
  }
  return groups;
}

function GoverningRecord({ edition, kind, configuration }: { edition: FoundingEdition; kind: 'bylaws' | 'voting policy'; configuration?: string }) {
  const bylaws = kind === 'bylaws';
  return <section className="receipt-card governing-record">
    <div className="card-heading"><h2>{bylaws ? 'Founding bylaws' : 'Voting policy'}</h2><span className="version">v{edition.editionNumber}</span></div>
    <p className="record-date">{bylaws ? 'Ratified' : 'Approved'} <time dateTime={edition.ratifiedOn}>{date.format(new Date(edition.ratifiedOn))}</time></p>
    <div className="record-links"><a href={edition.path}>{`Read ${kind}`}</a>
      {configuration ? <a href={configuration}>Read exact configuration</a> :
        edition.sourceDraftPath && <a href={edition.sourceDraftPath}>Read founding draft {edition.sourceDraftNumber}</a>}
    </div>
    <details className="disclosure approval"><summary>Approval reference <span className="disclosure-chevron" aria-hidden="true" /></summary>
      <p>{edition.ratificationReference}</p></details>
  </section>;
}

function AdmissionStatus({ state }: { state?: Admission['state'] }) {
  return state && <span className={`status ${state === 'human_review' ? 'ready' : state === 'connection_required' ? 'waiting' : ''}`}>{admissionLabels[state]}</span>;
}

function ReceiptDisclosure({ id, kind, summary, children }: {
  id: string; kind: 'chamber' | 'article'; summary: ReactNode; children: ReactNode;
}) {
  return <details className={`disclosure receipt-disclosure ${kind}`} data-receipt-disclosure={id}>
    <summary className={`${kind}-summary`}>{summary}<span className="disclosure-chevron" aria-hidden="true" /></summary>
    {children}
  </details>;
}

function ChamberRecord({ chamber, state, definitions, edition, savePosition }: {
  chamber: Chamber; state?: Admission['state']; definitions: ReadonlyMap<string, DraftSection>; edition: number; savePosition: () => void;
}) {
  const count = chamber.sections.length;
  if (!count) return <div className="chamber chamber-summary">
    <span className="chamber-name"><strong>{chamber.name}</strong><span>No linked bylaw sections</span></span><AdmissionStatus state={state} />
  </div>;
  return <ReceiptDisclosure id={chamber.chamberId} kind="chamber" summary={<>
    <span className="chamber-name"><strong>{chamber.name}</strong>
      <span className="when-closed">Show {count} linked {count === 1 ? 'section' : 'sections'}</span>
      <span className="when-open">Hide linked sections</span>
    </span>
    <AdmissionStatus state={state} />
  </>}>
    <div className="chamber-content">
      <p className="citation-note">Linked sections in Founding bylaws · v{edition}</p>
      <div className="articles">{[...sectionGroups(chamber.sections, definitions)].map(([key, group]) => {
        const links = <ul className="article-links">{group.links.map(link => <li key={link.sectionId}>
          <a href={link.path} className={link.number ? 'numbered-clause' : undefined} onClick={savePosition}>
            {link.number && <span>{link.number}</span>}{link.label}
          </a>
        </li>)}</ul>;
        return group.title
          ? <ReceiptDisclosure key={key} id={`${chamber.chamberId}/${key}`} kind="article" summary={<>
            <strong>{group.title}</strong><span className="article-count">{group.links.length} {group.links.length === 1 ? 'section' : 'sections'}</span>
          </>}>{links}</ReceiptDisclosure>
          : <div className="article" key={key}>{links}</div>;
      })}</div>
    </div>
  </ReceiptDisclosure>;
}

type SavedPosition = { receiptId: string; open: string[]; top: number };

export function FoundingReceipt({ receipt, endpoints, logo, canInvite, membershipDirectory, help }: {
  receipt: ReceiptRecord; endpoints: SetupEndpoints;
  logo: string; canInvite: boolean; membershipDirectory?: string; help?: ReactNode;
}) {
  const inputs = receipt.recordedInputs;
  const sourceId = inputs && receipt.bylaws.sourceDraftId;
  const source = useDraftResource<Snapshot>(sourceId ? readDraftUrl(endpoints, 'bylaws', sourceId) : undefined);
  const purposeRecords = useRecordedPurposes(endpoints.edition, inputs);
  const purposeMarkdown = purposeRecords?.purposeMarkdown;
  const purposeHtml = useMemo(() => purposeMarkdown && renderBookMarkdown(purposeMarkdown, 'founding-purpose-').html, [purposeMarkdown]);
  const definitions = useMemo(() => new Map(source.data?.document.sections.map(section => [section.id, section])), [source.data]);
  const registry = new Map<string, Chamber>(inputs?.chambers.map(chamber => [chamber.chamberId, chamber]));
  const statuses = new Map(receipt.chamberAdmissions?.map(chamber => [chamber.chamberId, chamber.state]));
  for (const { chamberId, name } of receipt.chamberAdmissions ?? []) {
    if (!registry.has(chamberId)) registry.set(chamberId, { chamberId, name, sections: [] });
  }
  const chambersRef = useRef<HTMLDivElement>(null);
  const exactLabelsReady = (!sourceId || Boolean(source.data || source.error)) && (!inputs || Boolean(purposeRecords));

  function savePosition() {
    const open = Array.from(chambersRef.current?.querySelectorAll<HTMLDetailsElement>('details[open][data-receipt-disclosure]') ?? [],
      node => node.dataset.receiptDisclosure ?? '');
    const position: SavedPosition = { receiptId: receipt.id, open, top: window.scrollY };
    window.history.replaceState({ ...window.history.state, foundingReceipt: position }, '');
  }

  useEffect(() => {
    if (!exactLabelsReady) return;
    const position: SavedPosition | undefined = window.history.state?.foundingReceipt;
    if (position?.receiptId !== receipt.id) return;
    for (const disclosure of chambersRef.current?.querySelectorAll<HTMLDetailsElement>('details[data-receipt-disclosure]') ?? []) {
      if (position.open.includes(disclosure.dataset.receiptDisclosure ?? '')) disclosure.open = true;
    }
    const frame = window.requestAnimationFrame(() => window.scrollTo(0, position.top));
    return () => window.cancelAnimationFrame(frame);
  }, [receipt.id, exactLabelsReady]);

  return <div className="founding-receipt">
    <header className="receipt-top"><div className="receipt-masthead">
      <a href="/setup" className="receipt-brand"><img src={logo} width={28} height={28} alt="" />{receipt.organizationName}</a>
      <span className="setup-label">Setup</span>
    </div></header>
    <main id="main" className="receipt">
      <header className="receipt-intro">
        <div className="intro-copy"><SetupTitle title="Founding receipt" help={help} tabIndex={-1} />
          <p>Your cooperative is ready. The bylaws and voting policy are in force.</p></div>
        <dl className="receipt-meta">
          <div><dt>Recorded by</dt><dd>{receipt.recordedBy}</dd></div>
          <div><dt>Effective</dt><dd><time dateTime={receipt.recordedAt}>{membershipDeadline(receipt.recordedAt)}</time></dd></div>
        </dl>
        <div className="next-actions">
          {membershipDirectory && <a className="primary-action" href={membershipDirectory}>Manage people &amp; memberships <span aria-hidden="true">→</span></a>}
          {canInvite && <a href={receipt.invitationPath}>Invite a member</a>}
          <a href={receipt.workspacePath}>Open workspace</a>
        </div>
      </header>
      <div className="record-grid">
        <GoverningRecord edition={receipt.bylaws} kind="bylaws" />
        <GoverningRecord edition={receipt.policy} kind="voting policy" configuration={inputs?.configurationPath} />
      </div>
      {(inputs || registry.size > 0) && <div className="inputs-grid">
        {inputs && <div className="purpose-stack">
          <section className="receipt-card purpose-card">
            <h2>Purpose</h2>
            {purposeHtml ? <div className="purpose-markdown" dangerouslySetInnerHTML={{ __html: purposeHtml }} />
              : <div className="record-links"><a href={inputs.purpose.path}>Read purpose</a></div>}
          </section>
          <section className="receipt-card objectives-card">
            <h2>Objectives</h2>
            {inputs.objectives.length ? <ul className="record-list">{inputs.objectives.map(({ objectiveId, edition }, index) =>
              <li key={objectiveId}><a href={edition.path}>{purposeRecords?.objectiveTitles[index] ?? `Read objective ${index + 1}`}</a></li>)}</ul>
              : <p className="objectives-empty">No objectives were recorded.</p>}
          </section>
        </div>}
        {registry.size > 0 && <section className="receipt-card chambers-card">
          <header className="card-heading"><h2>Chambers</h2>
            {receipt.chamberAdmissions && <a href="/work/admin/chambers">Manage chamber admissions</a>}</header>
          <div ref={chambersRef} className="chambers">
            {[...registry.values()].map(chamber => <ChamberRecord key={chamber.chamberId} chamber={chamber}
              state={statuses.get(chamber.chamberId)} definitions={definitions} edition={receipt.bylaws.editionNumber} savePosition={savePosition} />)}
          </div>
        </section>}
      </div>}
    </main>
  </div>;
}
