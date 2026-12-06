import type { PublicBooks } from '../../../packages/publication/src/public-records.ts';
import { objectives, publicSite } from '../../../packages/publication/src/corporate.ts';
import { fetchOperation } from './api-client.ts';

export async function loadPublicSite(request: Request): Promise<ReturnType<typeof publicSite>> {
  const response = await fetchOperation(request, 'getPublicSite');
  return response.ok ? response.json() : publicSite();
}

export async function publicBenefitObjectives(request: Request) {
  const publications = new Map((await publicFilterChoices(request, 'objective')).map((book) => [book.slug, book]));
  return objectives.map((objective) => {
    const book = publications.get(objective.slug);
    return { ...objective, summary: book?.summary ?? objective.summary, path: book?.publicPath };
  });
}

export async function publicFilterChoices(request: Request, type: 'goal' | 'objective') {
  const query = new URLSearchParams({ type, limit: '100' });
  const choices: PublicBooks['items'] = [];
  for (;;) {
    const response = await fetchOperation(request, 'listPublicRecords', {}, query);
    if (!response.ok) return choices;
    const page: PublicBooks = await response.json();
    choices.push(...page.items);
    if (!page.nextCursor) return choices;
    query.set('cursor', page.nextCursor);
  }
}
