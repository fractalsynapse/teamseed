import { createHash } from 'node:crypto';
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import { xmlNamespace, xmlVersion } from './format.ts';

type Part = { name: string; props: Record<string, string>; text: string; children: Part[] };
export type TemplateFile = { sha256: string; source: string; asOf: string; records: Part[] };
const invalid = () => new OperationProblem(422, 'invalid_input', 'Choose a valid Teamseed knowledge XML file.');
const limit = 8 * 1024 * 1024;

export async function readTemplateFile(stream: ReadableStream<Uint8Array>) {
  const parser = new SaxesParser({ xmlns: true, fragment: false, defaultXMLVersion: '1.0', forceXMLVersion: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const digest = createHash('sha256');
  const stack: Part[] = [];
  let root: Part | undefined;
  let size = 0;
  let nodes = 0;
  parser.on('doctype', () => { throw invalid(); });
  parser.on('processinginstruction', () => { throw invalid(); });
  parser.on('error', () => { throw invalid(); });
  parser.on('opentag', (tag: SaxesTagNS) => {
    nodes++;
    if (tag.uri !== xmlNamespace || stack.length >= 10 || nodes > 40_000) throw invalid();
    const props = Object.fromEntries(Object.values(tag.attributes).filter(attr => !attr.uri).map(attr => [attr.local, attr.value]));
    const node = { name: tag.local, props, text: '', children: [] };
    const parent = stack.at(-1);
    if (parent) parent.children.push(node);
    else {
      if (root) throw invalid();
      root = node;
    }
    stack.push(node);
  });
  const characterData = (text: string) => {
    if (stack.length) stack.at(-1)!.text += text;
    else if (text.trim()) throw invalid();
  };
  parser.on('text', characterData);
  parser.on('cdata', characterData);
  parser.on('closetag', () => { stack.pop(); });
  const body = stream.getReader();
  try {
    for (;;) {
      const chunk = await body.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) throw new OperationProblem(413, 'invalid_input', 'The XML file exceeds the import staging capacity.');
      digest.update(chunk.value);
      parser.write(decoder.decode(chunk.value, { stream: true }));
    }
    parser.write(decoder.decode()).close();
  } catch (error) {
    await body.cancel().catch(() => {});
    if (error instanceof OperationProblem) throw error;
    throw invalid();
  } finally { body.releaseLock(); }
  if (!root || root.name !== 'knowledge' || root.props.version !== String(xmlVersion) || !root.props.snapshotId) throw invalid();
  if (root.props.profile === 'current_edition') {
    throw new OperationProblem(422, 'invalid_input', 'Current edition XML is for reading. Choose a template or Historical knowledge backup.');
  }
  if (root.props.profile === 'historical_knowledge') throw new OperationProblem(503, 'unavailable', 'Historical knowledge restore is unavailable.');
  if (root.props.profile !== 'template' || !root.props.asOf || !Number.isFinite(Date.parse(root.props.asOf))) throw invalid();
  const [source, ...records] = root.children;
  if (root.text.trim() || Object.keys(root.props).some(key => !['version', 'profile', 'snapshotId', 'asOf'].includes(key))
    || source?.name !== 'source' || !source.text.trim() || source.children.length || Object.keys(source.props).length
    || records.some(record => record.name !== 'record')) throw invalid();
  const keys = new Set<string>();
  const identities = new Set<string>();
  const links: string[] = [];
  const recordOrder = ['title', 'markdown', 'field', 'link', 'citation', 'record'];
  const isName = (value: string | undefined) => typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(value);
  function closeGraph(record: Part) {
    const { id, kind, key, ordinal, digest: recordDigest } = record.props;
    const identity = JSON.stringify([kind, id]);
    if (!id || !isName(kind) || !isName(key) || keys.has(key) || identities.has(identity)
      || record.text.trim() || Object.keys(record.props).some(name => !['id', 'kind', 'key', 'ordinal', 'digest'].includes(name))
      || (ordinal !== undefined && !/^\d+$/.test(ordinal))
      || (recordDigest !== undefined && !/^[0-9a-f]{64}$/.test(recordDigest))) throw invalid();
    keys.add(key);
    identities.add(identity);
    let previous = -1;
    const fields = new Set<string>();
    for (const child of record.children) {
      const current = recordOrder.indexOf(child.name);
      if (current < 0 || current < previous || (current === previous && current < 2)) throw invalid();
      previous = current;
      if (child.name === 'record') {
        closeGraph(child);
        continue;
      }
      if (child.children.length) throw invalid();
      const attributes = Object.keys(child.props);
      if (child.name === 'link') {
        const { relation, target, ordinal: position } = child.props;
        if (!isName(relation) || !isName(target) || child.text.trim()
          || attributes.some(name => !['relation', 'target', 'ordinal'].includes(name))
          || (position !== undefined && !/^\d+$/.test(position))) throw invalid();
        links.push(target);
      } else if (child.name === 'field') {
        const { name, encoding } = child.props;
        if (!isName(name) || fields.has(name) || attributes.length !== 2
          || !['text', 'json', 'utf8-base64'].includes(encoding)) throw invalid();
        fields.add(name);
      } else if (attributes.length) throw invalid();
    }
  }
  for (const record of records) closeGraph(record);
  if (links.some(key => !keys.has(key))) throw invalid();
  return { sha256: digest.digest('hex'), source: source.text, asOf: new Date(root.props.asOf).toISOString(), records };
}
