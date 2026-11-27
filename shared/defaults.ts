import type { AppData, AppSettings, BackgroundSetting, GlassAppearance, NoteConfig, ScheduleItem } from './types';

export const defaultGlass: GlassAppearance = {
  material: 'liquid',
  opacity: 0.34,
  blur: 26,
  tint: '#e8f3f5',
  saturation: 1.38,
  refraction: 14,
  highlight: 0.66,
  radius: 24,
};

export const defaultNoteBackground: BackgroundSetting = {
  type: 'color',
  value: '#fbf6ec',
  opacity: 0.94,
  blur: 0,
  fit: 'cover',
};

export const defaultAppBackground: BackgroundSetting = {
  type: 'color',
  value: '#eee8de',
  opacity: 1,
  blur: 0,
  fit: 'cover',
};

export const defaultSettings: AppSettings = {
  defaultReminderMinutes: 5,
  autoLaunch: false,
  alwaysOnTop: false,
  desktopLayer: true,
  soundEnabled: true,
  startupReminder: true,
  fontSize: 14,
  themeColor: '#3f7b86',
  noteGlass: { ...defaultGlass },
  settingsGlass: { ...defaultGlass, opacity: 0.28, blur: 30, highlight: 0.58, radius: 22 },
  layoutDensity: 'cozy',
  settingsLayout: 'two-column',
  noteVisible: true,
  noteBackground: defaultNoteBackground,
  appBackground: defaultAppBackground,
};

export const createDefaultNote = (id = 'main', name = '今日日程'): NoteConfig => ({
  id,
  name,
  dateMode: 'today',
  fixedDate: '',
  visible: true,
  createdAt: new Date().toISOString(),
});

export const defaultData = (): AppData => ({
  version: 6,
  schedules: [],
  settings: structuredClone(defaultSettings),
  notes: [createDefaultNote()],
  wallpapers: [],
  reminderLog: {},
  snoozes: {},
});

export const createSchedule = (date: string, reminderMinutes: number): ScheduleItem => {
  const now = new Date();
  const roundedMinutes = now.getMinutes() < 30 ? 30 : 60;
  const start = new Date(now);
  start.setMinutes(roundedMinutes, 0, 0);
  const timestamp = now.toISOString();
  return {
    id: '',
    date,
    startTime: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
    endTime: '',
    title: '',
    note: '',
    reminderMinutes,
    repeat: 'none',
    repeatDays: [],
    repeatUntil: '',
    completed: false,
    completedDates: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};
