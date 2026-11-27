import { describe, expect, it } from 'vitest';
import {
  filterOverviewSchedules, getOverviewCounts, groupOverviewSchedules, isCompletedForOverview,
} from '../src/lib/overview';
import type { ScheduleItem } from '../shared/types';

const schedule = (patch: Partial<ScheduleItem>): ScheduleItem => ({
  id: patch.id ?? 'schedule',
  date: '2026-11-22',
  startTime: '09:00',
  endTime: '',
  title: '日程',
  note: '',
  reminderMinutes: 5,
  repeat: 'none',
  completed: false,
  completedDates: [],
  createdAt: '2026-11-20T08:00:00.000Z',
  updatedAt: '2026-11-20T08:00:00.000Z',
  ...patch,
});

const today = '2026-11-22';
const items = [
  schedule({ id: 'today', title: '项目会议', note: '带原型图', startTime: '10:00' }),
  schedule({ id: 'future', title: '交周报', date: '2026-11-23', startTime: '09:30' }),
  schedule({ id: 'past', title: '旧任务', date: '2026-11-21', completed: true }),
  schedule({ id: 'repeat', title: '周会', date: '2026-11-16', startTime: '09:00', repeat: 'custom', repeatDays: [1] }),
];

describe('全部日程总览', () => {
  it('统计今天、未来七天、重复和已完成数量', () => {
    expect(getOverviewCounts(items, today)).toEqual({ total: 4, today: 1, week: 3, repeating: 1, completed: 1 });
  });

  it('筛选今天、本周、重复和已完成', () => {
    expect(filterOverviewSchedules(items, 'today', today).map((item) => item.id)).toEqual(['today']);
    expect(filterOverviewSchedules(items, 'week', today).map((item) => item.id).sort()).toEqual(['future', 'repeat', 'today']);
    expect(filterOverviewSchedules(items, 'repeat', today).map((item) => item.id)).toEqual(['repeat']);
    expect(filterOverviewSchedules(items, 'completed', today).map((item) => item.id)).toEqual(['past']);
  });

  it('搜索标题和备注', () => {
    expect(filterOverviewSchedules(items, 'all', today, '原型').map((item) => item.id)).toEqual(['today']);
    expect(filterOverviewSchedules(items, 'all', today, '周会').map((item) => item.id)).toEqual(['repeat']);
  });

  it('全部视图按重复、未来日期和过去分组', () => {
    const groups = groupOverviewSchedules(filterOverviewSchedules(items, 'all', today), 'all', today);
    expect(groups.map((group) => group.label)).toEqual([
      '重复日程', '今天 · 11月22日 星期日', '明天 · 11月23日 星期一', '过去的日程',
    ]);
    expect(groups[0].items[0].id).toBe('repeat');
    expect(groups[1].items[0].id).toBe('today');
  });

  it('重复日程按当天完成记录判断', () => {
    expect(isCompletedForOverview({ ...items[3], completedDates: [today] }, today)).toBe(true);
    expect(isCompletedForOverview({ ...items[3], completedDates: [] }, today)).toBe(false);
  });
});
