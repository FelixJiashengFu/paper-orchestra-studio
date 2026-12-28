/** Accept pasted full-width page numbers, but never round or clamp an invalid request. */
export function parsePageNumber(value: string, pages: number): number | null {
  const text = value.trim().replace(/[０-９]/g, (digit) => String(digit.charCodeAt(0) - 0xff10));
  if (!/^[0-9]+$/.test(text)) return null;
  const n = Number(text);
  return Number.isSafeInteger(n) && n >= 1 && n <= pages ? n : null;
}

/** The first page whose bottom reaches y. Page offsets are monotone even in mixed-size PDFs. */
export function pageAtOffset(count: number, y: number, bottom: (index: number) => number) {
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (bottom(mid) < y) lo = mid + 1;
    else hi = mid;
  }
  return count ? lo : -1;
}

/** Bound PDF worker requests and stop queuing work once the next compile has taken over. */
export async function loadPages<T>(
  count: number, read: (page: number) => Promise<T>, current: () => boolean,
): Promise<T[]> {
  const pages = new Array<T>(count);
  let next = 0;
  async function worker() {
    while (next < count && current()) {
      const i = next++;
      try {
        pages[i] = await read(i + 1);
      } catch (error) {
        next = count;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(count, 4) }, worker));
  return pages;
}
