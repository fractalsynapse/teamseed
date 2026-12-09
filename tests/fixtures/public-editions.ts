import { readFileSync } from 'node:fs';

type PublicFixture = {
  versionId: string; slug: string; title: string; bodyMarkdown: string; summary: string; markdownSha256: string;
};

export function publicEditions(): { purpose: PublicFixture; objectives: PublicFixture[]; publishedAt: string; editionNumber: number } {
  const input = process.env.TEAMSEED_DEMO_PUBLIC_EDITIONS_FILE ??
    new URL('../../../fractalsynapse-website/deployment/fractal-synapse/fixtures/fractal-synapse-public-editions.json', import.meta.url);
  return JSON.parse(readFileSync(input, 'utf8'));
}
