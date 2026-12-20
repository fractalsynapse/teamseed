import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coreSchemaReference } from '../../../scripts/core-schema-references.ts';

test('extension SQL cannot read, modify or lock core relations', () => {
  const tables = new Set(['workspace_participants', 'participant_identities', 'authority_grants', 'notice_reads']);
  for (const [source, table] of [
    ['SELECT id FROM "public"."workspace_participants"', 'workspace_participants'],
    ['SELECT 1 FROM memberships m JOIN public.participant_identities i ON i.id = m.id', 'participant_identities'],
    ['INSERT INTO authority_grants VALUES ($1)', 'authority_grants'],
    ['DELETE FROM authority_grants', 'authority_grants'],
    ['LOCK TABLE ONLY public.participant_identities IN SHARE MODE', 'participant_identities'],
    ['ALTER TABLE ONLY public.notice_reads ADD CONSTRAINT example CHECK (true)', 'notice_reads'],
    ['CREATE INDEX local_index ON public.notice_reads (event_id)', 'notice_reads'],
  ]) assert.equal(coreSchemaReference(source, tables), table);

  assert.equal(coreSchemaReference('SELECT * FROM memberships JOIN ${publishing.readProjection("participantDirectory")} p ON true', tables), undefined);
  assert.equal(coreSchemaReference('ALTER TABLE memberships ADD FOREIGN KEY (person) REFERENCES workspace_participants(id)', tables), undefined);
});

test('extension queries can join core projections but cannot acquire locks on them', () => {
  const query = '`SELECT * FROM measures m JOIN ${publishing.readProjection("document")} AS b ON m.document_id = b.id';
  for (const lock of ['FOR SHARE OF b', 'FOR UPDATE', 'FOR KEY SHARE OF m, "b"', 'FOR NO KEY UPDATE OF b SKIP LOCKED']) {
    assert.equal(coreSchemaReference(query + ' ' + lock + '`', new Set()), 'read projection document');
  }
  assert.equal(coreSchemaReference(query + ' FOR UPDATE OF m`', new Set()), undefined);
});
