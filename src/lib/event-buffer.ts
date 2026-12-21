/**
 * Holds anonymous counting events in memory and writes them to the database in one batch,
 * at most once per `maxAgeMs` (or sooner if `maxItems` pile up). The free Neon plan bills by
 * the time the database is awake and it only sleeps after 5 idle minutes, so one write per
 * visitor kept it awake all day; a batch every few minutes lets it sleep in between.
 * Events still waiting when the server instance is recycled are lost: acceptable for counters.
 */
export function createEventBuffer<T>(flush: (items: T[]) => Promise<unknown>, opts: { maxAgeMs: number; maxItems: number }) {
  let items: T[] = [];
  let lastFlush = Date.now();
  return async function push(item: T): Promise<void> {
    items.push(item);
    if (items.length < opts.maxItems && Date.now() - lastFlush < opts.maxAgeMs) return;
    const batch = items;
    items = [];
    lastFlush = Date.now();
    try {
      await flush(batch);
    } catch {
      // Counting must never break a request; the batch is dropped.
    }
  };
}
