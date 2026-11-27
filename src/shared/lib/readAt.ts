/**
 * Runs a synchronous SQLite read, tied to a data revision (the store's `dataRevision`).
 *
 * Use it inside `useMemo` so the read runs again whenever the data changes:
 *
 *   const month = useMemo(() => readAt(dataRevision, () => getMonthCalendarSummaries(y, m)), [y, m, dataRevision]);
 *
 * The React Compiler (enabled in app.json) rebuilds memo dependencies from the values the body really
 * uses. The previous pattern, `void dataRevision; return read()`, has no effect, so the compiler dropped
 * `dataRevision` and screens such as History kept showing old data after new entries. Passed as an
 * argument to a call, the revision can't be dropped.
 */
export function readAt<T>(_revision: number, read: () => T): T {
  return read();
}
