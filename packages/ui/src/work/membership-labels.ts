export const classNames = { employee: 'Employee', customer: 'Customer', supplier: 'Supplier', investor: 'Investor' };
export const membershipStates = { pending: 'Pending admission', active: 'Active', declined: 'Declined', revoked: 'Revoked' };
export const membershipSources = { employee: 'Employee system', customer: 'Platfolio activity', supplier: 'Platfolio activity', investor: 'Teamseed admission' };

export function membershipDate(instant: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'America/New_York' }).format(new Date(instant));
}
