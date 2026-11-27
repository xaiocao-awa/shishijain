import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, protocol, screen, shell, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { defaultAppBackground, defaultNoteBackground } from '../shared/defaults';
import { formatLocalDate } from '../shared/date';
import type {
  AppSettings, BackgroundTarget, BackupPayload, ImportResult, NoteConfig,
  ReminderPayload, ResizeEdge, ScheduleInput, WallpaperCandidate, WallpaperItem, WindowBounds,
} from '../shared/types';
import { desktopLayerError, desktopLayerSupported, sendWindowToDesktop } from './desktop-layer';
import { Logger } from './logger';
import { findDueReminders, findStartupReminder } from './scheduler';
import { Store } from './store';
import { discoverWorkshopDirectories, scanWorkshopDirectories, type ScannedWallpaper } from './wallpaper-scanner';

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
app.setName('拾时笺');
if (process.env.SHISHIJIAN_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.SHISHIJIAN_USER_DATA));
}
const MIN_NOTE_WIDTH = 320;
const MIN_NOTE_HEIGHT = 300;
const MAX_BACKUP_SIZE = 25 * 1024 * 1024;
const iconPath = () => path.join(__dirname, '../build/icon.png');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'shishi-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
]);

let store: Store;
let logger: Logger;
const noteWindows = new Map<string, BrowserWindow>();
const boundsTimers = new Map<string, NodeJS.Timeout>();
let settingsWindow: BrowserWindow | null = null;
let overviewWindow: BrowserWindow | null = null;
let reminderWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let currentReminder: ReminderPayload | null = null;
const reminderQueue: ReminderPayload[] = [];
const scannedWallpapers = new Map<string, ScannedWallpaper>();
let resizeState: { noteId: string; edge: ResizeEdge; bounds: WindowBounds; cursor: Electron.Point } | null = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

function broadcastData(): void {
  const snapshot = store.snapshot();
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('data:changed', snapshot);
  }
}

async function loadView(window: BrowserWindow, view: 'note' | 'settings' | 'overview' | 'reminder', noteId?: string): Promise<void> {
  const query = noteId ? `window=${view}&noteId=${encodeURIComponent(noteId)}` : `window=${view}`;
  if (DEV_SERVER_URL) await window.loadURL(`${DEV_SERVER_URL}/?${query}`);
  else await window.loadFile(path.join(__dirname, '../dist/index.html'), { query: noteId ? { window: view, noteId } : { window: view } });
}

function isBoundsVisible(bounds: WindowBounds): boolean {
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return bounds.x < area.x + area.width && bounds.x + bounds.width > area.x && bounds.y < area.y + area.height && bounds.y + bounds.height > area.y;
  });
}

function normalizeVisibleBounds(value: WindowBounds): WindowBounds | null {
  if (![value.x, value.y, value.width, value.height].every(Number.isFinite) || !isBoundsVisible(value)) return null;
  return {
    x: Math.round(value.x),
    y: Math.round(value.y),
    width: Math.max(MIN_NOTE_WIDTH, Math.round(value.width)),
    height: Math.max(MIN_NOTE_HEIGHT, Math.round(value.height)),
  };
}

function legacyBounds(): WindowBounds | null {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'window-state.json'), 'utf8')) as WindowBounds;
    return normalizeVisibleBounds(saved);
  } catch {
    return null;
  }
}

function noteBounds(note: NoteConfig, index: number): WindowBounds {
  if (note.bounds) {
    const saved = normalizeVisibleBounds(note.bounds);
    if (saved) return saved;
  }
  if (index === 0) {
    const legacy = legacyBounds();
    if (legacy) return legacy;
  }
  const primary = screen.getPrimaryDisplay().workArea;
  return {
    x: primary.x + primary.width - 430 - (index % 4) * 26,
    y: primary.y + 50 + (index % 6) * 26,
    width: 390,
    height: 540,
  };
}

function saveNoteBounds(noteId: string): void {
  const window = noteWindows.get(noteId);
  if (!window || window.isDestroyed()) return;
  try {
    store.updateNote(noteId, { bounds: window.getBounds() });
  } catch (error) {
    logger.error('保存便签位置失败', error);
  }
}

function queueBoundsSave(noteId: string): void {
  const existing = boundsTimers.get(noteId);
  if (existing) clearTimeout(existing);
  boundsTimers.set(noteId, setTimeout(() => {
    boundsTimers.delete(noteId);
    saveNoteBounds(noteId);
  }, 300));
}

function applyNoteLayer(window: BrowserWindow): void {
  const settings = store.snapshot().settings;
  const topmost = !settings.desktopLayer && settings.alwaysOnTop;
  window.setAlwaysOnTop(topmost, 'floating');
  if (settings.desktopLayer) {
    setTimeout(() => {
      if (!window.isDestroyed()) sendWindowToDesktop(window);
    }, 40);
  }
}

function createNoteWindow(note: NoteConfig, focus = false): BrowserWindow {
  const existing = noteWindows.get(note.id);
  if (existing && !existing.isDestroyed()) {
    if (note.visible) existing.showInactive();
    if (focus) existing.focus();
    return existing;
  }
  const settings = store.snapshot().settings;
  const bounds = noteBounds(note, store.snapshot().notes.findIndex((item) => item.id === note.id));
  const window = new BrowserWindow({
    ...bounds,
    minWidth: MIN_NOTE_WIDTH,
    minHeight: MIN_NOTE_HEIGHT,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: !settings.desktopLayer && settings.alwaysOnTop,
    show: false,
    icon: iconPath(),
    title: note.name,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  noteWindows.set(note.id, window);
  applyNoteLayer(window);
  window.once('ready-to-show', () => {
    if (!note.visible || window.isDestroyed()) return;
    if (focus) window.show();
    else window.showInactive();
    applyNoteLayer(window);
  });
  window.on('move', () => queueBoundsSave(note.id));
  window.on('resize', () => queueBoundsSave(note.id));
  window.on('blur', () => {
    if (store.snapshot().settings.desktopLayer && !window.isDestroyed()) sendWindowToDesktop(window);
  });
  window.on('show', () => applyNoteLayer(window));
  window.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      setNoteVisible(note.id, false);
    }
  });
  window.on('closed', () => noteWindows.delete(note.id));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('render-process-gone', (_event, details) => logger.error(`便签渲染进程退出：${details.reason}`));
  void loadView(window, 'note', note.id);
  return window;
}

function createOverviewWindow(): void {
  if (overviewWindow && !overviewWindow.isDestroyed()) {
    overviewWindow.show();
    overviewWindow.focus();
    return;
  }
  overviewWindow = new BrowserWindow({
    width: 1040,
    height: 780,
    minWidth: 820,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#dfe9eb',
    icon: iconPath(),
    title: '拾时笺 · 全部日程',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  overviewWindow.once('ready-to-show', () => overviewWindow?.show());
  overviewWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      overviewWindow?.hide();
    }
  });
  overviewWindow.on('closed', () => { overviewWindow = null; });
  void loadView(overviewWindow, 'overview');
}

function createSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 960,
    height: 760,
    minWidth: 760,
    minHeight: 580,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#eee8de',
    icon: iconPath(),
    title: '拾时笺 · 设置',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  settingsWindow.once('ready-to-show', () => settingsWindow?.show());
  settingsWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      settingsWindow?.hide();
    }
  });
  settingsWindow.on('closed', () => { settingsWindow = null; });
  void loadView(settingsWindow, 'settings');
}

function setNoteVisible(noteId: string, visible: boolean): void {
  try {
    const note = store.updateNote(noteId, { visible });
    if (visible && !noteWindows.has(noteId)) createNoteWindow(note);
    const window = noteWindows.get(noteId);
    if (window && !window.isDestroyed()) {
      if (visible) {
        window.showInactive();
        applyNoteLayer(window);
      } else {
        window.hide();
      }
    }
    broadcastData();
    refreshTrayMenu();
  } catch (error) {
    logger.error('切换便签显示状态失败', error);
  }
}

function setAllNotesVisible(visible: boolean): void {
  for (const note of store.snapshot().notes) {
    store.updateNote(note.id, { visible });
    if (visible) {
      const updated = store.snapshot().notes.find((item) => item.id === note.id);
      if (updated) createNoteWindow(updated);
    } else {
      noteWindows.get(note.id)?.hide();
    }
  }
  broadcastData();
  refreshTrayMenu();
}

function addNote(): NoteConfig {
  const note = store.createNote();
  store.updateNote(note.id, { bounds: noteBounds(note, store.snapshot().notes.length - 1) });
  const updated = store.snapshot().notes.find((item) => item.id === note.id) ?? note;
  createNoteWindow(updated, true);
  broadcastData();
  refreshTrayMenu();
  return updated;
}

function removeNote(noteId: string): void {
  store.deleteNote(noteId);
  const window = noteWindows.get(noteId);
  if (window) {
    noteWindows.delete(noteId);
    window.removeAllListeners('close');
    window.destroy();
  }
  broadcastData();
  refreshTrayMenu();
}

function reloadNoteWindows(): void {
  for (const [id, window] of noteWindows) {
    noteWindows.delete(id);
    window.removeAllListeners('close');
    window.destroy();
  }
  for (const note of store.snapshot().notes) {
    if (note.visible) createNoteWindow(note);
  }
}

function positionReminder(window: BrowserWindow): void {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = display.workArea;
  window.setPosition(area.x + area.width - 452, area.y + area.height - 428);
}

function createReminderWindow(): void {
  reminderWindow = new BrowserWindow({
    width: 430,
    height: 400,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  reminderWindow.setAlwaysOnTop(true, 'screen-saver');
  reminderWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      finishCurrentReminder();
    }
  });
  reminderWindow.on('closed', () => { reminderWindow = null; });
  positionReminder(reminderWindow);
  void loadView(reminderWindow, 'reminder').then(() => {
    if (currentReminder && reminderWindow && !reminderWindow.isDestroyed()) {
      reminderWindow.webContents.send('reminder:changed', currentReminder);
      positionReminder(reminderWindow);
      reminderWindow.show();
      reminderWindow.focus();
    }
  });
}

function presentNextReminder(): void {
  if (currentReminder || reminderQueue.length === 0) return;
  currentReminder = reminderQueue.shift() ?? null;
  if (!currentReminder) return;
  if (!reminderWindow || reminderWindow.isDestroyed()) {
    createReminderWindow();
    return;
  }
  reminderWindow.webContents.send('reminder:changed', currentReminder);
  positionReminder(reminderWindow);
  reminderWindow.show();
  reminderWindow.focus();
}

function enqueueReminder(payload: ReminderPayload): void {
  if (currentReminder?.key === payload.key || reminderQueue.some((item) => item.key === payload.key)) return;
  reminderQueue.push(payload);
  presentNextReminder();
}

function finishCurrentReminder(): void {
  currentReminder = null;
  if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.hide();
  presentNextReminder();
}

function scanStartupReminder(): void {
  try {
    const data = store.snapshot();
    if (!data.settings.startupReminder) return;
    const payload = findStartupReminder(data.schedules, new Date(), data.reminderLog);
    if (!payload) return;
    store.markReminderTriggered(payload.key);
    logger.info(`开机提醒：${payload.schedule.title} ${payload.schedule.startTime}`);
    enqueueReminder(payload);
  } catch (error) {
    logger.error('检查开机提醒失败', error);
  }
}

function scanReminders(): void {
  try {
    const data = store.snapshot();
    const due = findDueReminders(data.schedules, new Date(), data.reminderLog, data.snoozes);
    for (const payload of due) {
      store.markReminderTriggered(payload.key);
      enqueueReminder(payload);
    }
  } catch (error) {
    logger.error('检查日程提醒失败', error);
  }
}

function buildTrayMenu(): Menu {
  const notes = store.snapshot().notes;
  return Menu.buildFromTemplate([
    { label: '新建便签', click: () => { addNote(); } },
    {
      label: '便签',
      submenu: notes.map((note) => ({
        label: note.name,
        type: 'checkbox',
        checked: note.visible,
        click: () => setNoteVisible(note.id, !note.visible),
      })),
    },
    { label: '显示全部便签', click: () => setAllNotesVisible(true) },
    { label: '隐藏全部便签', click: () => setAllNotesVisible(false) },
    { type: 'separator' },
    { label: '全部日程', click: createOverviewWindow },
    { label: '打开设置', click: createSettingsWindow },
    { type: 'separator' },
    { label: '退出拾时笺', click: () => { isQuitting = true; app.quit(); } },
  ]);
}

function refreshTrayMenu(): void {
  tray?.setContextMenu(buildTrayMenu());
  const notes = store.snapshot().notes;
  tray?.setToolTip(`拾时笺 · ${notes.length} 个便签 · ${formatLocalDate(new Date())}`);
}

function createTray(): void {
  let icon = nativeImage.createFromPath(iconPath());
  if (!icon.isEmpty()) icon = icon.resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  refreshTrayMenu();
  tray.on('double-click', () => {
    const visible = store.snapshot().notes.some((note) => note.visible);
    setAllNotesVisible(!visible);
  });
}

function applyAutoLaunch(enabled: boolean): void {
  if (process.platform !== 'win32') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: app.isPackaged ? [] : [app.getAppPath()],
    });
  } catch (error) {
    logger.error('设置开机自启动失败', error);
  }
}

function fileFromMediaUrl(requestUrl: string): string | null {
  try {
    const url = new URL(requestUrl);
    if (url.host === 'backgrounds') {
      const filename = path.basename(decodeURIComponent(url.pathname));
      return path.join(app.getPath('userData'), 'backgrounds', filename);
    }
    if (url.host === 'wallpaper-cache') {
      const filename = path.basename(decodeURIComponent(url.pathname));
      return path.join(app.getPath('userData'), 'wallpaper-cache', filename);
    }
    if (url.host === 'wallpapers') {
      const parts = url.pathname.split('/').filter(Boolean).map((part) => path.basename(decodeURIComponent(part)));
      if (parts.length < 2) return null;
      return path.join(app.getPath('userData'), 'wallpapers', parts[0], parts[1]);
    }
    return null;
  } catch {
    return null;
  }
}

function wallpaperFileFromItem(item: WallpaperItem): string | null {
  return fileFromMediaUrl(item.value);
}

async function createWallpaper(source: string, sourceKind: WallpaperItem['source'], name?: string, previewSource?: string, workshopId?: string): Promise<WallpaperItem> {
  const extension = path.extname(source).toLowerCase();
  const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm']);
  if (!allowed.has(extension)) throw new Error('仅支持 PNG、JPG、WebP、GIF、MP4 和 WebM 壁纸');
  const stat = fs.statSync(source);
  if (!stat.isFile()) throw new Error('所选路径不是文件');
  if (stat.size > 4 * 1024 * 1024 * 1024) throw new Error('单个壁纸不能超过 4 GB');
  const id = randomUUID();
  const directory = path.join(app.getPath('userData'), 'wallpapers', id);
  fs.mkdirSync(directory, { recursive: true });
  const filename = `wallpaper${extension === '.jpeg' ? '.jpg' : extension}`;
  await fs.promises.copyFile(source, path.join(directory, filename));
  let thumbnail: string | undefined;
  if (previewSource && fs.existsSync(previewSource)) {
    const previewExtension = path.extname(previewSource).toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(previewExtension) && fs.statSync(previewSource).size <= 20 * 1024 * 1024) {
      const previewFilename = `preview${previewExtension === '.jpeg' ? '.jpg' : previewExtension}`;
      await fs.promises.copyFile(previewSource, path.join(directory, previewFilename));
      thumbnail = `shishi-media://wallpapers/${id}/${encodeURIComponent(previewFilename)}`;
    }
  }
  const item: WallpaperItem = {
    id,
    name: (name?.trim() || path.basename(source, extension)).slice(0, 100),
    kind: extension === '.mp4' || extension === '.webm' ? 'video' : 'image',
    value: `shishi-media://wallpapers/${id}/${encodeURIComponent(filename)}`,
    thumbnail,
    source: sourceKind,
    workshopId,
    fileSize: stat.size,
    createdAt: new Date().toISOString(),
  };
  store.addWallpaper(item);
  logger.info(`已导入壁纸：${item.name} (${item.kind})`);
  return item;
}

async function importWallpapers(): Promise<number> {
  const owner = settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : undefined;
  const options: Electron.OpenDialogOptions = {
    title: '导入壁纸到拾时笺',
    buttonLabel: '导入壁纸',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '图片与视频壁纸', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm'] },
      { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] },
      { name: '视频', extensions: ['mp4', 'webm'] },
    ],
  };
  const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
  if (result.canceled) return 0;
  let imported = 0;
  for (const file of result.filePaths.slice(0, 20)) {
    try {
      await createWallpaper(file, 'local');
      imported += 1;
    } catch (error) {
      logger.error(`导入壁纸失败：${file}`, error);
    }
  }
  broadcastData();
  return imported;
}

async function scanWallpaperSources(folder?: string): Promise<WallpaperCandidate[]> {
  const directories = folder ? [folder] : discoverWorkshopDirectories();
  scannedWallpapers.clear();
  const cacheDir = path.join(app.getPath('userData'), 'wallpaper-cache');
  const found = scanWorkshopDirectories(directories, cacheDir);
  for (const item of found) scannedWallpapers.set(item.candidate.key, item);
  logger.info(`扫描 Wallpaper Engine：${directories.length} 个目录，${found.length} 个壁纸项目`);
  return found.map((item) => item.candidate);
}

async function chooseWorkshopFolder(): Promise<WallpaperCandidate[] | null> {
  const owner = settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : undefined;
  const options: Electron.OpenDialogOptions = {
    title: '选择 Wallpaper Engine 工坊目录',
    buttonLabel: '扫描此目录',
    properties: ['openDirectory'],
  };
  const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
  if (result.canceled || !result.filePaths[0]) return null;
  let folder = result.filePaths[0];
  const nestedWorkshop = path.join(folder, 'steamapps', 'workshop', 'content', '431960');
  const contentFolder = path.join(folder, '431960');
  if (fs.existsSync(nestedWorkshop)) folder = nestedWorkshop;
  else if (fs.existsSync(contentFolder)) folder = contentFolder;
  return scanWallpaperSources(folder);
}

async function importWorkshopWallpaper(key: string): Promise<WallpaperItem> {
  const scanned = scannedWallpapers.get(key);
  if (!scanned || !scanned.candidate.supported || !scanned.sourcePath) throw new Error('该工坊项目不可直接导入');
  const item = await createWallpaper(
    scanned.sourcePath,
    'wallpaper-engine',
    scanned.candidate.name,
    scanned.previewSource,
    scanned.candidate.workshopId,
  );
  broadcastData();
  return item;
}

async function applyWallpaper(id: string, target: BackgroundTarget): Promise<AppSettings> {
  const wallpaper = store.snapshot().wallpapers.find((item) => item.id === id);
  if (!wallpaper) throw new Error('壁纸不存在');
  const current = store.snapshot().settings;
  const background = target === 'note' ? current.noteBackground : current.appBackground;
  const next = { ...background, type: wallpaper.kind, value: wallpaper.value };
  const settings = store.saveSettings(target === 'note' ? { noteBackground: next } : { appBackground: next });
  broadcastData();
  return settings;
}

async function removeWallpaper(id: string): Promise<void> {
  const data = store.snapshot();
  const item = data.wallpapers.find((wallpaper) => wallpaper.id === id);
  if (!item) return;
  const backgrounds: Partial<AppSettings> = {};
  if (data.settings.noteBackground.value === item.value) backgrounds.noteBackground = { ...defaultNoteBackground, opacity: data.settings.noteBackground.opacity };
  if (data.settings.appBackground.value === item.value) backgrounds.appBackground = { ...defaultAppBackground, opacity: data.settings.appBackground.opacity };
  store.deleteWallpaper(id);
  if (Object.keys(backgrounds).length > 0) store.saveSettings(backgrounds);
  broadcastData();
  const file = wallpaperFileFromItem(item);
  if (file) {
    const directory = path.dirname(file);
    if (directory.startsWith(path.join(app.getPath('userData'), 'wallpapers'))) {
      try {
        fs.rmSync(directory, { recursive: true, force: true });
      } catch (error) {
        logger.error(`删除壁纸文件失败：${directory}`, error);
      }
    }
  }
}

async function importBackground(target: BackgroundTarget): Promise<void> {
  const visibleNote = store.snapshot().notes.find((note) => note.visible);
  const noteWindow = visibleNote ? noteWindows.get(visibleNote.id) : undefined;
  const owner = target === 'app' && settingsWindow ? settingsWindow : noteWindow ?? undefined;
  const options: Electron.OpenDialogOptions = {
    title: '选择背景图片或视频',
    buttonLabel: '导入',
    properties: ['openFile'],
    filters: [
      { name: '图片与视频', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm'] },
      { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] },
      { name: '视频', extensions: ['mp4', 'webm'] },
    ],
  };
  const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
  if (result.canceled || !result.filePaths[0]) return;
  const source = result.filePaths[0];
  const extension = path.extname(source).toLowerCase();
  const directory = path.join(app.getPath('userData'), 'backgrounds');
  fs.mkdirSync(directory, { recursive: true });
  const filename = `${Date.now()}-${randomUUID()}${extension}`;
  fs.copyFileSync(source, path.join(directory, filename));
  const type = extension === '.mp4' || extension === '.webm' ? 'video' : 'image';
  const settings = store.snapshot().settings;
  const previous = target === 'note' ? settings.noteBackground : settings.appBackground;
  const background = {
    ...previous,
    type,
    value: `shishi-media://backgrounds/${encodeURIComponent(filename)}`,
  } as const;
  store.saveSettings(target === 'note' ? { noteBackground: background } : { appBackground: background });
  broadcastData();
  logger.info(`已导入${target === 'note' ? '便签' : '软件'}背景：${type}`);
}

async function exportBackup(): Promise<string | null> {
  const owner = settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : undefined;
  const options: Electron.SaveDialogOptions = {
    title: '导出拾时笺备份',
    defaultPath: path.join(app.getPath('documents'), `拾时笺备份-${formatLocalDate(new Date())}.json`),
    buttonLabel: '导出备份',
    filters: [{ name: '拾时笺备份', extensions: ['json'] }],
  };
  const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return null;
  fs.writeFileSync(result.filePath, JSON.stringify(store.exportBackup(), null, 2), 'utf8');
  logger.info(`已导出备份：${result.filePath}`);
  return result.filePath;
}

async function importBackup(): Promise<ImportResult> {
  const owner = settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : undefined;
  const openOptions: Electron.OpenDialogOptions = {
    title: '导入拾时笺备份',
    buttonLabel: '选择备份',
    properties: ['openFile'],
    filters: [{ name: '拾时笺备份', extensions: ['json'] }],
  };
  const result = owner ? await dialog.showOpenDialog(owner, openOptions) : await dialog.showOpenDialog(openOptions);
  if (result.canceled || !result.filePaths[0]) return { imported: false };
  const filePath = result.filePaths[0];
  const stat = fs.statSync(filePath);
  if (stat.size > MAX_BACKUP_SIZE) throw new Error('备份文件超过 25 MB，无法导入');
  const payload = JSON.parse(fs.readFileSync(filePath, 'utf8')) as BackupPayload;
  if (payload.format !== 'shishijian-backup' || !Array.isArray(payload.schedules) || !Array.isArray(payload.notes)) {
    throw new Error('这不是有效的拾时笺备份文件');
  }
  const messageOptions: Electron.MessageBoxOptions = {
    type: 'question',
    title: '选择导入方式',
    message: `备份包含 ${payload.schedules.length} 条日程、${payload.notes.length} 个便签`,
    detail: '合并导入：保留当前设置，同 ID 数据以备份为准。\n覆盖导入：用备份替换当前日程、便签和常规设置；本地背景图片保持不变。',
    buttons: ['合并导入', '覆盖导入', '取消'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  };
  const choice = owner ? await dialog.showMessageBox(owner, messageOptions) : await dialog.showMessageBox(messageOptions);
  if (choice.response > 1) return { imported: false };
  const mode = choice.response === 0 ? 'merge' : 'replace';
  const counts = store.importBackup(payload, mode);
  reloadNoteWindows();
  broadcastData();
  refreshTrayMenu();
  logger.info(`已${mode === 'merge' ? '合并' : '覆盖'}导入备份：${counts.scheduleCount} 条日程`);
  return { imported: true, mode, scheduleCount: counts.scheduleCount, noteCount: counts.noteCount };
}

function registerIpc(): void {
  ipcMain.handle('data:get', () => store.snapshot());
  ipcMain.handle('schedule:save', (_event, input: ScheduleInput) => {
    const saved = store.saveSchedule(input);
    broadcastData();
    return saved;
  });
  ipcMain.handle('schedule:delete', (_event, id: string) => {
    store.deleteSchedule(id);
    broadcastData();
  });
  ipcMain.handle('settings:save', (_event, patch: Partial<AppSettings>) => {
    const settings = store.saveSettings(patch);
    for (const window of noteWindows.values()) {
      if (!window.isDestroyed()) applyNoteLayer(window);
    }
    if (patch.autoLaunch !== undefined) applyAutoLaunch(settings.autoLaunch);
    broadcastData();
    return settings;
  });
  ipcMain.handle('note:create', () => addNote());
  ipcMain.handle('note:update', (_event, id: string, patch: Partial<NoteConfig>) => {
    const note = store.updateNote(id, patch);
    if (patch.visible !== undefined) {
      const window = noteWindows.get(id);
      if (patch.visible) {
        if (!window) createNoteWindow(note);
        else window.showInactive();
      } else {
        window?.hide();
      }
    }
    broadcastData();
    refreshTrayMenu();
    return note;
  });
  ipcMain.handle('note:delete', (_event, id: string) => removeNote(id));
  ipcMain.handle('note:show', (_event, id: string, visible: boolean) => setNoteVisible(id, visible));
  ipcMain.handle('wallpaper:import-files', () => importWallpapers());
  ipcMain.handle('wallpaper:scan-workshop', (_event, folder?: string) => scanWallpaperSources(typeof folder === 'string' ? folder : undefined));
  ipcMain.handle('wallpaper:choose-folder', chooseWorkshopFolder);
  ipcMain.handle('wallpaper:import-workshop', (_event, key: string) => importWorkshopWallpaper(key));
  ipcMain.handle('wallpaper:apply', (_event, id: string, target: BackgroundTarget) => applyWallpaper(id, target));
  ipcMain.handle('wallpaper:delete', (_event, id: string) => removeWallpaper(id));
  ipcMain.handle('background:import', (_event, target: BackgroundTarget) => importBackground(target));
  ipcMain.handle('background:clear', (_event, target: BackgroundTarget) => {
    const settings = store.snapshot().settings;
    const current = target === 'note' ? settings.noteBackground : settings.appBackground;
    const fallback = target === 'note' ? defaultNoteBackground : defaultAppBackground;
    const background = { ...current, type: fallback.type, value: fallback.value, blur: 0 };
    const saved = store.saveSettings(target === 'note' ? { noteBackground: background } : { appBackground: background });
    broadcastData();
    return saved;
  });
  ipcMain.handle('data:export', exportBackup);
  ipcMain.handle('data:import', importBackup);
  ipcMain.handle('app:open-settings', createSettingsWindow);
  ipcMain.handle('app:open-overview', createOverviewWindow);
  ipcMain.handle('note:hide', (_event, noteId: string) => setNoteVisible(noteId, false));
  ipcMain.handle('app:open-data-folder', () => { void shell.openPath(app.getPath('userData')); });
  ipcMain.handle('app:get-data-path', () => path.join(app.getPath('userData'), 'data.json'));
  ipcMain.handle('reminder:get-current', () => currentReminder);
  ipcMain.handle('reminder:dismiss', (_event, key: string) => {
    if (currentReminder?.key === key) finishCurrentReminder();
  });
  ipcMain.handle('reminder:snooze', (_event, key: string, minutes: number) => {
    if (currentReminder?.key !== key) return;
    const payload = currentReminder;
    const delay = Math.min(1440, Math.max(1, Math.round(minutes)));
    if (payload.isTest) setTimeout(() => enqueueReminder({ ...payload, key: `${payload.key}-again-${Date.now()}` }), delay * 60_000);
    else if (payload.isStartup) store.snooze(key.replace(/^startup:/, ''), new Date(Date.now() + delay * 60_000));
    else store.snooze(key, new Date(Date.now() + delay * 60_000));
    finishCurrentReminder();
  });
  ipcMain.handle('reminder:test', () => {
    const now = new Date();
    const timestamp = now.toISOString();
    enqueueReminder({
      key: `test-${randomUUID()}`,
      occurrenceDate: formatLocalDate(now),
      isTest: true,
      schedule: {
        id: 'test', date: formatLocalDate(now), startTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        title: '拾时笺提醒测试', note: '提醒弹窗已正常工作。你可以稍后创建一条真实日程。', reminderMinutes: 0,
        repeat: 'none', repeatDays: [], repeatUntil: '', completed: false, createdAt: timestamp, updatedAt: timestamp,
      },
    });
  });
  ipcMain.handle('note:resize-start', (event, noteId: string, edge: ResizeEdge) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window || noteWindows.get(noteId) !== window) return;
    resizeState = { noteId, edge, bounds: window.getBounds(), cursor: screen.getCursorScreenPoint() };
  });
  ipcMain.handle('note:resize-move', (_event, noteId: string) => {
    const window = noteWindows.get(noteId);
    if (!window || !resizeState || resizeState.noteId !== noteId) return;
    const cursor = screen.getCursorScreenPoint();
    const dx = cursor.x - resizeState.cursor.x;
    const dy = cursor.y - resizeState.cursor.y;
    const start = resizeState.bounds;
    const next = { ...start };
    if (resizeState.edge.includes('e')) next.width = Math.max(MIN_NOTE_WIDTH, start.width + dx);
    if (resizeState.edge.includes('s')) next.height = Math.max(MIN_NOTE_HEIGHT, start.height + dy);
    if (resizeState.edge.includes('w')) {
      next.width = Math.max(MIN_NOTE_WIDTH, start.width - dx);
      next.x = start.x + start.width - next.width;
    }
    if (resizeState.edge.includes('n')) {
      next.height = Math.max(MIN_NOTE_HEIGHT, start.height - dy);
      next.y = start.y + start.height - next.height;
    }
    window.setBounds(next, false);
  });
  ipcMain.handle('note:resize-end', (_event, noteId: string) => {
    resizeState = null;
    saveNoteBounds(noteId);
  });
  ipcMain.handle('log:error', (_event, message: string) => logger.error(`渲染进程：${message}`));
}

app.whenReady().then(() => {
  logger = new Logger(path.join(app.getPath('userData'), 'logs'));
  store = new Store(path.join(app.getPath('userData'), 'data.json'));
  logger.info('拾时笺启动');
  if (!desktopLayerSupported()) logger.error('桌面层原生调用不可用，将使用普通非置顶窗口降级模式', desktopLayerError());

  protocol.handle('shishi-media', async (request) => {
    try {
      const filePath = fileFromMediaUrl(request.url);
      if (!filePath || !fs.existsSync(filePath)) return new Response('Not found', { status: 404 });
      return await net.fetch(pathToFileURL(filePath).toString());
    } catch (error) {
      logger.error('读取壁纸资源失败', error);
      return new Response('Not found', { status: 404 });
    }
  });

  registerIpc();
  applyAutoLaunch(store.snapshot().settings.autoLaunch);
  for (const note of store.snapshot().notes) {
    if (note.visible) createNoteWindow(note);
  }
  createTray();
  setTimeout(scanStartupReminder, 1600);
  setTimeout(scanReminders, 2500);
  setInterval(scanReminders, 15_000);

  app.on('activate', () => setAllNotesVisible(true));
  app.on('second-instance', () => setAllNotesVisible(true));
}).catch((error) => console.error('应用启动失败', error));

app.on('before-quit', () => {
  isQuitting = true;
  for (const note of store.snapshot().notes) saveNoteBounds(note.id);
});

app.on('window-all-closed', () => {
  // Keep the application available from the system tray.
});
