export type AdmissionConnection = { id: string; label: string; clientId: string; subject: string; enabled: boolean };

export function readAdmissionConnections(raw?: string, name = 'Admission connections'): AdmissionConnection[] {
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error(`${name} must be an array.`);
  const seen = new Set<string>();
  return value.map(row => {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(row.id)
      || typeof row.label !== 'string' || !row.label.trim() || row.label.length > 240
      || typeof row.clientId !== 'string' || !row.clientId || typeof row.subject !== 'string' || !row.subject
      || typeof row.enabled !== 'boolean' || seen.has(row.id) || seen.has(JSON.stringify([row.clientId, row.subject]))) {
      throw new Error(`${name} need unique IDs and provisioned OAuth clients and subjects.`);
    }
    seen.add(row.id);
    seen.add(JSON.stringify([row.clientId, row.subject]));
    return { id: row.id, label: row.label, clientId: row.clientId, subject: row.subject, enabled: row.enabled };
  });
}

export const admissionConnectionLabel = ({ id, label, enabled }: AdmissionConnection) => ({ id, label, enabled });
