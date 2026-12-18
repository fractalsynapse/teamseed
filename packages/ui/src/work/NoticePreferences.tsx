import { NoticePreferences as Preferences } from '@fractalsynapse/treeseed/ui/account/NoticePreferences';
import type { NoticePreferences as Initial } from '../../../workspace/src/notices.ts';
import { noticeOptions, noticeRefreshEvent } from './notice-labels.ts';
export function NoticePreferences(props: { endpoint: string; csrf: string; initial: Initial }) {
  return <Preferences {...props} options={noticeOptions} refreshEvent={noticeRefreshEvent} />;
}
