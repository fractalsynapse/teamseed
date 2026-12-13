import MarkdownIt from 'markdown-it';
import type { DraftSection } from './draft-model.ts';

const markdown = new MarkdownIt({ html: false, linkify: false });
const utf8 = new TextEncoder();
export const encodeBody = (body: string) => utf8.encode(body);
export const decodeBody = (body: Uint8Array) => new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }).decode(body);
export const sectionText = (body: string, section: Pick<DraftSection, 'startByte' | 'endByte'>) =>
  decodeBody(encodeBody(body).subarray(section.startByte, section.endByte));

type Range = Pick<DraftSection, 'position' | 'label' | 'startByte' | 'endByte'> & { parentPosition: number | null; level: number };

export function sectionLayout(body: string): Range[] {
  const lines = body.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) ?? [];
  const offsets = [0];
  for (const line of lines) offsets.push(offsets.at(-1)! + utf8.encode(line).byteLength);
  const tokens = markdown.parse(body, {});
  const layout: Omit<Range, 'endByte'>[] = [];
  const headings: { position: number; level: number }[] = [];
  function add(label: string, startByte: number, level: number, parentPosition: number | null) {
    const position = layout.length + 1;
    layout.push({ label: [...label].slice(0, 240).join(''), startByte, parentPosition, position, level });
    return position;
  }
  for (const [index, token] of tokens.entries()) {
    if (!token.map || token.level !== 0) continue;
    const inline = tokens[index + 1];
    const heading = token.type === 'heading_open';
    const clause = token.type === 'paragraph_open' && /^\s*\*\*\d+(?:\.\d+)+\s+[^\n]+?\*\*/.exec(inline?.content ?? '');
    if (!heading && !clause) continue;
    const start = offsets[token.map[0]];
    if (!layout.length && start > 0) add('Opening text', 0, 0, null);
    if (heading) {
      const level = Number(token.tag.slice(1));
      while (headings.length && headings.at(-1)!.level >= level) headings.pop();
      const label = inline?.children?.map(child => child.content).join('').trim() || 'Section';
      headings.push({ position: add(label, start, level, headings.at(-1)?.position ?? null), level });
    } else if (clause) {
      add(clause[0].trim().slice(2, -2).replace(/\.$/, ''), start, 7, headings.at(-1)?.position ?? null);
    }
  }
  if (!layout.length) add('Opening text', 0, 0, null);
  return layout.map((section, index) => ({ ...section, endByte: layout[index + 1]?.startByte ?? offsets.at(-1)! }));
}
