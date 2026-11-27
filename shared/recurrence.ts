import { isValidDate, parseLocalDateTime } from './date';
import type { ScheduleItem } from './types';

export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const occursOn = (schedule: ScheduleItem, date: string): boolean => {
  if (!isValidDate(date) || date < schedule.date) return false;
  if (schedule.repeatUntil && date > schedule.repeatUntil) return false;
  if (schedule.repeat === 'none') return schedule.date === date;
  if (schedule.repeat === 'daily') return true;
  const weekday = parseLocalDateTime(date, '00:00').getDay();
  if (schedule.repeat === 'weekdays') return weekday >= 1 && weekday <= 5;
  return Array.isArray(schedule.repeatDays) && schedule.repeatDays.includes(weekday);
};

export const repeatLabel = (schedule: Pick<ScheduleItem, 'repeat' | 'repeatDays' | 'repeatUntil'>): string => {
  let label = '不重复';
  if (schedule.repeat === 'daily') label = '每天';
  if (schedule.repeat === 'weekdays') label = '工作日';
  if (schedule.repeat === 'custom') {
    const days = [...(schedule.repeatDays ?? [])].sort().map((day) => WEEKDAY_LABELS[day]).join('、');
    label = days ? days : '自定义';
  }
  if (schedule.repeat !== 'none' && schedule.repeatUntil) label += `，至 ${schedule.repeatUntil}`;
  return label;
};
