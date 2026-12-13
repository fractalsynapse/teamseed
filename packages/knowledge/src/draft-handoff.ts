import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import type { Book, BookSnapshot, Edition } from './books.ts';

export type DraftProposalHandoff = { mode: 'prepare' | 'resume'; path: string };
export type ReadDraftProposalHandoff = (db: Pick<Pool, 'query'>, actor: Principal, snapshot: BookSnapshot,
  book: Book, edition: Edition) => Promise<DraftProposalHandoff | undefined>;
