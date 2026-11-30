import { getDb, type SqlDatabasePort } from '@/shared/db/client';
import { generateId } from '@/shared/lib/id';

export interface FocusTask {
  id: string;
  title: string;
  colorHex: string;
  estimatedPomodoros: number;
  completedPomodoros: number;
  isDone: boolean;
  sortOrder: number;
  createdAt: string;
  completedAt: string | null;
}

/** Task colors, picked to read on both themes. */
export const FOCUS_TASK_COLORS = ['#6366F1', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#8B5CF6', '#64748B'] as const;

export const MAX_TASK_ESTIMATE = 10;

function mapTask(r: Record<string, unknown>): FocusTask {
  return {
    id: String(r.id),
    title: String(r.title),
    colorHex: String(r.color_hex),
    estimatedPomodoros: Number(r.estimated_pomodoros),
    completedPomodoros: Number(r.completed_pomodoros),
    isDone: Number(r.is_done) === 1,
    sortOrder: Number(r.sort_order),
    createdAt: String(r.created_at),
    completedAt: r.completed_at ? String(r.completed_at) : null,
  };
}

/** Open tasks in the user's order, then the latest done ones. */
export function getFocusTasks(
  opts: { includeDone?: boolean; doneLimit?: number } = {},
  db: SqlDatabasePort = getDb(),
): FocusTask[] {
  const open = db
    .getAllSync<Record<string, unknown>>(
      'SELECT * FROM focus_tasks WHERE is_done = 0 ORDER BY sort_order ASC, created_at ASC;',
    )
    .map(mapTask);
  if (!opts.includeDone) return open;
  const done = db
    .getAllSync<Record<string, unknown>>(
      'SELECT * FROM focus_tasks WHERE is_done = 1 ORDER BY completed_at DESC LIMIT ?;',
      [opts.doneLimit ?? 30],
    )
    .map(mapTask);
  return [...open, ...done];
}

export function getFocusTask(id: string, db: SqlDatabasePort = getDb()): FocusTask | null {
  const r = db.getFirstSync<Record<string, unknown>>('SELECT * FROM focus_tasks WHERE id = ?;', [id]);
  return r ? mapTask(r) : null;
}

export function upsertFocusTask(
  input: { id?: string; title: string; colorHex: string; estimatedPomodoros: number },
  db: SqlDatabasePort = getDb(),
): FocusTask {
  const title = input.title.trim().slice(0, 80);
  const estimate = Math.min(MAX_TASK_ESTIMATE, Math.max(1, Math.round(input.estimatedPomodoros)));
  if (input.id) {
    db.runSync('UPDATE focus_tasks SET title = ?, color_hex = ?, estimated_pomodoros = ? WHERE id = ?;', [
      title, input.colorHex, estimate, input.id,
    ]);
    return getFocusTask(input.id, db)!;
  }
  const id = generateId('ftask');
  const max = db.getFirstSync<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM focus_tasks;');
  db.runSync(
    `INSERT INTO focus_tasks (id, title, color_hex, estimated_pomodoros, completed_pomodoros, is_done, sort_order, created_at)
     VALUES (?, ?, ?, ?, 0, 0, ?, ?);`,
    [id, title, input.colorHex, estimate, (max?.m ?? -1) + 1, new Date().toISOString()],
  );
  return getFocusTask(id, db)!;
}

export function setFocusTaskDone(id: string, done: boolean, db: SqlDatabasePort = getDb()): void {
  db.runSync('UPDATE focus_tasks SET is_done = ?, completed_at = ? WHERE id = ?;', [
    done ? 1 : 0, done ? new Date().toISOString() : null, id,
  ]);
}

export function deleteFocusTask(id: string, db: SqlDatabasePort = getDb()): void {
  db.runSync('DELETE FROM focus_tasks WHERE id = ?;', [id]);
}

export function reorderFocusTasks(orderedIds: string[], db: SqlDatabasePort = getDb()): void {
  db.withTransactionSync(() => {
    orderedIds.forEach((id, i) => db.runSync('UPDATE focus_tasks SET sort_order = ? WHERE id = ?;', [i, id]));
  });
}

/** Recounts a task's finished focus sessions from the log, so edits and deletions stay consistent. */
export function syncFocusTaskCount(taskId: string, db: SqlDatabasePort = getDb()): void {
  db.runSync(
    `UPDATE focus_tasks SET completed_pomodoros = (
       SELECT COUNT(*) FROM focus_sessions
       WHERE task_id = ? AND kind = 'FOCUS' AND status = 'COMPLETED'
     ) WHERE id = ?;`,
    [taskId, taskId],
  );
}
