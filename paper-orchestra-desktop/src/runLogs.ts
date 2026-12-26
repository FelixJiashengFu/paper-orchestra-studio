import type { RunLogEntry } from "./types.ts";

/** Live lines reach the page in batches this far apart: the backend sends one event per line. */
export const LOG_FLUSH_MS = 150;

/**
 * More lines than this and the window goes back to the newest page in the
 * database; the older ones are read again with 「加载更早日志」.
 */
export const LOG_WINDOW = 6000;

const key = (row: RunLogEntry) => JSON.stringify([row.createdAt, row.stage, row.line]);

/**
 * `page`, the newest stored lines, followed by the live lines that came after
 * it. Both are in the order the run printed them, and the database is behind
 * the events, so what is new is what follows the last live line `page` has.
 */
export function mergeLogPage(page: RunLogEntry[], live: RunLogEntry[]): RunLogEntry[] {
  const stored = new Map<string, number>();
  for (const row of page) stored.set(key(row), (stored.get(key(row)) ?? 0) + 1);
  let next = 0;
  live.forEach((row, i) => {
    const left = stored.get(key(row)) ?? 0;
    if (left === 0) return;
    stored.set(key(row), left - 1);
    next = i + 1;
  });
  return [...page, ...live.slice(next)];
}
