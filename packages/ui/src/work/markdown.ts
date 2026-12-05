import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false, linkify: false });

export function renderBookMarkdown(text: string) {
  const tokens = markdown.parse(text, {});
  const headings: { id: string; title: string }[] = [];
  const repeats = new Map<string, number>();
  const used = new Set<string>();
  for (const [index, token] of tokens.entries()) {
    if (token.type === 'heading_close' && token.tag === 'h1') token.tag = 'h2';
    if (token.type !== 'heading_open') continue;
    if (token.tag === 'h1') token.tag = 'h2';
    const title = tokens[index + 1]?.children?.map((child) => child.content).join('') || 'Section';
    const key = title.normalize('NFKD').toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
    let count = (repeats.get(key) ?? 0) + 1;
    let id = count > 1 ? `${key}-${count}` : key;
    while (used.has(id)) id = `${key}-${++count}`;
    used.add(id);
    repeats.set(key, count);
    token.attrSet('id', id);
    headings.push({ id, title });
  }
  return { headings, html: markdown.renderer.render(tokens, markdown.options, {}) };
}
