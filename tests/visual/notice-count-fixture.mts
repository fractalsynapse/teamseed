import { sql } from './db.mts';

const readAt = '2001-01-01T00:00:00Z';
const prefix = 'visual_notice_count_';

export function markExistingRead(participant: string) {
  return `INSERT INTO notice_reads (event_id, participant_id, read_at)
    SELECT id, '${participant}', '${readAt}' FROM work_events WHERE notice_topic IS NOT NULL
    ON CONFLICT DO NOTHING;`;
}

export function showThreeUnread(participant: string, documentId: string, versionId: string) {
  showUnreadPublications(participant, { documentId, versionId });
}

export function showTwoUnreadPublications(participant: string) {
  showUnreadPublications(participant);
}

function showUnreadPublications(participant: string, extra?: { documentId: string; versionId: string }) {
  const extraEdition = extra ? `, (3, '${extra.documentId}', '${extra.versionId}')` : '';
  sql(`BEGIN;
    ${markExistingRead(participant)}
    INSERT INTO work_events (id, workspace_id, event, target_kind, target_id, document_id, version_id,
      actor_id, result, notice_topic, notice_title, notice_path, recipient_id, delivered_at)
    SELECT '${prefix}' || '${participant}' || '_' || item.ord, book.workspace_id, 'publication.published',
      'document', book.id, book.id, item.edition, 'governance-operator', 'published',
      'publication', book.title, '/work/knowledge/' || book.id, '${participant}', now()
    FROM (VALUES (1, 'doc_supplier_participation', 'ver_supplier_participation_1'),
                  (2, 'doc_improve_supplier_participation', 'ver_improve_supplier_participation_1')${extraEdition}) item(ord, doc, edition)
    JOIN governance_books book ON book.id=item.doc;
  COMMIT;`);
}

export function showMembershipNotices(participant: string, memberships: string[]) {
  const ids = memberships.map((id) => `'${id}'`).join(',');
  sql(`BEGIN;
    ${markExistingRead(participant)}
    INSERT INTO work_events (id, workspace_id, event, target_kind, target_id, actor_id, result,
      notice_topic, notice_title, notice_path, recipient_id, delivered_at)
    SELECT '${prefix}' || m.id, m.workspace_id, 'membership.updated',
      'membership', m.id, 'governance-operator', m.state, 'membership',
      initcap(m.class) || ' membership updated', '/work/account/membership', '${participant}', now()
    FROM memberships m WHERE m.id IN (${ids});
  COMMIT;`);
}

export function clearUnreadFixture() {
  sql(`BEGIN;
    DELETE FROM notice_reads WHERE read_at='${readAt}' OR starts_with(event_id, '${prefix}');
    DELETE FROM work_events WHERE starts_with(id, '${prefix}');
  COMMIT;`);
}
