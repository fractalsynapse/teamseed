import { expect } from '@playwright/test';
import { openDiscussionReplies, positionInReader } from './proposal-discussion-states.mjs';

const exampleReason = 'Review the thread wording before sharing it again.';
const threadList = (dialog) => dialog.getByRole('list', { name: 'Comment threads', exact: true });
const restriction = (dialog) => dialog.getByRole('region', { name: 'Restrict this comment thread?', exact: true });

export function proposalThreadModerationStates({ path, reader, mockup, root, replyText }) {
  return [
    { state: 'comment-moderation-entry', role: 'operator', path, mockup: mockup('comment-moderation-entry'), async check(page) {
      const dialog = reader(page);
      await openDiscussionReplies(dialog);
      await expect(threadList(dialog).getByRole('button', { name: 'Restrict thread', exact: true })).toHaveAttribute('aria-expanded', 'false');
      await positionInReader(threadList(dialog));
    } },
    { state: 'restrict-comment-thread', role: 'operator', path, mockup: mockup('restrict-comment-thread'), async check(page) {
      const dialog = reader(page);
      await openDiscussionReplies(dialog);
      await threadList(dialog).getByRole('button', { name: 'Restrict thread', exact: true }).click();
      const form = restriction(dialog);
      await expect(form.getByRole('button', { name: 'Restrict comment thread', exact: true })).toBeDisabled();
      await expect(form.getByLabel('Reason recorded in Audit')).toBeFocused();
      await form.getByLabel('Reason recorded in Audit').fill(exampleReason);
      await form.getByRole('heading', { name: 'Restrict this comment thread?' }).click();
      await positionInReader(threadList(dialog));
    }, async after(page) {
      const dialog = reader(page);
      const action = threadList(dialog).getByRole('button', { name: 'Restrict thread', exact: true });
      await restriction(dialog).getByRole('button', { name: 'Keep thread visible', exact: true }).click();
      await expect(action).toBeFocused();
      await action.click();
      const form = restriction(dialog);
      await form.getByLabel('Reason recorded in Audit').fill(exampleReason);
      const replies = dialog.getByRole('list', { name: 'Replies', exact: true });
      await expect(replies.getByText('Taylor Reed', { exact: true })).toBeVisible();
      await form.getByRole('button', { name: 'Restrict comment thread', exact: true }).click();
      const thread = dialog.getByRole('article').filter({ hasText: root.bodyMarkdown });
      await expect(thread.getByText('Thread restricted', { exact: true })).toBeVisible();
      await expect(thread.getByText('Supplier member', { exact: true })).toBeVisible();
      await expect(thread.getByText('Avery Chen', { exact: true })).toHaveCount(0);
      await expect(replies.getByText('Taylor Reed', { exact: true })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Read 1 reply', exact: true }).click();
      await expect(replies.getByText(replyText, { exact: true })).toBeVisible();
      await expect(replies.getByText('Taylor Reed', { exact: true })).toHaveCount(0);
    } },
    { state: 'comment-thread-restricted', role: 'supplier', path, mockup: mockup('comment-thread-restricted'), async check(page) {
      const dialog = reader(page);
      await expect(dialog.getByText(root.bodyMarkdown, { exact: true })).toHaveCount(0);
      await expect(dialog.getByText(replyText, { exact: true })).toHaveCount(0);
      await expect(dialog.getByText('Start the discussion by asking a question about this argument.', { exact: true })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Upvote · 20', exact: true })).toBeVisible();
      await positionInReader(dialog.getByRole('region', { name: 'Discussion on argument revision 1' }));
    } },
    { state: 'restore-thread', role: 'operator', path, async check(page) {
      const dialog = reader(page);
      await dialog.getByRole('button', { name: 'Restore thread', exact: true }).click();
      const form = dialog.getByRole('region', { name: 'Restore this comment thread?', exact: true });
      await form.getByLabel('Reason recorded in Audit').fill('The thread wording is appropriate for member review.');
      await form.getByRole('button', { name: 'Restore comment thread', exact: true }).click();
      await expect(dialog.getByText('Comment thread restored.', { exact: true })).toBeVisible();
    } },
  ];
}
