const archiveDay = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'America/New_York' });
const archiveClock = new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'America/New_York' });
export function formatArchiveTime(value: string) {
  const recorded = new Date(value);
  return archiveDay.format(recorded) + ' at ' + archiveClock.format(recorded).replace('AM', 'a.m.').replace('PM', 'p.m.') + ' ET';
}
