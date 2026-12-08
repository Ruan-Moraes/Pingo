import type { LiveSurfaceExtras, WorkoutStatusContent } from './content';

/**
 * The always-visible "workout in progress" surface. Platform files replace this no-op:
 * `liveSurface.android.ts` (foreground service notification) and `liveSurface.ios.ts` (Live Activity).
 */
export async function showLiveSurface(_content: WorkoutStatusContent, _extras?: LiveSurfaceExtras): Promise<void> {}

export async function endLiveSurface(): Promise<void> {}

/** Clears surfaces left behind by a session that died with the app (no checkpoint to resume). */
export async function endOrphanedLiveSurfaces(): Promise<void> {}
