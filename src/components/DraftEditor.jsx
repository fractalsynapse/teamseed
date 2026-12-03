import { useRef, useState } from "preact/hooks";

const types = ["purpose", "objective", "bylaw", "strategy", "policy", "guide", "report"];
const relations = [["serves_objective", "Serves objective"], ["governed_by", "Governed by"], ["evidenced_by", "Evidence"]];
function writeKey(pending, value) {
  const body = JSON.stringify(value);
  if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
  return pending.current.key;
}

export default function DraftEditor({ csrf, document, base, available }) {
  const [title, setTitle] = useState(base?.title ?? document?.title ?? "");
  const [summary, setSummary] = useState(base?.summary ?? "");
  const [body, setBody] = useState(base?.bodyMarkdown ?? "");
  const [type, setType] = useState(document?.type ?? "strategy");
  const [links, setLinks] = useState(base?.links ?? []);
  const [related, setRelated] = useState("");
  const [relation, setRelation] = useState("serves_objective");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState("");
  const docId = useRef(document?.id);
  const createIntent = useRef(null);
  const versionIntent = useRef(null);

  async function post(path, input, key) {
    const response = await fetch("/api/v1" + path, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
      body: JSON.stringify(input),
    });
    const value = await response.json();
    if (!response.ok) {
      if (value.details?.nextPath) setRecovery(value.details.nextPath);
      throw new Error(value.message ?? "The draft could not be saved.");
    }
    return value;
  }

  async function save(event) {
    event.preventDefault();
    if (working) return;
    setWorking(true);
    setError("");
    setRecovery("");
    try {
      if (!docId.current) {
        const input = createIntent.current?.input ?? { type, title };
        createIntent.current ??= { input, key: crypto.randomUUID() };
        docId.current = (await post("/documents", input, createIntent.current.key)).id;
      }
      const version = { title, summary, bodyMarkdown: body, baseVersionId: base?.id ?? null,
        links: links.map(({ relation, target }) => ({ relation, target })) };
      const saved = await post("/documents/" + encodeURIComponent(docId.current) + "/versions", version, writeKey(versionIntent, version));
      window.location.assign(saved.path);
    } catch (error) {
      setError(error.message || "The draft could not be saved. Try again.");
      setWorking(false);
    }
  }

  function addLink() {
    const record = available.find(item => item.id === related);
    if (!record || links.some(item => item.target.id === record.id && item.relation === relation)) return;
    setLinks([...links, { relation, title: record.title, target: { type: "document", id: record.id, versionId: record.effectiveVersionId } }]);
    setRelated("");
  }

  return <form onSubmit={save} class="panel stack">
    {!document && <label>Document type<select value={type} onChange={event => setType(event.currentTarget.value)} disabled={working}>
      {types.map(item => <option key={item} value={item}>{item}</option>)}
    </select></label>}
    <label>Title<input required maxLength={240} value={title} onInput={event => setTitle(event.currentTarget.value)} /></label>
    <label>Summary<textarea required maxLength={8000} rows={3} value={summary} onInput={event => setSummary(event.currentTarget.value)} /></label>
    <label>Document text<textarea required maxLength={262144} rows={12} value={body} onInput={event => setBody(event.currentTarget.value)} /></label>
    <fieldset>
      <legend>Related records</legend>
      {links.length > 0 && <ul>{links.map((link, index) => <li key={link.relation + link.target.id}>
        {link.title ?? link.target.id} · {link.relation.replaceAll("_", " ")}{" "}
        <button type="button" class="secondary" onClick={() => setLinks(links.filter((_, i) => i !== index))}>Remove</button>
      </li>)}</ul>}
      <div class="inline">
        <label>Relationship<select value={relation} onChange={event => setRelation(event.currentTarget.value)}>
          {relations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Record<select value={related} onChange={event => setRelated(event.currentTarget.value)}>
          <option value="">Choose a record</option>
          {available.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <button type="button" class="secondary" onClick={addLink}>Add link</button>
      </div>
    </fieldset>
    {error && <p role="alert" class="error">{error} {recovery && <a href={recovery} target="_blank" rel="noopener">Read current edition</a>}</p>}
    <div><button type="submit" disabled={working}>{working ? "Saving…" : "Save draft"}</button></div>
  </form>;
}
