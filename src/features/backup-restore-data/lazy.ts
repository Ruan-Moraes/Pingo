/**
 * Loads the backup module (zod schemas, file system, document picker, sharing) only when a backup action
 * runs, instead of at startup through the route tree (PERF-010). Metro evaluates a module the first time it
 * is required, so `import()` defers that cost to the first tap.
 */
export const loadBackupModule = () => import('./index');
