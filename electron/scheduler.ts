import { formatLocalDate, isValidDate, isValidTime, parseLocalDateTime } from '../shared/date';
import { occursOn } from '../shared/recurrence';
import type { AppData, ReminderPayload, ScheduleItem } from '../shared/types';

export { occursOn } from '../shared/recurrence';

export const occurrenceKey = (schedule: ScheduleItem, date: string): string => `${schedule.id}:${date}:${schedule.startTime}`;
export const startupOccurrenceKey = (schedule: ScheduleItem, date: string): string => `startup:${occurrenceKey(schedule, date)}`;

/**
 * Selects one unfinished occurrence to surface right after the app starts.
 * Upcoming schedules win; if the day is already over, the latest unfinished item is shown.
 */
export function findStartupReminder(
  schedules: ScheduleItem[],
  now: Date,
  reminderLog: AppData['reminderLog'],
): ReminderPayload | null {
  const today = formatLocalDate(now);
  const candidates: Array<{ schedule: ScheduleItem; startAt: Date }> = [];

  for (const schedule of schedules) {
    const completedToday = schedule.repeat !== 'none' ? schedule.completedDates?.includes(today) : schedule.completed;
    if (completedToday || !isValidDate(schedule.date) || !isValidTime(schedule.startTime) || !occursOn(schedule, today)) continue;
    const key = occurrenceKey(schedule, today);
    if (reminderLog[key] || reminderLog[startupOccurrenceKey(schedule, today)]) continue;
    candidates.push({ schedule, startAt: parseLocalDateTime(today, schedule.startTime) });
  }

  if (candidates.length === 0) return null;
  const upcoming = candidates.filter((item) => item.startAt >= now).sort((left, right) => left.startAt.getTime() - right.startAt.getTime());
  const overdue = candidates.filter((item) => item.startAt < now).sort((left, right) => right.startAt.getTime() - left.startAt.getTime());
  const selected = upcoming[0] ?? overdue[0];
  return {
    key: startupOccurrenceKey(selected.schedule, today),
    schedule: structuredClone(selected.schedule),
    occurrenceDate: today,
    isStartup: true,
  };
}

export function findDueReminders(
  schedules: ScheduleItem[],
  now: Date,
  reminderLog: AppData['reminderLog'],
  snoozes: AppData['snoozes'],
): ReminderPayload[] {
  const today = formatLocalDate(now);
  const due: ReminderPayload[] = [];

  for (const schedule of schedules) {
    const completedToday = schedule.repeat !== 'none' ? schedule.completedDates?.includes(today) : schedule.completed;
    if (completedToday || !isValidDate(schedule.date) || !isValidTime(schedule.startTime) || !occursOn(schedule, today)) continue;
    const key = occurrenceKey(schedule, today);
    const snoozeAt = snoozes[key] ? new Date(snoozes[key]) : null;
    const isSnoozed = snoozeAt !== null && !Number.isNaN(snoozeAt.getTime());

    if (isSnoozed) {
      if (snoozeAt.getTime() <= now.getTime()) {
        due.push({ key, schedule: structuredClone(schedule), occurrenceDate: today });
      }
      continue;
    }
    if (reminderLog[key]) continue;

    const startAt = parseLocalDateTime(today, schedule.startTime);
    const remindAt = new Date(startAt.getTime() - schedule.reminderMinutes * 60_000);
    const missedBefore = new Date(startAt.getTime() + 30 * 60_000);
    if (now >= remindAt && now <= missedBefore) {
      due.push({ key, schedule: structuredClone(schedule), occurrenceDate: today });
    }
  }

  return due.sort((a, b) => a.schedule.startTime.localeCompare(b.schedule.startTime));
}
