import type { SQLiteDatabase } from 'expo-sqlite';

import { getTask, updateTask, type TaskRow } from '@/db';
import { readDue } from '@/domain/time';
import { removeTaskEvent, saveTaskEvent } from '@/services/calendarDevice';

/** Some tasks from earlier versions have an event in the phone calendar. It follows the task. */
export async function syncLinkedEvent(db: SQLiteDatabase, taskId: string): Promise<void> {
  const task = await getTask(db, taskId);
  if (!task?.calendar_id || !task.calendar_event_id) return;
  const span = eventSpan(task);
  if (!span) return;
  const saved = await saveTaskEvent({
    calendarId: task.calendar_id,
    existingEventId: task.calendar_event_id,
    title: task.title,
    notes: task.notes,
    start: span.start,
    end: span.end,
    allDay: task.all_day === 1,
  });
  if (saved.eventId === task.calendar_event_id && saved.calendarId === task.calendar_id) return;
  await updateTask(db, taskId, { calendar_id: saved.calendarId, calendar_event_id: saved.eventId });
}

export async function removeLinkedEvent(task: TaskRow): Promise<void> {
  if (task.calendar_event_id) await removeTaskEvent(task.calendar_event_id);
}

function eventSpan(task: TaskRow): { start: Date; end: Date } | null {
  if (!task.due_at) return null;
  const end = readDue(task.due_at, task.all_day === 1);
  if (task.all_day === 1) {
    const next = new Date(end.getTime());
    next.setDate(next.getDate() + 1);
    return { start: end, end: next };
  }
  return task.start_at ? { start: new Date(task.start_at), end } : null;
}
