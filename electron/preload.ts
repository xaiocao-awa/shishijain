import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppData, AppSettings, BackgroundTarget, NoteConfig, ReminderPayload,
  ResizeEdge, ScheduleInput, ShishiApi,
} from '../shared/types';

const api: ShishiApi = {
  getData: () => ipcRenderer.invoke('data:get'),
  saveSchedule: (input: ScheduleInput) => ipcRenderer.invoke('schedule:save', input),
  deleteSchedule: (id: string) => ipcRenderer.invoke('schedule:delete', id),
  saveSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:save', settings),
  createNote: () => ipcRenderer.invoke('note:create'),
  updateNote: (id: string, patch: Partial<NoteConfig>) => ipcRenderer.invoke('note:update', id, patch),
  deleteNote: (id: string) => ipcRenderer.invoke('note:delete', id),
  showNote: (id: string, visible: boolean) => ipcRenderer.invoke('note:show', id, visible),
  importWallpapers: () => ipcRenderer.invoke('wallpaper:import-files'),
  applyWallpaper: (id: string, target: BackgroundTarget) => ipcRenderer.invoke('wallpaper:apply', id, target),
  deleteWallpaper: (id: string) => ipcRenderer.invoke('wallpaper:delete', id),
  scanWorkshop: (folder?: string) => ipcRenderer.invoke('wallpaper:scan-workshop', folder),
  chooseWorkshopFolder: () => ipcRenderer.invoke('wallpaper:choose-folder'),
  importWorkshopWallpaper: (key: string) => ipcRenderer.invoke('wallpaper:import-workshop', key),
  importBackground: (target: BackgroundTarget) => ipcRenderer.invoke('background:import', target),
  clearBackground: (target: BackgroundTarget) => ipcRenderer.invoke('background:clear', target),
  exportBackup: () => ipcRenderer.invoke('data:export'),
  importBackup: () => ipcRenderer.invoke('data:import'),
  openSettings: () => ipcRenderer.invoke('app:open-settings'),
  openOverview: () => ipcRenderer.invoke('app:open-overview'),
  hideNote: (noteId: string) => ipcRenderer.invoke('note:hide', noteId),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  getDataPath: () => ipcRenderer.invoke('app:get-data-path'),
  dismissReminder: (key: string) => ipcRenderer.invoke('reminder:dismiss', key),
  snoozeReminder: (key: string, minutes: number) => ipcRenderer.invoke('reminder:snooze', key, minutes),
  getCurrentReminder: () => ipcRenderer.invoke('reminder:get-current'),
  testReminder: () => ipcRenderer.invoke('reminder:test'),
  resizeStart: (noteId: string, edge: ResizeEdge) => ipcRenderer.invoke('note:resize-start', noteId, edge),
  resizeMove: (noteId: string) => ipcRenderer.invoke('note:resize-move', noteId),
  resizeEnd: (noteId: string) => ipcRenderer.invoke('note:resize-end', noteId),
  logError: (message: string) => ipcRenderer.invoke('log:error', message),
  onDataChanged: (callback: (data: AppData) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: AppData) => callback(data);
    ipcRenderer.on('data:changed', listener);
    return () => ipcRenderer.removeListener('data:changed', listener);
  },
  onReminderChanged: (callback: (payload: ReminderPayload | null) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: ReminderPayload | null) => callback(payload);
    ipcRenderer.on('reminder:changed', listener);
    return () => ipcRenderer.removeListener('reminder:changed', listener);
  },
};

contextBridge.exposeInMainWorld('shishi', api);
