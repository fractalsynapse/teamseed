import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EditionContent } from '../../packages/knowledge/src/books.ts';

type SourceBook = { id: string; title: string; versionId: string };

export type SupplierFixture = {
  workspace: string;
  documents: {
    objective: SourceBook;
    goal: SourceBook;
    votingPolicy: SourceBook & { rules: NonNullable<EditionContent['votingRules']> };
    strategy: { id: string; title: string; governingEdition: { id: string; target: number } };
  };
  measure: { id: string; unit: string };
  extraStrategies: number;
};

export function supplierFixture(): SupplierFixture {
  const website = process.env.TEAMSEED_WEBSITE_CHECKOUT;
  const path = 'deployment/fractal-synapse/fixtures/supplier-onboarding.json';
  const fixture = website ? resolve(website, path) : new URL(`../../../fractalsynapse-website/${path}`, import.meta.url);
  return JSON.parse(readFileSync(process.env.TEAMSEED_DEMO_FIXTURE_FILE ?? fixture, 'utf8'));
}
