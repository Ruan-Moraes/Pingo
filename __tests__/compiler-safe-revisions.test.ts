/**
 * Guard for the stale-data bug found in the performance audit (Phase 4): with the React Compiler on,
 * `useMemo(() => { void dataRevision; return read(); }, [..., dataRevision])` loses `dataRevision`
 * (the statement has no effect), so screens never re-read SQLite. Use `readAt(dataRevision, read)`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

it('never ties a memo to a revision with a no-op `void` statement', () => {
  const root = join(__dirname, '..');
  const offenders = [...sources(join(root, 'src')), ...sources(join(root, 'app'))].filter((f) =>
    /^\s*void\s+\w*[Rr]evision\s*;/m.test(readFileSync(f, 'utf8')),
  );
  expect(offenders).toEqual([]);
});
