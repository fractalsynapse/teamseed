import { readFileSync } from 'node:fs';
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
  return JSON.parse(readFileSync(process.env.TEAMSEED_DEMO_FIXTURE_FILE ??
    new URL('../../../fractalsynapse-website/deployment/fractal-synapse/fixtures/supplier-onboarding.json', import.meta.url), 'utf8'));
}
