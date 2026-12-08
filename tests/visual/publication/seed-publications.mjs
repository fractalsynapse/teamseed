import { sql } from '../db.mjs';
import { supplierFixture } from '../../../packages/knowledge/src/fixtures.ts';

const { workspace } = supplierFixture();

export function seedPublications(rows) {
  sql(`BEGIN;
    CREATE TEMP TABLE visual_publications ON COMMIT DROP AS
      SELECT * FROM jsonb_to_recordset($books$${JSON.stringify(rows)}$books$::jsonb)
        AS row(id text, slug text, source_id text, version_id text, payload jsonb);
    INSERT INTO publication_series (workspace_id, slug, source_kind, source_id)
      SELECT '${workspace}', slug, 'document', source_id FROM visual_publications;
    INSERT INTO publication_previews (id, workspace_id, creator_id, preview, expires_at)
      SELECT id, '${workspace}', 'visual-fixture', '{}'::jsonb, now() FROM visual_publications;
    INSERT INTO publications (id, workspace_id, slug, version_id, preview_id, payload, created_at)
      SELECT id, '${workspace}', slug, version_id, id, payload, '2026-11-10T12:00:00Z' FROM visual_publications;
    COMMIT;`);
}

export function clearPublications(rows) {
  const ids = rows.map(({ id }) => `'${id}'`).join(', ');
  const slugs = rows.map(({ slug }) => `'${slug}'`).join(', ');
  sql(`BEGIN;
    DELETE FROM publications WHERE workspace_id = '${workspace}' AND id IN (${ids});
    DELETE FROM publication_previews WHERE workspace_id = '${workspace}' AND id IN (${ids});
    DELETE FROM publication_series WHERE workspace_id = '${workspace}' AND slug IN (${slugs});
    COMMIT;`);
}
