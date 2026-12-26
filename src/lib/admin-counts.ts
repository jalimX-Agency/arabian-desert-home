/** What waits for the owner: shown as badges in the admin menu. */
export interface AdminCounts {
  pending: number;
  toReview: number;
  unread: number;
}

const EVENT = "admin:counts";

/** Call after an action that changes a badge (status change, message read…). No polling: the
 *  database must be able to sleep. */
export function refreshAdminCounts() {
  window.dispatchEvent(new Event(EVENT));
}

export function onAdminCountsRefresh(run: () => void) {
  window.addEventListener(EVENT, run);
  return () => window.removeEventListener(EVENT, run);
}
