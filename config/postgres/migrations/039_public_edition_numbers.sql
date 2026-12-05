-- Backfill only from the exact source in the same workspace. The reviewed text,
-- addresses and preview digests remain intact.
UPDATE publications p
SET payload = jsonb_set(p.payload, '{edition,editionNumber}', COALESCE((
  SELECT to_jsonb(e.number)
  FROM governance_editions e JOIN governance_books b ON b.id = e.document_id
  WHERE p.payload #>> '{source,kind}' = 'document'
    AND b.workspace_id = p.workspace_id AND b.id = p.payload #>> '{source,documentId}'
    AND e.id = p.version_id AND e.id = p.payload #>> '{source,versionId}'
), 'null'::jsonb))
WHERE p.payload #> '{edition,editionNumber}' IS NULL;

UPDATE publication_previews p
SET preview = jsonb_set(p.preview, '{edition,editionNumber}', COALESCE((
  SELECT to_jsonb(e.number)
  FROM governance_editions e JOIN governance_books b ON b.id = e.document_id
  WHERE p.preview #>> '{source,kind}' = 'document'
    AND b.workspace_id = p.workspace_id AND b.id = p.preview #>> '{source,documentId}'
    AND e.id = p.preview #>> '{source,versionId}'
), 'null'::jsonb))
WHERE p.preview #> '{edition,editionNumber}' IS NULL;

-- Idempotent retries must return the same review or publication with the new
-- metadata, including when the original receipt predates this migration.
UPDATE idempotent_writes w
SET result = jsonb_set(w.result, '{edition,editionNumber}', COALESCE(
  CASE w.operation_id WHEN 'createPublicationPreview' THEN (
    SELECT p.preview #> '{edition,editionNumber}' FROM publication_previews p
    WHERE p.workspace_id = w.workspace_id AND p.id = w.result ->> 'id'
  ) ELSE (
    SELECT p.payload #> '{edition,editionNumber}' FROM publications p
    WHERE p.workspace_id = w.workspace_id AND p.id = w.result ->> 'id'
  ) END, 'null'::jsonb))
WHERE w.operation_id IN ('createPublicationPreview', 'publishEdition', 'withdrawEdition')
  AND w.result #> '{edition,editionNumber}' IS NULL;
