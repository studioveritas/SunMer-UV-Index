/**
 * Cached Intl.DateTimeFormat. Building a formatter allocates ICU memory outside
 * the JS heap, so creating one per value (as the app did for every hourly point
 * of every source) made builds run out of memory. One formatter per option set.
 */
const cache = new Map<string, Intl.DateTimeFormat>();
export function dtf(locale?: string, options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ""}|${JSON.stringify(options ?? {})}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options);
    cache.set(key, f);
  }
  return f;
}
