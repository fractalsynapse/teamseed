import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { routePath } from "./contracts.mjs";
import { forbidden, invalid, missing, Problem, unauthorized } from "./problem.mjs";
import { token } from "./store.mjs";

const typeNames = {
  purpose: "Purpose", objective: "Objective", bylaw: "Bylaw", strategy: "Strategy",
  policy: "Policy", guide: "Guide", report: "Report",
};

export function capability(actor, needed) {
  return actor?.capabilities.includes(needed) === true;
}

export function createKnowledge(store, { sandbox = false, now = () => new Date().toISOString() } = {}) {
  const { get, all, run, data } = store;
  const cursorKey = store.setting("cursor_key", token());

  function visible(actor, doc) {
    return actor?.member && doc && (!actor.targets?.length || actor.targets.includes(doc.id)) &&
      (doc.visibility === "organization" ? !actor.teamScope || actor.teamScope === doc.teamId
        : actor.teams.includes(doc.teamId) && (!actor.teamScope || actor.teamScope === doc.teamId));
  }

  function document(actor, id) {
    if (!actor) throw unauthorized();
    const doc = data(get("SELECT data FROM documents WHERE id = ?", id));
    if (!visible(actor, doc)) throw missing();
    if (!capability(actor, "knowledge:read") && !capability(actor, "knowledge:draft")) throw forbidden();
    return doc;
  }

  function effective(id, at = now()) {
    return data(get(`SELECT data FROM versions WHERE document_id = ? AND julianday(effective_at) <= julianday(?)
      ORDER BY julianday(effective_at) DESC, number DESC LIMIT 1`, id, at));
  }

  const inEffect = (version, at) => version.effectiveAt !== null && Date.parse(version.effectiveAt) <= Date.parse(at);

  function maySeeVersion(actor, version, at) {
    return version && (inEffect(version, at) || capability(actor, "knowledge:draft"));
  }

  function link(actor, entry, at) {
    if (entry.target.type !== "document") return undefined;
    const related = data(get("SELECT data FROM documents WHERE id = ?", entry.target.id));
    if (!visible(actor, related)) return undefined;
    const requested = entry.target.versionId
      ? data(get("SELECT data FROM versions WHERE document_id = ? AND id = ?", related.id, entry.target.versionId))
      : effective(related.id, at);
    if (!maySeeVersion(actor, requested, at)) return undefined;
    return {
      relation: entry.relation,
      target: entry.target,
      title: requested.title,
      path: entry.target.versionId ? routePath("document-version", { documentId: related.id, versionId: requested.id })
        : routePath("document", { documentId: related.id }),
    };
  }

  function edition(actor, version, active, at) {
    if (!maySeeVersion(actor, version, at)) throw missing();
    const path = routePath("document-version", { documentId: version.documentId, versionId: version.id });
    const status = version.effectiveAt === null ? "draft" : !inEffect(version, at) ? "adopted"
      : active?.id === version.id ? "in_force" : "historical";
    return {
      ...version, status, path,
      links: version.links.flatMap(entry => link(actor, entry, at) ?? []),
      citationUri: `teamseed://documents/${version.documentId}/versions/${version.id}`,
    };
  }

  function summary(doc, active) {
    return { ...doc, title: active?.title ?? doc.title, effectiveVersionId: active?.id ?? null,
      path: routePath("document", { documentId: doc.id }) };
  }

  function paginate(items, { cursor, limit = 30, ...filters }, actor, name, key = item => item.id) {
    const scope = JSON.stringify([name, actor?.id ?? null, actor?.teams ?? [], actor?.teamScope ?? null,
      actor?.capabilities ?? [], actor?.targets ?? [], filters]);
    const sign = value => createHmac("sha256", cursorKey).update(scope + "\n" + value).digest("base64url");
    let start = 0;
    if (cursor) {
      const [value, signature, extra] = cursor.split(".");
      const expected = Buffer.from(sign(value));
      const supplied = Buffer.from(signature ?? "");
      if (extra || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw invalid("Invalid cursor.");
      const after = Buffer.from(value, "base64url").toString("utf8");
      start = items.findIndex(item => key(item) === after) + 1;
      if (!start) throw invalid("This cursor no longer resolves. Start the list again.");
    }
    const results = items.slice(start, start + limit);
    let nextCursor = null;
    if (start + limit < items.length) {
      const value = Buffer.from(key(results.at(-1))).toString("base64url");
      nextCursor = value + "." + sign(value);
    }
    return { items: results, nextCursor };
  }

  function listDocuments(actor, filters = {}) {
    if (!actor) throw unauthorized();
    if (!capability(actor, "knowledge:read")) throw forbidden();
    const at = now();
    const query = filters.q?.toLocaleLowerCase();
    const items = all("SELECT data FROM documents ORDER BY id").map(data).flatMap(doc => {
      if (!visible(actor, doc) || (filters.teamId && filters.teamId !== doc.teamId) ||
          (filters.types?.length && !filters.types.includes(doc.type))) return [];
      const active = effective(doc.id, at);
      const versions = all("SELECT data FROM versions WHERE document_id = ? ORDER BY number DESC", doc.id).map(data);
      const view = filters.edition ?? "effective";
      const candidates = view === "effective" ? (active ? [active] : [])
        : versions.filter(version => maySeeVersion(actor, version, at) &&
          (view === "any" || (view === "draft" ? version.effectiveAt === null
            : inEffect(version, at) && version.id !== active?.id)));
      if (!candidates.length && !(view === "draft" && capability(actor, "knowledge:draft") && !versions.length)) return [];
      if (query && ![doc.title, ...candidates.flatMap(v => [v.title, v.summary])].some(text => text.toLocaleLowerCase().includes(query))) return [];
      return [summary(doc, active)];
    });
    return paginate(items, filters, actor, "documents");
  }

  function getDocument(actor, id, versionId) {
    const doc = document(actor, id);
    const at = now();
    const active = effective(id, at);
    const selected = versionId
      ? edition(actor, data(get("SELECT data FROM versions WHERE id = ? AND document_id = ?", versionId, id)), active, at)
      : active ? edition(actor, active, active, at) : null;
    return {
      document: summary(doc, active),
      effectiveVersion: active ? edition(actor, active, active, at) : null,
      selectedVersion: selected, links: selected?.links ?? [], openProposalIds: [],
      actions: capability(actor, "knowledge:draft") ? ["propose_revision"] : [],
    };
  }

  function getVersion(actor, documentId, versionId) {
    return getDocument(actor, documentId, versionId).selectedVersion;
  }

  function versions(actor, id, filters = {}) {
    document(actor, id);
    const at = now();
    const active = effective(id, at);
    const items = all("SELECT data FROM versions WHERE document_id = ? ORDER BY number DESC", id).map(data)
      .filter(version => maySeeVersion(actor, version, at))
      .map(version => {
        const { bodyMarkdown, links, measureTargets, votingRules, ...versionSummary } = edition(actor, version, active, at);
        return versionSummary;
      });
    return paginate(items, filters, actor, "versions:" + id);
  }

  function compare(actor, id, versionId, requestedBase) {
    const candidateVersion = getVersion(actor, id, versionId);
    const base = requestedBase ?? candidateVersion.parentVersionId;
    return { candidateVersion, baseVersion: base === null ? null : getVersion(actor, id, base) };
  }

  function newDocument(actor, input, key) {
    if (!actor) throw unauthorized();
    if (!actor.member || !capability(actor, "knowledge:draft") || actor.targets?.length) throw forbidden();
    const visibility = input.visibility ?? (input.teamId ? "team" : "organization");
    if ((input.teamId && !actor.teams.includes(input.teamId)) || (actor.teamScope && actor.teamScope !== input.teamId)) throw missing();
    if (visibility === "team" && !input.teamId) throw new Problem(422, "invalid_input", "Choose a team for a team document.");
    return store.idempotent(actor.id + ":createDocument", key, input, () => {
      const doc = { id: "doc_" + randomUUID(), title: input.title, type: input.type, visibility, teamId: input.teamId ?? null };
      run("INSERT INTO documents VALUES (?, ?)", doc.id, JSON.stringify(doc));
      run("INSERT INTO document_audit VALUES (?, ?, ?, ?, ?, ?)", "document_drafted", doc.id, null, actor.id, actor.sponsorId ?? null, now());
      return summary(doc, null);
    });
  }

  function draft(actor, id, input, key) {
    const doc = document(actor, id);
    if (!capability(actor, "knowledge:draft")) throw forbidden();
    return store.idempotent(actor.id + ":createDocumentVersion:" + id, key, input, () => {
      const at = now();
      const active = effective(id, at);
      if ((active?.id ?? null) !== input.baseVersionId) {
        throw new Problem(409, "version_conflict", "The governing edition changed. Read the current edition and reconcile your draft.",
          active ? { currentVersionId: active.id, nextPath: routePath("document", { documentId: id }) } : undefined);
      }
      if (input.votingRules !== undefined && doc.type !== "policy") {
        throw new Problem(422, "invalid_input", "Voting rules require a policy document.");
      }
      if (input.measureTargetChanges !== undefined && doc.type !== "strategy") {
        throw new Problem(422, "invalid_input", "Measure targets require a strategy document.");
      }
      if (input.measureTargetChanges?.length) {
        throw new Problem(503, "unavailable", "Measure target changes are available in the progress increment.");
      }
      for (const entry of input.links) {
        if (!link(actor, entry, at)) throw missing();
      }
      const inherited = (active?.links ?? []).filter(entry => !link(actor, entry, at));
      const number = get("SELECT COALESCE(MAX(number), 0) + 1 AS next FROM versions WHERE document_id = ?", id).next;
      const candidate = {
        id: "ver_" + randomUUID(), documentId: id, number, parentVersionId: input.baseVersionId,
        title: input.title, summary: input.summary, bodyMarkdown: input.bodyMarkdown,
        links: [...input.links.map(({ relation, target }) => ({ relation, target })), ...inherited],
        authorId: actor.id, createdAt: at, effectiveAt: null, decisionId: null,
        measureTargets: active?.measureTargets ?? [],
        ...(input.votingRules === undefined ? {} : { votingRules: input.votingRules }),
      };
      run("INSERT INTO versions VALUES (?, ?, ?, NULL, ?)", candidate.id, id, number, JSON.stringify(candidate));
      run("INSERT INTO document_audit VALUES (?, ?, ?, ?, ?, ?)", "version_drafted", id, candidate.id, actor.id, actor.sponsorId ?? null, at);
      return edition(actor, candidate, active, at);
    });
  }

  function listPublic(filters = {}) {
    const query = filters.q?.toLocaleLowerCase();
    const allEditions = all("SELECT data FROM publications WHERE julianday(published_at) <= julianday(?) ORDER BY slug, julianday(published_at) DESC, version_id DESC", now()).map(data);
    const editions = [...new Map(allEditions.toReversed().map(e => [e.slug, e])).values()].sort((a,b) => a.slug.localeCompare(b.slug));
    const items = editions.filter(edition => (!filters.type || edition.documentType === filters.type) &&
      (!filters.kind || edition.kind === filters.kind) &&
      (!query || [edition.title, edition.summary].some(text => text.toLocaleLowerCase().includes(query))))
      .map(({ links, bodyMarkdown, ...edition }) => edition);
    return paginate(items, filters, null, "publications", item => item.slug);
  }

  function getPublic(slug, versionId) {
    const row = versionId
      ? get("SELECT data FROM publications WHERE slug = ? AND version_id = ? AND julianday(published_at) <= julianday(?)", slug, versionId, now())
      : get("SELECT data FROM publications WHERE slug = ? AND julianday(published_at) <= julianday(?) ORDER BY julianday(published_at) DESC, version_id DESC LIMIT 1", slug, now());
    if (!row) throw missing();
    return data(row);
  }

  function search(actor, filters = {}) {
    if (!actor) throw unauthorized();
    if (!capability(actor, "knowledge:read")) throw forbidden();
    const at = now();
    const query = filters.q?.toLocaleLowerCase();
    const view = filters.edition ?? "effective";
    const hits = filters.kind && filters.kind !== "document" ? [] : all("SELECT data FROM documents ORDER BY id")
      .map(data).flatMap(doc => {
        if (!visible(actor, doc) || (filters.teamId && filters.teamId !== doc.teamId)) return [];
        const active = effective(doc.id, at);
        const candidates = view === "effective" ? (active ? [active] : [])
          : all("SELECT data FROM versions WHERE document_id = ? ORDER BY number DESC", doc.id).map(data)
            .filter(v => maySeeVersion(actor, v, at) && (view === "any" ||
              (view === "draft" ? v.effectiveAt === null
                : inEffect(v, at) && v.id !== active?.id)));
        return candidates.filter(v => !query || [v.title, v.summary].some(text => text.toLocaleLowerCase().includes(query)))
          .map(v => ({ target: { type: "document", id: doc.id, versionId: v.id }, title: v.title,
            stateLabel: typeNames[doc.type] + " · v" + v.number,
            path: routePath("document-version", { documentId: doc.id, versionId: v.id }) }));
      });
    return paginate(hits, filters, actor, "search", item => item.target.versionId);
  }

  function publicSite() {
    return {
      name: "Fractal Synapse",
      summary: "Fractal Synapse builds and maintains open software. Our employees, customers, suppliers, and investors help govern the cooperative that supports it.",
      offerings: [{ title: "Open software", summary: "Learn how Fractal Synapse builds and maintains shared software.", path: "/purpose" }],
      participation: [{ title: "Cooperative membership", summary: "Explore how the cooperative governs Fractal Synapse.", path: "/cooperative/membership" }],
    };
  }

  function home(actor) {
    const tasks = capability(actor, "knowledge:draft") ? all(`SELECT v.data, d.data AS doc FROM versions v
      JOIN documents d ON d.id = v.document_id WHERE v.effective_at IS NULL ORDER BY v.number DESC`)
      .filter(row => visible(actor, JSON.parse(row.doc))).map(data)
      .filter(v => v.authorId === actor.id)
      .map(v => ({ kind: "draft", title: v.title, path: routePath("document-version", { documentId: v.documentId, versionId: v.id }),
        targetId: v.documentId, versionId: v.id, dueAt: null })) : [];
    return { tasks, resumePath: actor.member ? null : routePath("account") };
  }

  function teams(actor, filters) {
    const items = actor.teams.map(id => ({ id, name: id === "team_operations" ? "Operations" : id,
      description: sandbox ? "Teamseed sandbox work." : "Fractal Synapse workspace team.",
      path: routePath("team", { teamId: id }) }));
    return paginate(items, filters, actor, "teams");
  }

  return {
    getPublicSite: () => publicSite(),
    listPublicRecords: (_, args) => listPublic(args.query),
    getPublicRecord: (_, args) => getPublic(args.path.slug, args.query.versionId),
    getWorkHome: actor => home(actor),
    search: (actor, args) => search(actor, args.query),
    listTeams: (actor, args) => teams(actor, args.query),
    getTeam: (actor, args) => {
      const id = args.path.teamId;
      if (!actor.teams.includes(id)) throw missing();
      return { id, name: id === "team_operations" ? "Operations" : id,
        description: sandbox ? "Teamseed sandbox work." : "Fractal Synapse workspace team.",
        path: routePath("team", { teamId: id }) };
    },
    listDocuments: (actor, args) => listDocuments(actor, args.query),
    getDocument: (actor, args) => getDocument(actor, args.path.documentId, args.query.versionId),
    listDocumentVersions: (actor, args) => versions(actor, args.path.documentId, args.query),
    getDocumentVersion: (actor, args) => getVersion(actor, args.path.documentId, args.path.versionId),
    compareDocumentVersions: (actor, args) => compare(actor, args.path.documentId, args.path.versionId, args.query.baseVersionId),
    createDocument: (actor, args) => newDocument(actor, args.body, args.key),
    createDocumentVersion: (actor, args) => draft(actor, args.path.documentId, args.body, args.key),
  };
}
