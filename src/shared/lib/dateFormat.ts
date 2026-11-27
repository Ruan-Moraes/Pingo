/**
 * Cached `Intl.DateTimeFormat` instances. `toLocaleDateString`/`toLocaleTimeString` build a new formatter on
 * every call, which is slow on Hermes; screens call them on every render (week strip, calendar, headers).
 */
const cache = new Map<string, Intl.DateTimeFormat>();

export function dateFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options);
    cache.set(key, f);
  }
  return f;
}

export function formatDate(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
  return dateFormatter(locale, options).format(date);
}
