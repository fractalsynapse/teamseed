const utcDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const utcTime = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'UTC' });

export function publicationWithdrawalTime(value: string) {
  const instant = new Date(value);
  return `${utcDate.format(instant)} at ${utcTime.format(instant)} UTC`;
}
