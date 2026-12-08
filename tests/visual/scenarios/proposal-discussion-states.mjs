import { expect } from '@playwright/test';

export function positionInReader(target, offset = 18) {
  return target.evaluate((element, offset) => {
    const scroller = element.closest('.reader-scroll');
    if (!scroller) throw new Error('The argument reading area is unavailable.');
    scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top - offset;
  }, offset);
}

export async function openDiscussionReplies(reader) {
  await reader.getByRole('button', { name: 'Read 1 reply', exact: true }).click();
  await expect(reader.getByRole('heading', { name: 'Discussion · 2 comments', exact: true })).toBeVisible();
}

export function proposalDiscussionStates({ path, reader, mockup }) {
  return [
    { state: 'argument-thread-reply', role: 'supplier', path, width: 1440, mockup: mockup('argument-thread-reply', null), async check(page) {
      const dialog = reader(page);
      await openDiscussionReplies(dialog);
      await dialog.getByRole('list', { name: 'Replies', exact: true }).getByRole('button', { name: 'Reply', exact: true }).click();
      const field = dialog.getByRole('textbox', { name: 'Reply to Taylor Reed', exact: true });
      await expect(field).toBeFocused();
      await expect(dialog.getByRole('list', { name: 'Replies', exact: true }).getByRole('textbox')).toHaveCount(0);
      await expect(dialog.getByText('Choose a passage', { exact: true })).toHaveCount(0);
      await dialog.getByText('Commenting on revision 1', { exact: true }).click();
      await positionInReader(dialog.getByRole('list', { name: 'Comment threads', exact: true }), 12);
    }, async after(page) {
      const dialog = reader(page);
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(dialog.getByRole('textbox', { name: 'Reply to Taylor Reed', exact: true })).toHaveCount(0);
      await expect(dialog.getByRole('list', { name: 'Replies', exact: true }).getByRole('button', { name: 'Reply', exact: true })).toBeFocused();
      await expect(dialog.getByText('Choose a passage', { exact: true })).toBeVisible();
    } },
    { state: 'argument-upvoted', role: 'supplier', path, mockup: mockup('argument-upvoted'), async check(page) {
      const dialog = reader(page);
      await openDiscussionReplies(dialog);
      await dialog.getByRole('button', { name: 'Upvote · 20', exact: true }).click();
      const vote = dialog.getByRole('button', { name: 'Remove upvote · 21', exact: true });
      await expect(vote).toHaveAttribute('aria-pressed', 'true');
      await positionInReader(dialog.locator('.argument-end'));
    }, async after(page) {
      const dialog = reader(page);
      await dialog.getByRole('button', { name: 'Remove upvote · 21', exact: true }).click();
      await expect(dialog.getByRole('button', { name: 'Upvote · 20', exact: true })).toHaveAttribute('aria-pressed', 'false');
    } },
  ];
}
