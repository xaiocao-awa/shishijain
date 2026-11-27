import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createDefaultNote, defaultAppBackground, defaultData, defaultNoteBackground, defaultSettings } from '../shared/defaults';
import { formatLocalDate, isValidDate, isValidTime } from '../shared/date';
import type {
  AppData, AppSettings, BackgroundSetting, BackupPayload, GlassAppearance, NoteConfig, RepeatRule,
  ScheduleInput, ScheduleItem, WallpaperItem, WindowBounds,
} from '../shared/types';

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const normalizeBackground = (value: Partial<BackgroundSetting> | undefined, fallback: BackgroundSetting): BackgroundSetting => ({
  type: value?.type === 'image' || value?.type === 'video' ? value.type : value?.type === 'color' ? 'color' : fallback.type,
  value: typeof value?.value === 'string' ? value.value : fallback.value,
  opacity: clamp(Number(value?.opacity ?? fallback.opacity), 0.2, 1),
  blur: clamp(Number(value?.blur ?? fallback.blur), 0, 30),
  fit: value?.fit === 'contain' || value?.fit === 'fill' ? value.fit : 'cover',
});

const normalizeGlass = (value: Partial<GlassAppearance> | undefined, fallback: GlassAppearance): GlassAppearance => {
  const tint = value?.tint;
  return {
    material: value?.material === 'frosted' || value?.material === 'paper' ? value.material : value?.material === 'liquid' ? 'liquid' : fallback.material,
    opacity: clamp(Number(value?.opacity ?? fallback.opacity), 0.08, 0.92),
    blur: clamp(Number(value?.blur ?? fallback.blur), 0, 50),
    tint: tint && /^#[0-9a-fA-F]{6}$/.test(tint) ? tint : fallback.tint,
    saturation: clamp(Number(value?.saturation ?? fallback.saturation), 0.8, 2),
    refraction: clamp(Number(value?.refraction ?? fallback.refraction), 0, 40),
    highlight: clamp(Number(value?.highlight ?? fallback.highlight), 0, 1),
    radius: clamp(Number(value?.radius ?? fallback.radius), 6, 40),
  };
};

const normalizeRepeat = (value: unknown): RepeatRule =>
  value === 'daily' || value === 'weekdays' || value === 'custom' ? value : 'none';

const normalizeRepeatDays = (value: unknown): number[] => {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
};

const normalizeBounds = (value: Partial<WindowBounds> | undefined): WindowBounds | undefined => {
  if (!value || ![value.x, value.y, value.width, value.height].every((item) => Number.isFinite(item))) return undefined;
  const width = Math.max(320, Math.round(value.width!));
  const height = Math.max(300, Math.round(value.height!));
  return { x: Math.round(value.x!), y: Math.round(value.y!), width, height };
};

export class Store {
  private data: AppData;

  constructor(private readonly filePath: string) {
    this.data = this.load();
  }

  snapshot(): AppData {
    return structuredClone(this.data);
  }

  saveSchedule(input: ScheduleInput): ScheduleItem {
    if (!isValidDate(input.date)) throw new Error('请选择有效日期');
    if (!isValidTime(input.startTime)) throw new Error('请选择有效开始时间');
    if (input.endTime && !isValidTime(input.endTime)) throw new Error('请选择有效结束时间');
    if (input.endTime && input.endTime < input.startTime) throw new Error('结束时间不能早于开始时间');
    const title = input.title.trim();
    if (!title) throw new Error('请填写日程标题');
    if (input.repeatUntil && !isValidDate(input.repeatUntil)) throw new Error('请选择有效的重复截止日期');
    if (input.repeat === 'custom' && normalizeRepeatDays(input.repeatDays).length === 0) throw new Error('自定义重复至少选择一个星期');

    const now = new Date().toISOString();
    const index = input.id ? this.data.schedules.findIndex((item) => item.id === input.id) : -1;
    const previous = index >= 0 ? this.data.schedules[index] : undefined;
    const schedule: ScheduleItem = {
      id: previous?.id ?? randomUUID(),
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime || '',
      title: title.slice(0, 200),
      note: String(input.note ?? '').trim().slice(0, 5000),
      reminderMinutes: clamp(Math.round(Number(input.reminderMinutes) || 0), 0, 1440),
      repeat: normalizeRepeat(input.repeat),
      repeatDays: normalizeRepeatDays(input.repeatDays),
      repeatUntil: input.repeatUntil && isValidDate(input.repeatUntil) ? input.repeatUntil : '',
      completed: Boolean(input.completed),
      completedDates: Array.isArray(input.completedDates) ? input.completedDates.filter(isValidDate) : previous?.completedDates ?? [],
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };

    if (index >= 0) this.data.schedules[index] = schedule;
    else this.data.schedules.push(schedule);
    this.persist();
    return structuredClone(schedule);
  }

  deleteSchedule(id: string): void {
    this.data.schedules = this.data.schedules.filter((item) => item.id !== id);
    for (const key of Object.keys(this.data.reminderLog)) {
      if (key.startsWith(`${id}:`)) delete this.data.reminderLog[key];
    }
    for (const key of Object.keys(this.data.snoozes)) {
      if (key.startsWith(`${id}:`)) delete this.data.snoozes[key];
    }
    this.persist();
  }

  saveSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.data.settings;
    this.data.settings = {
      ...current,
      ...patch,
      defaultReminderMinutes: clamp(Math.round(Number(patch.defaultReminderMinutes ?? current.defaultReminderMinutes)), 0, 1440),
      startupReminder: typeof patch.startupReminder === 'boolean' ? patch.startupReminder : current.startupReminder,
      fontSize: clamp(Number(patch.fontSize ?? current.fontSize), 12, 22),
      themeColor: /^#[0-9a-fA-F]{6}$/.test(patch.themeColor ?? '') ? patch.themeColor! : current.themeColor,
      noteGlass: normalizeGlass(patch.noteGlass, current.noteGlass),
      settingsGlass: normalizeGlass(patch.settingsGlass, current.settingsGlass),
      layoutDensity: patch.layoutDensity === 'compact' || patch.layoutDensity === 'cozy' ? patch.layoutDensity : current.layoutDensity,
      settingsLayout: patch.settingsLayout === 'single-column' || patch.settingsLayout === 'two-column' ? patch.settingsLayout : current.settingsLayout,
      noteBackground: normalizeBackground(patch.noteBackground, current.noteBackground),
      appBackground: normalizeBackground(patch.appBackground, current.appBackground),
    };
    this.persist();
    return structuredClone(this.data.settings);
  }

  createNote(): NoteConfig {
    if (this.data.notes.length >= 12) throw new Error('最多支持 12 个便签');
    const note = createDefaultNote(randomUUID(), `日程便签 ${this.data.notes.length + 1}`);
    note.fixedDate = formatLocalDate(new Date());
    this.data.notes.push(note);
    this.persist();
    return structuredClone(note);
  }

  updateNote(id: string, patch: Partial<NoteConfig>): NoteConfig {
    const note = this.data.notes.find((item) => item.id === id);
    if (!note) throw new Error('便签不存在');
    if (typeof patch.name === 'string' && patch.name.trim()) note.name = patch.name.trim().slice(0, 30);
    if (patch.dateMode === 'fixed' || patch.dateMode === 'today') note.dateMode = patch.dateMode;
    if (typeof patch.fixedDate === 'string' && isValidDate(patch.fixedDate)) note.fixedDate = patch.fixedDate;
    if (note.dateMode === 'fixed' && !isValidDate(note.fixedDate)) note.fixedDate = formatLocalDate(new Date());
    if (typeof patch.visible === 'boolean') note.visible = patch.visible;
    const bounds = normalizeBounds(patch.bounds);
    if (bounds) note.bounds = bounds;
    this.persist();
    return structuredClone(note);
  }

  deleteNote(id: string): void {
    if (this.data.notes.length <= 1) throw new Error('至少保留一个便签');
    this.data.notes = this.data.notes.filter((item) => item.id !== id);
    this.persist();
  }

  addWallpaper(wallpaper: WallpaperItem): WallpaperItem {
    if (this.data.wallpapers.length >= 100) throw new Error('壁纸库最多保存 100 项');
    this.data.wallpapers.unshift(structuredClone(wallpaper));
    this.persist();
    return structuredClone(wallpaper);
  }

  deleteWallpaper(id: string): WallpaperItem | undefined {
    const wallpaper = this.data.wallpapers.find((item) => item.id === id);
    this.data.wallpapers = this.data.wallpapers.filter((item) => item.id !== id);
    if (wallpaper) this.persist();
    return wallpaper ? structuredClone(wallpaper) : undefined;
  }

  exportBackup(): BackupPayload {
    return {
      format: 'shishijian-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      schedules: structuredClone(this.data.schedules),
      settings: structuredClone(this.data.settings),
      notes: structuredClone(this.data.notes),
    };
  }

  importBackup(payload: BackupPayload, mode: 'merge' | 'replace'): { scheduleCount: number; noteCount: number } {
    if (!payload || payload.format !== 'shishijian-backup' || !Array.isArray(payload.schedules) || !Array.isArray(payload.notes)) {
      throw new Error('备份文件格式不正确');
    }
    const importedSchedules = payload.schedules
      .map((item) => this.normalizeImportedSchedule(item))
      .filter((item): item is ScheduleItem => item !== null);
    const importedNotes = this.normalizeImportedNotes(payload.notes);

    if (mode === 'replace') {
      const currentBackgrounds = {
        noteBackground: this.data.settings.noteBackground,
        appBackground: this.data.settings.appBackground,
      };
      this.data.schedules = importedSchedules;
      this.data.settings = this.normalizeImportedSettings(payload.settings, currentBackgrounds);
      this.data.notes = importedNotes;
    } else {
      const scheduleMap = new Map(this.data.schedules.map((item) => [item.id, item]));
      for (const item of importedSchedules) scheduleMap.set(item.id, item);
      this.data.schedules = [...scheduleMap.values()];

      const noteMap = new Map(this.data.notes.map((item) => [item.id, item]));
      for (const item of importedNotes) noteMap.set(item.id, item);
      this.data.notes = [...noteMap.values()].slice(0, 12);
      if (this.data.notes.length === 0) this.data.notes = [createDefaultNote()];
    }

    this.data.reminderLog = {};
    this.data.snoozes = {};
    this.persist();
    return { scheduleCount: importedSchedules.length, noteCount: importedNotes.length };
  }

  markReminderTriggered(key: string): void {
    this.data.reminderLog[key] = { triggeredAt: new Date().toISOString() };
    delete this.data.snoozes[key];
    this.persist();
  }

  snooze(key: string, until: Date): void {
    this.data.snoozes[key] = until.toISOString();
    this.persist();
  }

  private normalizeImportedSchedule(item: Partial<ScheduleItem>): ScheduleItem | null {
    if (!item || typeof item !== 'object' || !item.title?.trim() || !isValidDate(item.date ?? '') || !isValidTime(item.startTime ?? '')) return null;
    if (item.endTime && !isValidTime(item.endTime)) return null;
    const now = new Date().toISOString();
    return {
      id: typeof item.id === 'string' && item.id ? item.id : randomUUID(),
      date: item.date!,
      startTime: item.startTime!,
      endTime: item.endTime || '',
      title: item.title.trim().slice(0, 200),
      note: String(item.note ?? '').trim().slice(0, 5000),
      reminderMinutes: clamp(Math.round(Number(item.reminderMinutes) || 0), 0, 1440),
      repeat: normalizeRepeat(item.repeat),
      repeatDays: normalizeRepeatDays(item.repeatDays),
      repeatUntil: item.repeatUntil && isValidDate(item.repeatUntil) ? item.repeatUntil : '',
      completed: Boolean(item.completed),
      completedDates: Array.isArray(item.completedDates) ? item.completedDates.filter(isValidDate) : [],
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      updatedAt: now,
    };
  }

  private normalizeImportedNotes(notes: NoteConfig[]): NoteConfig[] {
    const result: NoteConfig[] = [];
    const ids = new Set<string>();
    for (const value of notes.slice(0, 12)) {
      if (!value || typeof value !== 'object') continue;
      const id = typeof value.id === 'string' && value.id && !ids.has(value.id) ? value.id : randomUUID();
      ids.add(id);
      result.push({
        id,
        name: typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 30) : `日程便签 ${result.length + 1}`,
        dateMode: value.dateMode === 'fixed' ? 'fixed' : 'today',
        fixedDate: isValidDate(value.fixedDate ?? '') ? value.fixedDate : formatLocalDate(new Date()),
        visible: value.visible !== false,
        bounds: normalizeBounds(value.bounds),
        createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
      });
    }
    return result.length > 0 ? result : [createDefaultNote()];
  }

  private normalizeStoredWallpapers(value: WallpaperItem[] | undefined): WallpaperItem[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    return value.filter((item) => {
      if (!item || typeof item !== 'object' || !item.id || !item.name || !item.value || seen.has(item.id)) return false;
      if (item.kind !== 'image' && item.kind !== 'video') return false;
      if (item.source !== 'local' && item.source !== 'wallpaper-engine') return false;
      seen.add(item.id);
      return true;
    }).slice(0, 100).map((item) => ({
      id: item.id,
      name: String(item.name).slice(0, 100),
      kind: item.kind,
      value: item.value,
      thumbnail: typeof item.thumbnail === 'string' ? item.thumbnail : undefined,
      source: item.source,
      workshopId: typeof item.workshopId === 'string' ? item.workshopId : undefined,
      fileSize: Number(item.fileSize) || 0,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    }));
  }

  private normalizeImportedSettings(value: Partial<AppSettings> | undefined, backgrounds: Pick<AppSettings, 'noteBackground' | 'appBackground'>): AppSettings {
    const themeColor = value?.themeColor;
    const raw = { ...(value ?? {}) } as Partial<AppSettings> & { glass?: Partial<GlassAppearance> };
    const legacyGlass = raw.glass;
    delete raw.glass;
    return {
      ...defaultSettings,
      ...raw,
      defaultReminderMinutes: clamp(Math.round(Number(value?.defaultReminderMinutes ?? 5)), 0, 1440),
      fontSize: clamp(Number(value?.fontSize ?? 14), 12, 22),
      themeColor: themeColor && /^#[0-9a-fA-F]{6}$/.test(themeColor) ? themeColor : defaultSettings.themeColor,
      noteGlass: normalizeGlass(value?.noteGlass ?? legacyGlass, defaultSettings.noteGlass),
      settingsGlass: normalizeGlass(value?.settingsGlass ?? legacyGlass, defaultSettings.settingsGlass),
      startupReminder: value?.startupReminder !== false,
      layoutDensity: value?.layoutDensity === 'compact' ? 'compact' : 'cozy',
      settingsLayout: value?.settingsLayout === 'single-column' ? 'single-column' : 'two-column',
      noteBackground: backgrounds.noteBackground,
      appBackground: backgrounds.appBackground,
    };
  }

  private load(): AppData {
    const fallback = defaultData();
    try {
      if (!fs.existsSync(this.filePath)) return fallback;
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<AppData> & { version?: number };
      const settings = { ...(parsed.settings ?? defaultSettings) } as Partial<AppSettings> & { glass?: Partial<GlassAppearance> };
      const legacyGlass = settings.glass;
      delete settings.glass;
      const loaded: AppData = {
        version: 6,
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
        settings: {
          ...defaultSettings,
          ...settings,
          noteGlass: normalizeGlass(settings.noteGlass ?? legacyGlass, defaultSettings.noteGlass),
          settingsGlass: normalizeGlass(settings.settingsGlass ?? legacyGlass, defaultSettings.settingsGlass),
          startupReminder: settings.startupReminder !== false,
          layoutDensity: settings.layoutDensity === 'compact' ? 'compact' : 'cozy',
          settingsLayout: settings.settingsLayout === 'single-column' ? 'single-column' : 'two-column',
          noteBackground: normalizeBackground(settings.noteBackground, defaultNoteBackground),
          appBackground: normalizeBackground(settings.appBackground, defaultAppBackground),
        },
        notes: this.normalizeImportedNotes(Array.isArray(parsed.notes) && parsed.notes.length > 0 ? parsed.notes : [createDefaultNote()]),
        wallpapers: this.normalizeStoredWallpapers(parsed.wallpapers),
        reminderLog: parsed.reminderLog && typeof parsed.reminderLog === 'object' ? parsed.reminderLog : {},
        snoozes: parsed.snoozes && typeof parsed.snoozes === 'object' ? parsed.snoozes : {},
      };
      const cutoff = Date.now() - 45 * 24 * 60 * 60 * 1000;
      for (const [key, entry] of Object.entries(loaded.reminderLog)) {
        if (new Date(entry.triggeredAt).getTime() < cutoff) delete loaded.reminderLog[key];
      }
      return loaded;
    } catch {
      try {
        if (fs.existsSync(this.filePath)) {
          fs.copyFileSync(this.filePath, `${this.filePath}.corrupt-${Date.now()}`);
        }
      } catch {
        // Ignore backup failure and start with safe defaults.
      }
      return fallback;
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
    if (fs.existsSync(this.filePath)) {
      try {
        fs.copyFileSync(this.filePath, `${this.filePath}.backup`);
      } catch {
        // A backup failure should not block saving the current data.
      }
    }
    fs.renameSync(tempPath, this.filePath);
  }
}
