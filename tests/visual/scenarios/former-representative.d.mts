import type { Browser, Page } from '@playwright/test';

export const formerRepresentative: {
  readonly opensAt: string;
  readonly votesAt: string;
  readonly authorityEndedAt: string;
  readonly closesAt: string;
  withTime<T>(instant: string, operation: () => Promise<T>): Promise<T>;
  prepareCandidate(browser: Browser, page: Page, operator: Page): Promise<{ proposalId: string; candidateVersionId: string }>;
  viewports(): Promise<{ width: number; height: number }[]>;
  stageCurrentMembership(): void;
  restoreCurrentMembership(): void;
};
