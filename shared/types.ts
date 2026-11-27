export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'custom';
export type BackgroundType = 'color' | 'image' | 'video';
export type BackgroundFit = 'cover' | 'contain' | 'fill';
export type BackgroundTarget = 'note' | 'app';
export type NoteDateMode = 'today' | 'fixed';
export type GlassMaterial = 'liquid' | 'frosted' | 'paper';
export type LayoutDensity = 'cozy' | 'compact';
export type SettingsLayout = 'two-column' | 'single-column';

export interface GlassAppearance {
  material: GlassMaterial;
  opacity: number;
  blur: number;
  tint: string;
  saturation: number;
  refraction: number;
  highlight: number;
  radius: number;
}
export type WallpaperKind = 'image' | 'video';
export type WallpaperSource = 'local' | 'wallpaper-engine';

export interface WallpaperItem {
  id: string;
  name: string;
  kind: WallpaperKind;
  value: string;
  thumbnail?: string;
  source: WallpaperSource;
  workshopId?: string;
  fileSize: number;
  createdAt: string;
}

export interface WallpaperCandidate {
  key: string;
  name: string;
  previewUrl?: string;
  supported: boolean;
  detail: string;
  workshopId: string;
}

export interface ScheduleItem {
  id: string;
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  note: string;
  reminderMinutes: number;
  repeat: RepeatRule;
  repeatDays?: number[];
  repeatUntil?: string;
  completed: boolean;
  completedDates?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BackgroundSetting {
  type: BackgroundType;
  value: string;
  opacity: number;
  blur: number;
  fit: BackgroundFit;
}

export interface AppSettings {
  defaultReminderMinutes: number;
  autoLaunch: boolean;
  alwaysOnTop: boolean;
  desktopLayer: boolean;
  soundEnabled: boolean;
  startupReminder: boolean;
  fontSize: number;
  themeColor: string;
  noteGlass: GlassAppearance;
  settingsGlass: GlassAppearance;
  layoutDensity: LayoutDensity;
  settingsLayout: SettingsLayout;
  /** Kept for migration compatibility; per-note visibility now lives on NoteConfig. */
  noteVisible: boolean;
  noteBackground: BackgroundSetting;
  appBackground: BackgroundSetting;
}

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NoteConfig {
  id: string;
  name: string;
  dateMode: NoteDateMode;
  fixedDate: string;
  visible: boolean;
  bounds?: WindowBounds;
  createdAt: string;
}

export interface AppData {
  version: 6;
  schedules: ScheduleItem[];
  settings: AppSettings;
  notes: NoteConfig[];
  wallpapers: WallpaperItem[];
  reminderLog: Record<string, { triggeredAt: string }>;
  snoozes: Record<string, string>;
}

export interface ScheduleInput {
  id?: string;
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  note: string;
  reminderMinutes: number;
  repeat: RepeatRule;
  repeatDays?: number[];
  repeatUntil?: string;
  completed: boolean;
  completedDates?: string[];
}

export interface ReminderPayload {
  key: string;
  schedule: ScheduleItem;
  occurrenceDate: string;
  isTest?: boolean;
  isStartup?: boolean;
}

export interface BackupPayload {
  format: 'shishijian-backup';
  version: 1;
  exportedAt: string;
  schedules: ScheduleItem[];
  settings: AppSettings;
  notes: NoteConfig[];
}

export interface ImportResult {
  imported: boolean;
  mode?: 'merge' | 'replace';
  scheduleCount?: number;
  noteCount?: number;
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface ShishiApi {
  getData: () => Promise<AppData>;
  saveSchedule: (input: ScheduleInput) => Promise<ScheduleItem>;
  deleteSchedule: (id: string) => Promise<void>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<AppSettings>;
  createNote: () => Promise<NoteConfig>;
  updateNote: (id: string, patch: Partial<NoteConfig>) => Promise<NoteConfig>;
  deleteNote: (id: string) => Promise<void>;
  showNote: (id: string, visible: boolean) => Promise<void>;
  importWallpapers: () => Promise<number>;
  applyWallpaper: (id: string, target: BackgroundTarget) => Promise<AppSettings>;
  deleteWallpaper: (id: string) => Promise<void>;
  scanWorkshop: (folder?: string) => Promise<WallpaperCandidate[]>;
  chooseWorkshopFolder: () => Promise<WallpaperCandidate[] | null>;
  importWorkshopWallpaper: (key: string) => Promise<WallpaperItem>;
  importBackground: (target: BackgroundTarget) => Promise<void>;
  clearBackground: (target: BackgroundTarget) => Promise<AppSettings>;
  exportBackup: () => Promise<string | null>;
  importBackup: () => Promise<ImportResult>;
  openSettings: () => Promise<void>;
  openOverview: () => Promise<void>;
  hideNote: (noteId: string) => Promise<void>;
  openDataFolder: () => Promise<void>;
  getDataPath: () => Promise<string>;
  dismissReminder: (key: string) => Promise<void>;
  snoozeReminder: (key: string, minutes: number) => Promise<void>;
  getCurrentReminder: () => Promise<ReminderPayload | null>;
  testReminder: () => Promise<void>;
  resizeStart: (noteId: string, edge: ResizeEdge) => Promise<void>;
  resizeMove: (noteId: string) => Promise<void>;
  resizeEnd: (noteId: string) => Promise<void>;
  logError: (message: string) => Promise<void>;
  onDataChanged: (callback: (data: AppData) => void) => () => void;
  onReminderChanged: (callback: (payload: ReminderPayload | null) => void) => () => void;
}

declare global {
  interface Window {
    shishi: ShishiApi;
  }
}
