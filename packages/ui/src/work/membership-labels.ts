export const classNames = { employee: 'Employee', customer: 'Customer', supplier: 'Supplier', investor: 'Investor' };
export const membershipStates = { pending: 'Pending admission', active: 'Active', declined: 'Declined', revoked: 'Revoked' };
export const membershipSources = { employee: 'Employee system', customer: 'Platfolio activity', supplier: 'Platfolio activity', investor: 'Teamseed admission' };
export const sourceNames = { employee_system: 'Employee system', platfolio: 'Platfolio', investor_admission: 'Teamseed admission' };
const timezone = 'America/New_York';

export function membershipDate(instant: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: timezone }).format(new Date(instant));
}

export function membershipTime(instant: string) {
  return `${new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(instant))} ET`;
}
