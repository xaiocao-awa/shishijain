import type { BrowserWindow } from 'electron';

type SetWindowPosFn = (hwnd: bigint, insertAfter: number, x: number, y: number, cx: number, cy: number, flags: number) => boolean;

let setWindowPos: SetWindowPosFn | null = null;
let loadError: unknown = null;

if (process.platform === 'win32') {
  try {
    const koffi = require('koffi') as typeof import('koffi');
    const user32 = koffi.load('user32.dll');
    setWindowPos = user32.func(
      'bool __stdcall SetWindowPos(uintptr_t hWnd, intptr_t hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)',
    ) as SetWindowPosFn;
  } catch (error) {
    loadError = error;
  }
}

/** Places a top-level window at the bottom of the normal z-order without moving or resizing it. */
export function sendWindowToDesktop(window: BrowserWindow): boolean {
  if (!setWindowPos || window.isDestroyed() || process.platform !== 'win32') return false;
  try {
    const handle = window.getNativeWindowHandle();
    if (handle.length < 8) return false;
    const hwnd = handle.readBigUInt64LE(0);
    const HWND_BOTTOM = 1;
    const SWP_NOSIZE = 0x0001;
    const SWP_NOMOVE = 0x0002;
    const SWP_NOACTIVATE = 0x0010;
    return setWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
  } catch {
    return false;
  }
}

export const desktopLayerSupported = (): boolean => Boolean(setWindowPos);
export const desktopLayerError = (): unknown => loadError;
