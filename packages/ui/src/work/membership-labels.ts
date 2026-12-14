export const classNames = { employee: 'Employee', customer: 'Customer', supplier: 'Supplier', investor: 'Investor' };
const generatedChamberKey = /^ch_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function chamberLabel(key: string, recorded?: string | null, full = false) {
  const legacy = Object.hasOwn(classNames, key) ? classNames[key as keyof typeof classNames] : undefined;
  if (recorded && recorded !== `${legacy} chamber` && !generatedChamberKey.test(recorded)) return recorded;
  if (legacy) return full ? `${legacy} chamber` : legacy;
  if (generatedChamberKey.test(key)) return 'Unnamed chamber';
  return key.replace(/[-_]+/g, ' ');
}
export const membershipStates = { pending: 'Pending admission', active: 'Active', declined: 'Declined', revoked: 'Revoked' };
export const membershipSources = { employee: 'Employee system', customer: 'Platfolio activity', supplier: 'Platfolio activity', investor: 'Teamseed admission' };
export const sourceNames = { connected_system: 'Connected system', employee_system: 'Employee system', platfolio: 'Platfolio', investor_admission: 'Teamseed admission',
  teamseed_invitation: 'Teamseed invitation' };
const timezone = 'America/New_York';
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: timezone });
const year = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: timezone });

export function membershipShortDate(instant: string, relativeTo?: Date) {
  const date = new Date(instant);
  return relativeTo && year.format(date) !== year.format(relativeTo) ? membershipDate(instant) : shortDate.format(date);
}

export function localTimeZone() {
  const format = new Intl.DateTimeFormat('en-US', { timeZoneName: 'longGeneric' });
  return { name: format.formatToParts(new Date()).find(({ type }) => type === 'timeZoneName')?.value ?? '',
    eastern: format.resolvedOptions().timeZone === timezone };
}

export function membershipDate(instant: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: timezone }).format(new Date(instant));
}

export function membershipTime(instant: string) {
  return `${new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(instant))} ET`;
}

export function membershipDeadline(instant: string, separator = ' at ') {
  const time = new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: timezone }).format(new Date(instant));
  return `${membershipDate(instant)}${separator}${time.replace('AM', 'a.m.').replace('PM', 'p.m.')} ET`;
}

export function bylawSectionLabel({ sectionTitle, editionNumber }: { sectionTitle: string; editionNumber?: number }, title = 'Bylaws') {
  const section = /^\d+(?:\.\d+)+(?=\s)/u.test(sectionTitle) ? `§${sectionTitle}` : sectionTitle;
  return `${title}${editionNumber === undefined ? '' : ` v${editionNumber}`} · ${section}`;
}
