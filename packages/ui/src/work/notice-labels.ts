import type { NoticeTopic } from '../../../runtime/src/work-events.ts';

export const noticeOptions: [NoticeTopic, string][] = [
  ['proposal', 'Proposals'], ['ballot', 'Ballots'], ['decision', 'Decisions'], ['publication', 'Publications'],
  ['progress_update', 'Progress updates'], ['membership', 'Membership'],
];

export const noticeLabels: Record<NoticeTopic, string> = {
  proposal: 'Proposal', ballot: 'Ballot', decision: 'Decision', publication: 'Publication',
  progress_update: 'Progress update', membership: 'Membership',
};

export const noticeRefreshEvent = 'teamseed:notices-changed';
