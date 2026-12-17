import { sql } from '../db.mts';

// The public reader exercises an adopted fixture. The workspace mockups start before it takes effect.
sql(`BEGIN;
  UPDATE effective_editions SET effective_at=now()+interval '1 day' WHERE version_id IN (SELECT version_id FROM edition_effective_evidence WHERE decision_id='decision_publication_fixture');
  UPDATE governance_decisions SET effective_at=now()+interval '1 day' WHERE id='decision_publication_fixture';
  UPDATE publications SET withdrawn_at=NULL WHERE slug='supplier-goal-public-check';
  COMMIT;`);
