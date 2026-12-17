import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { PoolClient } from 'pg';
import type { RecordedAdmission } from '../../../access/src/membership/admission-policy.ts';
import type { Principal } from '../../../access/src/principal.ts';
import { votingChamberKeys, validateVotingRules, type VotingRules } from '../../../governance/src/voting-rules.ts';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Json } from '../../../runtime/src/idempotency.ts';
import { indexDraftSections } from '../../../founding/src/draft-sections.ts';
import { sectionLayout, sectionText } from '../../../founding/src/section-layout.ts';
import type { DraftSection } from '../../../founding/src/draft-model.ts';
import { renderBookMarkdown } from '../reader-markdown.ts';
import { readBooks } from '../books.ts';
import { xmlKey, type XmlRecord } from './format.ts';
import type { XmlGraph } from './snapshots.ts';

export type TemplateInput = {
  title: string; sourceBylawVersionId: string; chamberIds: string[]; sourceVotingPolicyVersionId: string;
  substitutions?: { sectionId: string; markdown: string }[]; chamberNames?: { chamberId: string; name: string }[];
  guidanceMarkdown?: string;
};
type Chamber = { id: string; class: string; name: string; admission_mode: string | null;
  governing_sections: { sectionId: string; path: string }[];
  admission: RecordedAdmission | null };
const invalid = (message: string) => new OperationProblem(422, 'invalid_input', message);

export function remapVotingRules(rules: VotingRules, keys: ReadonlyMap<string, string>): VotingRules {
  const remap = (key: string) => {
    const mapped = keys.get(key);
    if (!mapped) throw invalid('Include every chamber referenced by both voting rules.');
    return mapped;
  };
  const chambers = rules.chambers.map(chamber => ({ ...chamber, class: remap(chamber.class) }));
  const { aggregation } = rules;
  return { ...rules, chambers, aggregation: aggregation.method === 'chamber_consent'
    ? { ...aggregation, requiredClasses: aggregation.requiredClasses.map(remap) }
    : { ...aggregation, classWeights: aggregation.classWeights.map(chamber => ({ ...chamber, class: remap(chamber.class) })) },
  ...(rules.bylawAmendment && { bylawAmendment: { ...rules.bylawAmendment,
    chambers: rules.bylawAmendment.chambers.map(chamber => ({ ...chamber, class: remap(chamber.class) })) } }) };
}

export function substituteTemplateClauses(bodyMarkdown: string, sections: DraftSection[], substitutions: ReadonlyMap<string, string>) {
  if (!substitutions.size) return { bodyMarkdown, sections };
  const body = sections.map(section => {
    const original = sectionText(bodyMarkdown, section);
    const changed = substitutions.get(section.id);
    if (changed === undefined) return original;
    const ending = /[\r\n]+$/.exec(original)?.[0] ?? '';
    return changed.replace(/[\r\n]+$/, '') + ending;
  }).join('');
  const before = sectionLayout(bodyMarkdown);
  const after = sectionLayout(body);
  if (after.length !== before.length || after.some((section, i) => section.level !== before[i].level
    || section.parentPosition !== before[i].parentPosition)) throw invalid('Keep the bylaw clause headings and order when replacing wording.');
  return { bodyMarkdown: body, sections: indexDraftSections(body, sections,
    sections.map(section => ({ position: section.position, sectionId: section.id }))) };
}

export async function templateGraph(publishing: Pick<PublishingDataAccess, 'versions'>, db: PoolClient, actor: Principal, input: TemplateInput, at: Date): Promise<XmlGraph> {
  const title = normalizeOrganizationName(input.title);
  if (!title) throw invalid('Enter a template name on one line.');
  const snapshot = await readBooks(publishing, db, actor, at);
  const versions = [...snapshot.books.values()].flatMap(book => {
    const edition = snapshot.effective(book.id);
    return edition ? [{ book, edition }] : [];
  });
  const bylaw = versions.find(({ book, edition }) => book.document_type === 'bylaw' && edition.id === input.sourceBylawVersionId);
  const policy = versions.find(({ book, edition }) => book.document_type === 'policy' && edition.id === input.sourceVotingPolicyVersionId);
  const rules = policy?.edition.content.votingRules;
  if (!bylaw || !policy || !rules) throw unavailableRecord();
  const { rows: [saved] } = await db.query<{ sections: DraftSection[] }>(`SELECT d.snapshot #> '{document,sections}' AS sections
    FROM founding_ratifications r JOIN founding_document_drafts d ON d.id=r.source_draft_id AND d.workspace_id=r.workspace_id
    WHERE r.workspace_id=$1 AND r.version_id=$2`, [actor.workspaceId, bylaw.edition.id]);
  const { rows: chambers } = await db.query<Chamber>(`SELECT id,class,name,admission_mode,governing_sections,admission FROM workspace_chambers
    WHERE workspace_id=$1 AND id=ANY($2::text[]) AND state='active' ORDER BY class`, [actor.workspaceId, input.chamberIds]);
  if (chambers.length !== input.chamberIds.length || !chambers.length) throw invalid('Choose active chambers from the governing registry.');
  const bodyMarkdown = bylaw.edition.content.bodyMarkdown;
  const originalSections = indexDraftSections(bodyMarkdown, saved?.sections);
  const substitutions = new Map<string, string>();
  for (const { sectionId, markdown } of input.substitutions ?? []) {
    const section = originalSections.find(row => row.id === sectionId || 'section_' + row.position === sectionId);
    if (!section || substitutions.has(section.id) || !markdown.trim()) throw invalid('Choose each reusable clause once.');
    substitutions.set(section.id, markdown);
  }
  const book = substituteTemplateClauses(bodyMarkdown, originalSections, substitutions);
  if ([...book.bodyMarkdown].length > 262144) throw invalid('The reusable bylaws are too long for founding setup.');
  const sections = new Map(book.sections.map(({ id, position }) => [id, 'section_' + position]));
  const rendered = renderBookMarkdown(bodyMarkdown).headings;
  function resolveSection(sourceId: string) {
    const label = rendered.find(entry => entry.id === sourceId)?.title;
    const candidates = label ? originalSections.filter(section => section.label === label) : [];
    const translated = sections.get(sourceId) ?? (candidates.length === 1 ? sections.get(candidates[0].id) : undefined);
    if (!translated) throw invalid('A selected chamber has a link outside the chosen bylaws edition.');
    return translated;
  }
  const classes = new Map(chambers.map(({ class: name }, index) => [name, 'chamber_' + (index + 1)]));
  if (votingChamberKeys(rules).some(key => !classes.has(key))) throw invalid('Include every chamber referenced by both voting rules.');
  const portableRules = remapVotingRules(rules, classes);
  validateVotingRules(portableRules);
  const names = new Map((input.chamberNames ?? []).map(({ chamberId, name }) => [chamberId, normalizeOrganizationName(name)]));
  if (names.size !== (input.chamberNames ?? []).length || [...names].some(([id, name]) => !name || !chambers.some(chamber => chamber.id === id))) {
    throw invalid('Use one valid portable name per selected chamber.');
  }
  const records: XmlRecord[] = [
    { id: 'bylaws', key: xmlKey('bylaw', 'bylaws'), title: 'Founding bylaws', kind: 'bylaw', markdown: book.bodyMarkdown,
      children: book.sections.map(section => {
        const id = sections.get(section.id)!;
        return { id, key: xmlKey('section', id), kind: 'section', title: section.label, ordinal: section.position,
          ...(section.parentId && { links: [{ relation: 'within_section', target: xmlKey('section', sections.get(section.parentId)!) }] }) };
      }) },
    ...chambers.map(chamber => {
      const id = classes.get(chamber.class)!;
      const currentAdmission = chamber.admission;
      const governing = (chamber.governing_sections ?? []).map(({ sectionId, path }) => {
        if (!path.includes('/versions/' + bylaw.edition.id + '#')) throw invalid('A chamber cites a different bylaw edition.');
        return resolveSection(sections.has(sectionId) ? sectionId : decodeURIComponent(path.split('#')[1] ?? ''));
      });
      const bylawPin = currentAdmission && currentAdmission.state !== 'unconfigured' ? currentAdmission.bylaw : undefined;
      if (bylawPin && bylawPin.versionId !== bylaw.edition.id) throw invalid('A chamber admission rule cites a different bylaw edition.');
      const admissionSection = bylawPin && resolveSection(bylawPin.sectionId);
      const pins = [...new Set([...governing, ...(admissionSection ? [admissionSection] : [])])];
      const links = pins.map(key => ({ relation: key === admissionSection ? 'admission_governed_by' : 'governed_by', target: xmlKey('section', key) }));
      const admission = currentAdmission?.state === 'connected_system' || currentAdmission?.state === 'connection_required' ? 'configure_connection'
        : currentAdmission?.state === 'human_review'
          ? currentAdmission.requiresDecision ? 'recorded_governance_decision' : 'administrator_review'
          : chamber.admission_mode ?? 'set_up_later';
      return { id, key: xmlKey('chamber', id), kind: 'chamber', title: names.get(chamber.id) ?? chamber.name, links,
        fields: [{ name: 'admission', value: admission }] };
    }),
    { id: 'voting_rules', key: xmlKey('voting_rule', 'voting_rules'), kind: 'voting_rule', title: 'Voting rules',
      fields: [{ name: 'rules', value: portableRules as Json }],
      links: [...classes.values()].map(id => ({ relation: 'governs', target: xmlKey('chamber', id) })) },
  ];
  if (input.guidanceMarkdown) records.push({ id: 'template_guidance', key: xmlKey('guidance', 'template_guidance'), kind: 'guidance', markdown: input.guidanceMarkdown });
  return { source: title, records, pins: [] };
}
