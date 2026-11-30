import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';
import { syncFocusTaskCount } from './tasks';

export type FocusPhaseKind = 'FOCUS' | 'SHORT_BREAK' | 'LONG_BREAK';
/** COMPLETED: ran to the end. ABANDONED: focus ended early by the user. SKIPPED: a break that was skipped. */
export type FocusSessionStatus = 'COMPLETED' | 'ABANDONED' | 'SKIPPED';
export type FocusSessionSource = 'TIMER' | 'MANUAL';

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitleSnapshot: string | null;
  logicalDate: string;
  kind: FocusPhaseKind;
  startedAt: string;
  endedAt: string;
  timezoneOffsetMin: number;
  plannedMs: number;
  actualMs: number;
  pausedMs: number;
  status: FocusSessionStatus;
  interruptions: number;
  waterMlDuring: number;
  source: FocusSessionSource;
  note: string | null;
}

/** A focus session shorter than this is not worth recording (accidental start). */
export const MIN_RECORDED_FOCUS_MS = 60_000;

function mapSession(r: Record<string, unknown>): FocusSession {
  return {
    id: String(r.id),
    taskId: r.task_id ? String(r.task_id) : null,
    taskTitleSnapshot: r.task_title_snapshot ? String(r.task_title_snapshot) : null,
    logicalDate: String(r.logical_date),
    kind: String(r.kind) as FocusPhaseKind,
    startedAt: String(r.started_at),
    endedAt: String(r.ended_at),
    timezoneOffsetMin: Number(r.timezone_offset_min ?? 0),
    plannedMs: Number(r.planned_ms ?? 0),
    actualMs: Number(r.actual_ms ?? 0),
    pausedMs: Number(r.paused_ms ?? 0),
    status: String(r.status) as FocusSessionStatus,
    interruptions: Number(r.interruptions ?? 0),
    waterMlDuring: Number(r.water_ml_during ?? 0),
    source: String(r.source ?? 'TIMER') as FocusSessionSource,
    note: r.note ? String(r.note) : null,
  };
}

export function recordFocusSession(
  input: Omit<FocusSession, 'id'> & { id?: string },
  db: SqlDatabasePort = getDb(),
): FocusSession {
  const id = input.id ?? generateId('fsess');
  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO focus_sessions
       (id, task_id, task_title_snapshot, logical_date, kind, started_at, ended_at, timezone_offset_min,
        planned_ms, actual_ms, paused_ms, status, interruptions, water_ml_during, source, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id, input.taskId, input.taskTitleSnapshot, input.logicalDate, input.kind, input.startedAt, input.endedAt,
        input.timezoneOffsetMin, Math.round(input.plannedMs), Math.round(input.actualMs), Math.round(input.pausedMs),
        input.status, input.interruptions, input.waterMlDuring, input.source, input.note,
      ],
    );
    if (input.taskId) syncFocusTaskCount(input.taskId, db);
  });
  return { ...input, id };
}

/** A session the user forgot to time, added from the history. Always a completed focus session. */
export function addManualFocusSession(
  input: {
    logicalDate: string;
    startedAt: Date;
    durationMin: number;
    taskId: string | null;
    taskTitleSnapshot: string | null;
    note?: string | null;
  },
  db: SqlDatabasePort = getDb(),
): FocusSession {
  const ms = Math.max(1, Math.round(input.durationMin)) * 60_000;
  return recordFocusSession(
    {
      taskId: input.taskId,
      taskTitleSnapshot: input.taskTitleSnapshot,
      logicalDate: input.logicalDate,
      kind: 'FOCUS',
      startedAt: input.startedAt.toISOString(),
      endedAt: new Date(input.startedAt.getTime() + ms).toISOString(),
      timezoneOffsetMin: -input.startedAt.getTimezoneOffset(),
      plannedMs: ms,
      actualMs: ms,
      pausedMs: 0,
      status: 'COMPLETED',
      interruptions: 0,
      waterMlDuring: 0,
      source: 'MANUAL',
      note: input.note ?? null,
    },
    db,
  );
}

export function updateFocusSession(
  id: string,
  patch: { actualMs?: number; status?: FocusSessionStatus; taskId?: string | null; taskTitleSnapshot?: string | null; note?: string | null },
  db: SqlDatabasePort = getDb(),
): void {
  const cur = getFocusSession(id, db);
  if (!cur) return;
  const next = { ...cur, ...patch };
  const endedAt = new Date(new Date(cur.startedAt).getTime() + next.actualMs + next.pausedMs).toISOString();
  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE focus_sessions SET actual_ms = ?, status = ?, task_id = ?, task_title_snapshot = ?, note = ?, ended_at = ?
       WHERE id = ?;`,
      [Math.round(next.actualMs), next.status, next.taskId, next.taskTitleSnapshot, next.note, endedAt, id],
    );
    if (cur.taskId) syncFocusTaskCount(cur.taskId, db);
    if (next.taskId && next.taskId !== cur.taskId) syncFocusTaskCount(next.taskId, db);
  });
}

export function deleteFocusSession(id: string, db: SqlDatabasePort = getDb()): FocusSession | null {
  const cur = getFocusSession(id, db);
  if (!cur) return null;
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM focus_sessions WHERE id = ?;', [id]);
    if (cur.taskId) syncFocusTaskCount(cur.taskId, db);
  });
  return cur;
}

export function getFocusSession(id: string, db: SqlDatabasePort = getDb()): FocusSession | null {
  const r = db.getFirstSync<Record<string, unknown>>('SELECT * FROM focus_sessions WHERE id = ?;', [id]);
  return r ? mapSession(r) : null;
}

/** Focus sessions only (breaks are kept for completeness but not shown), newest first. */
export function getFocusSessionsForDate(logicalDate: string, db: SqlDatabasePort = getDb()): FocusSession[] {
  return db
    .getAllSync<Record<string, unknown>>(
      `SELECT * FROM focus_sessions WHERE logical_date = ? AND kind = 'FOCUS' ORDER BY started_at DESC;`,
      [logicalDate],
    )
    .map(mapSession);
}

/** Keyset-paginated history of focus sessions, newest first. */
export function getFocusSessionsPage(
  opts: { beforeStartedAt?: string | null; limit?: number } = {},
  db: SqlDatabasePort = getDb(),
): FocusSession[] {
  const limit = opts.limit ?? 40;
  const rows = opts.beforeStartedAt
    ? db.getAllSync<Record<string, unknown>>(
        `SELECT * FROM focus_sessions WHERE kind = 'FOCUS' AND started_at < ? ORDER BY started_at DESC LIMIT ?;`,
        [opts.beforeStartedAt, limit],
      )
    : db.getAllSync<Record<string, unknown>>(
        `SELECT * FROM focus_sessions WHERE kind = 'FOCUS' ORDER BY started_at DESC LIMIT ?;`,
        [limit],
      );
  return rows.map(mapSession);
}

export interface FocusDayProgress {
  logicalDate: string;
  completed: number;
  abandoned: number;
  focusMs: number;
  goal: number;
}

export function getFocusDayProgress(
  logicalDate: string,
  goal: number,
  db: SqlDatabasePort = getDb(),
): FocusDayProgress {
  const r = db.getFirstSync<{ c: number | null; a: number | null; ms: number | null }>(
    `SELECT
       SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS c,
       SUM(CASE WHEN status = 'ABANDONED' THEN 1 ELSE 0 END) AS a,
       SUM(actual_ms) AS ms
     FROM focus_sessions WHERE logical_date = ? AND kind = 'FOCUS';`,
    [logicalDate],
  );
  return {
    logicalDate,
    completed: Number(r?.c ?? 0),
    abandoned: Number(r?.a ?? 0),
    focusMs: Number(r?.ms ?? 0),
    goal,
  };
}
