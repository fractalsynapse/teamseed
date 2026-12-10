import { expect } from '@playwright/test';
import { withReferenceTime } from '../reference-time.mts';

const receiptStates = {
  restricted: { instant: '2026-12-03T19:35:00.000Z', action: 'Restrict visibility', label: 'Restricted visibility' },
  visible: { instant: '2026-12-04T13:20:00.000Z', action: 'Restore visibility', label: 'Visibility restored' },
};

export function recordModeration(page, reader, visibility, argumentId) {
  const { instant, action, label } = receiptStates[visibility];
  return withReferenceTime(instant, async () => {
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith(`/arguments/${argumentId}/moderation`)),
      reader.getByRole('button', { name: action, exact: true }).click(),
    ]);
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ argumentId, visibility, recordedAt: instant });
    await expect(reader.getByRole('status').filter({ hasText: label })).toBeVisible();
    await expect(reader.locator('.moderation-recorded time')).toHaveAttribute('datetime', instant);
    await expect(reader.getByRole('link', { name: 'View argument audit history' })).toHaveAttribute('href', new RegExp(argumentId));
  });
}
