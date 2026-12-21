/**
 * Per-instance cap on how many events a public counting route accepts per minute. Kept in memory
 * (not in the database) so the cap itself costs no query: a database that only wakes for real
 * writes sleeps between visitors, which is what the free Neon plan bills by.
 */
export function createRateCap(maxPerMinute: number) {
  let windowStart = 0;
  let count = 0;
  return function allow(now = Date.now()): boolean {
    if (now - windowStart >= 60_000) {
      windowStart = now;
      count = 0;
    }
    return ++count <= maxPerMinute;
  };
}
