import { formatChineseDate, formatLocalDate, parseLocalDateTime } from '../../shared/date';
import { occursOn, repeatLabel } from '../../shared/recurrence';
import type { ScheduleItem } from '../../shared/types';

export type OverviewFilter = 'all' | 'today' | 'week' | 'repeat' | 'completed';

export interface OverviewCounts {
  total: number;
  today: number;
  week: number;
  repeating: number;
  completed: number;
}

export interface OverviewGroup {
  key: string;
  label: string;
  note: string;
  tone: 'repeat' | 'future' | 'past' | 'filtered';
  items: ScheduleItem[];
}

const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const isCompletedForOverview = (schedule: ScheduleItem, today: string): boolean =>
  schedule.repeat !== 'none' ? Boolean(schedule.completedDates?.includes(today)) : schedule.completed;

export function occursWithinDays(schedule: ScheduleItem, today: string, days: number): boolean {
  const base = parseLocalDateTime(today, '00:00');
  for (let offset = 0; offset < days; offset += 1) {
    if (occursOn(schedule, formatLocalDate(addDays(base, offset)))) return true;
  }
  return false;
}

export function getOverviewCounts(schedules: ScheduleItem[], today: string): OverviewCounts {
  return {
    total: schedules.length,
    today: schedules.filter((schedule) => occursOn(schedule, today)).length,
    week: schedules.filter((schedule) => occursWithinDays(schedule, today, 7)).length,
    repeating: schedules.filter((schedule) => schedule.repeat !== 'none').length,
    completed: schedules.filter((schedule) => isCompletedForOverview(schedule, today)).length,
  };
}

function matchesFilter(schedule: ScheduleItem, filter: OverviewFilter, today: string): boolean {
  if (filter === 'today') return occursOn(schedule, today);
  if (filter === 'week') return occursWithinDays(schedule, today, 7);
  if (filter === 'repeat') return schedule.repeat !== 'none';
  if (filter === 'completed') return isCompletedForOverview(schedule, today);
  return true;
}

export function filterOverviewSchedules(
  schedules: ScheduleItem[],
  filter: OverviewFilter,
  today: string,
  query = '',
): ScheduleItem[] {
  const needle = query.trim().toLocaleLowerCase('zh-CN');
  return schedules.filter((schedule) => {
    if (!matchesFilter(schedule, filter, today)) return false;
    if (!needle) return true;
    const haystack = `${schedule.title} ${schedule.note} ${schedule.date} ${schedule.startTime} ${repeatLabel(schedule)}`.toLocaleLowerCase('zh-CN');
    return haystack.includes(needle);
  });
}

const byTime = (left: ScheduleItem, right: ScheduleItem): number =>
  left.startTime.localeCompare(right.startTime) || left.title.localeCompare(right.title, 'zh-CN');

export function formatOverviewDate(date: string, today: string): string {
  const tomorrow = formatLocalDate(addDays(parseLocalDateTime(today, '00:00'), 1));
  if (date === today) return `今天 · ${formatChineseDate(parseLocalDateTime(date, '00:00')).replace(' · ', ' ')}`;
  if (date === tomorrow) return `明天 · ${formatChineseDate(parseLocalDateTime(date, '00:00')).replace(' · ', ' ')}`;
  const value = parseLocalDateTime(date, '00:00');
  const prefix = value.getFullYear() === parseLocalDateTime(today, '00:00').getFullYear() ? '' : `${value.getFullYear()}年`;
  return `${prefix}${formatChineseDate(value)}`;
}

export function formatScheduleDate(date: string): string {
  const value = parseLocalDateTime(date, '00:00');
  return `${value.getMonth() + 1}月${value.getDate()}日`;
}

export function groupOverviewSchedules(schedules: ScheduleItem[], filter: OverviewFilter, today: string): OverviewGroup[] {
  if (filter !== 'all') {
    const labels: Record<Exclude<OverviewFilter, 'all'>, [string, string, OverviewGroup['tone']]> = {
      today: ['today', '今天', 'filtered'],
      week: ['week', '未来 7 天', 'filtered'],
      repeat: ['repeat', '重复日程', 'repeat'],
      completed: ['completed', '已完成', 'filtered'],
    };
    const [key, label, tone] = labels[filter];
    return [{ key, label, note: `${schedules.length} 条`, tone, items: [...schedules].sort(byTime) }];
  }

  const groups: OverviewGroup[] = [];
  const repeating = schedules.filter((schedule) => schedule.repeat !== 'none').sort(byTime);
  if (repeating.length > 0) {
    groups.push({ key: 'repeat', label: '重复日程', note: `${repeating.length} 条循环安排`, tone: 'repeat', items: repeating });
  }

  const dated = new Map<string, ScheduleItem[]>();
  for (const schedule of schedules.filter((item) => item.repeat === 'none' && item.date >= today)) {
    const items = dated.get(schedule.date) ?? [];
    items.push(schedule);
    dated.set(schedule.date, items);
  }
  for (const date of [...dated.keys()].sort()) {
    const items = dated.get(date)!.sort(byTime);
    groups.push({ key: `date:${date}`, label: formatOverviewDate(date, today), note: `${items.length} 条`, tone: 'future', items });
  }

  const past = schedules.filter((schedule) => schedule.repeat === 'none' && schedule.date < today)
    .sort((left, right) => right.date.localeCompare(left.date) || left.startTime.localeCompare(right.startTime));
  if (past.length > 0) {
    groups.push({ key: 'past', label: '过去的日程', note: `${past.length} 条已完成或过期记录`, tone: 'past', items: past });
  }
  return groups;
}
