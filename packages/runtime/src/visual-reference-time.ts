import { readFileSync } from 'node:fs';

// The disposable visual audit mounts this file separately from routine app configuration.
export function visualReferenceTime(): Date | undefined {
  const file = process.env.TEAMSEED_AUDIT_REFERENCE_TIME_FILE;
  if (!file) return;
  const value = readFileSync(file, 'utf8').trim();
  if (!value) return;
  const time = new Date(value);
  if (!Number.isFinite(time.getTime())) throw new Error('The visual reference instant is invalid.');
  return time;
}
