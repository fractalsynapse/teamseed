import type { NoticeTopic } from '../../../runtime/src/work-events.ts';

export const noticeOptions: [NoticeTopic, string][] = [
  ['proposal', 'Proposals'], ['ballot', 'Ballots'], ['decision', 'Decisions'], ['publication', 'Publications'],
  ['progress_update', 'Progress updates'], ['membership', 'Membership'],
];

export const noticeLabels = Object.fromEntries(noticeOptions);

export const noticeRefreshEvent = 'teamseed:notices-changed';
