#!/usr/bin/env node
/**
 * Performance budget check (docs/auditoria-performance/05-prevencao-de-regressoes.md).
 *
 * Exports the Android production bundle, then checks it against e2e/perf/budgets.json:
 *   - Hermes bundle size;
 *   - share of any single package in the bundle's source (a new heavy dependency shows up here);
 *   - packages that must stay out of the startup path (only reachable through a lazy `import()`).
 *
 * Usage: pnpm perf:budget   (exit code 1 when a budget is exceeded)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const budgets = JSON.parse(readFileSync(join(here, 'budgets.json'), 'utf8'));

const out = mkdtempSync(join(tmpdir(), 'hydrotempo-bundle-'));
try {
  execFileSync('npx', ['expo', 'export', '--platform', 'android', '--output-dir', out, '--source-maps'], {
    cwd: root,
    stdio: 'ignore',
  });
  const jsDir = join(out, '_expo', 'static', 'js', 'android');
  const hbc = readdirSync(jsDir).find((f) => f.endsWith('.hbc'));
  const map = readdirSync(jsDir).find((f) => f.endsWith('.hbc.map'));
  const failures = [];

  const sizeMb = statSync(join(jsDir, hbc)).size / 1024 / 1024;
  console.log(`Bundle Hermes: ${sizeMb.toFixed(2)} MiB (limite ${budgets.bundleMaxMb} MiB)`);
  if (sizeMb > budgets.bundleMaxMb) failures.push(`bundle ${sizeMb.toFixed(2)} MB > ${budgets.bundleMaxMb} MB`);

  const sm = JSON.parse(readFileSync(join(jsDir, map), 'utf8'));
  const byPkg = {};
  let total = 0;
  sm.sources.forEach((s, i) => {
    const len = (sm.sourcesContent?.[i] ?? '').length;
    total += len;
    if (!s.includes('node_modules/')) return;
    const rest = s.split('node_modules/').pop();
    const pkg = rest.split('/').slice(0, rest.startsWith('@') ? 2 : 1).join('/');
    byPkg[pkg] = (byPkg[pkg] ?? 0) + len;
  });
  const top = Object.entries(byPkg).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('Maiores pacotes (% do código-fonte do bundle):');
  for (const [pkg, len] of top) {
    const pct = (len / total) * 100;
    const allowed = budgets.packageShareAllowList[pkg];
    const limit = allowed ?? budgets.packageMaxSharePct;
    console.log(`  ${pct.toFixed(1).padStart(5)}%  ${pkg}${allowed ? ' (permitido)' : ''}`);
    if (pct > limit) failures.push(`${pkg} = ${pct.toFixed(1)}% > ${limit}%`);
  }

  // Lazy-only packages: the app code may reach them only through the listed lazy entry files.
  for (const { pkg, onlyVia } of budgets.lazyOnly) {
    let found = '';
    try {
      found = execFileSync('grep', ['-rlE', `from '${onlyVia.module}'|from "${onlyVia.module}"`, 'src', 'app'], {
        cwd: root,
        encoding: 'utf8',
      });
    } catch {
      found = ''; // grep exits 1 when nothing matches
    }
    const importers = found
      .split('\n')
      .filter(Boolean)
      .filter((f) => !onlyVia.allowedImporters.includes(f));
    if (importers.length) failures.push(`${pkg}: importado estaticamente por ${importers.join(', ')}`);
    else console.log(`${pkg}: nenhum import estático de ${onlyVia.module} (só import() sob demanda)`);
  }

  if (failures.length) {
    console.error(`\nOrçamento excedido:\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
  console.log('\nOrçamentos OK.');
} finally {
  rmSync(out, { recursive: true, force: true });
}
