import { routePath } from "./contracts.mjs";

const effectiveAt = "2026-11-10T15:00:00Z";
const adoptedAt = "2026-11-09T15:00:00Z";
const publicAt = "2026-11-10T16:00:00Z";
const privateMarker = "Internal sandbox staffing assumptions";
export const fixturePeople = {
  "editor": { id: "person_editor", displayName: "Avery Chen", teams: ["team_operations"], member: true, editor: true },
  "member": { id: "person_member", displayName: "Morgan Lee", teams: ["team_operations"], member: true, editor: false },
};

export function seedSandbox(store) {
  const { get, run, transaction } = store;
  transaction(() => {
    if (get("SELECT id FROM settings WHERE id = 'sandbox_provenance'")) return;
    const strategy = "doc_supplier_onboarding";
    const objective = "doc_supplier_participation";
    const bylaw = "doc_member_admission";
    const records = [
      { id: "doc_purpose", type: "purpose", title: "Why we exist", version: "ver_purpose_1", slug: "purpose",
        summary: "Build and maintain open software for the people and organizations that depend on it.",
        body: "Fractal Synapse builds and maintains open software. Our employees, customers, suppliers, and investors help govern the cooperative that supports it." },
      { id: objective, type: "objective", title: "Supplier participation", version: "ver_supplier_participation_1",
        slug: "supplier-participation", summary: "Make it easier for suppliers to participate in the cooperative.",
        body: "Give prospective suppliers a clear application path and a point of contact." },
      { id: bylaw, type: "bylaw", title: "Member admission", version: "ver_member_admission_1", slug: "member-admission",
        summary: "How prospective members enter the cooperative in this sample.",
        body: "In this sandbox example, eligible applications go through the applicable admission process." },
      { id: strategy, type: "strategy", title: "Supplier onboarding", version: "ver_supplier_onboarding_3", number: 3,
        slug: "supplier-onboarding", summary: "Give prospective suppliers a clear path to participate in the cooperative.",
        body: "## Onboarding commitment\n\nReview complete supplier applications within **15 business days**. Give each applicant a point of contact and make the next step clear.\n\n## Scope\n\nThe member admission bylaw governs admission decisions.",
        links: [
          { relation: "serves_objective", target: { type: "document", id: objective, versionId: "ver_supplier_participation_1" } },
          { relation: "governed_by", target: { type: "document", id: bylaw, versionId: "ver_member_admission_1" } },
          { relation: "evidenced_by", target: { type: "document", id: "doc_staffing_notes" } },
        ] },
      { id: "doc_staffing_notes", type: "guide", title: "Staffing notes", version: "ver_staffing_notes_1",
        summary: privateMarker, body: "Restricted capacity evidence for the onboarding team.", teamId: "team_staff" },
    ];
    for (const item of records) {
      const doc = { id: item.id, type: item.type, title: item.title,
        teamId: item.teamId ?? null, visibility: item.teamId ? "team" : "organization" };
      run("INSERT INTO documents VALUES (?, ?)", item.id, JSON.stringify(doc));
      const version = {
        id: item.version, documentId: item.id, number: item.number ?? 1, parentVersionId: null,
        title: item.title, summary: item.summary, bodyMarkdown: item.body,
        links: item.links ?? [], authorId: null, createdAt: adoptedAt, effectiveAt,
        decisionId: null, measureTargets: [],
      };
      run("INSERT INTO versions VALUES (?, ?, ?, ?, ?)", item.version, item.id, version.number, effectiveAt, JSON.stringify(version));
      if (!item.slug) continue;
      const edition = {
        kind: "document", slug: item.slug, versionId: item.version, documentType: item.type,
        title: item.title, summary: item.summary, publishedAt: publicAt,
        publicPath: routePath("public-edition", { slug: item.slug }),
        editionPath: routePath("public-version", { slug: item.slug, versionId: item.version }),
        links: (item.links ?? []).flatMap(({ target }) => {
          const related = records.find(record => record.id === target.id && record.slug);
          return related ? [{ title: related.title, path: routePath("public-edition", { slug: related.slug }) }] : [];
        }),
        bodyMarkdown: item.body,
      };
      run("INSERT INTO publications VALUES (?, ?, ?, ?)", item.slug, item.version, publicAt, JSON.stringify(edition));
    }
    const previous = {
      id: "ver_supplier_onboarding_2", documentId: strategy, number: 2, parentVersionId: null,
      title: "Supplier onboarding", summary: "Establish a point of contact.",
      bodyMarkdown: "Review complete supplier applications within **20 business days**.", links: [],
      authorId: null, createdAt: "2026-10-09T15:00:00Z", effectiveAt: "2026-10-10T15:00:00Z",
      decisionId: null, measureTargets: [],
    };
    run("INSERT INTO versions VALUES (?, ?, ?, ?, ?)", previous.id, strategy, 2, previous.effectiveAt, JSON.stringify(previous));
    const provenance = { kind: "sandbox_fixture", effectiveAt, publishedAt: publicAt, source: "Teamseed supplier onboarding design fixture" };
    run("INSERT INTO settings VALUES (?, ?)", "sandbox_provenance", JSON.stringify(provenance));
  });
}
