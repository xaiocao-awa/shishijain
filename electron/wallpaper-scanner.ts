import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { WallpaperCandidate } from '../shared/types';

export interface ScannedWallpaper {
  candidate: WallpaperCandidate;
  projectDir: string;
  sourcePath?: string;
  previewSource?: string;
}

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm']);
const WORKSHOP_APP_ID = '431960';

function registrySteamPath(): string | null {
  const queries: Array<[string, string]> = [
    ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'],
    ['HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath'],
  ];
  for (const [key, value] of queries) {
    try {
      const output = execFileSync('reg', ['query', key, '/v', value], { encoding: 'utf8', windowsHide: true });
      const match = output.match(new RegExp(`${value}\\s+REG_SZ\\s+(.+)`, 'i'));
      const found = match?.[1]?.trim();
      if (found) return path.normalize(found);
    } catch {
      // Registry keys vary by Steam installation.
    }
  }
  return null;
}

function vdfLibraryPaths(steamRoot: string): string[] {
  const file = path.join(steamRoot, 'steamapps', 'libraryfolders.vdf');
  try {
    const content = fs.readFileSync(file, 'utf8');
    const paths: string[] = [];
    for (const match of content.matchAll(/"path"\s+"([^"]+)"/gi)) {
      paths.push(path.normalize(match[1].replace(/\\\\/g, '\\')));
    }
    return paths;
  } catch {
    return [];
  }
}

export function discoverWorkshopDirectories(): string[] {
  const roots = new Set<string>();
  const detectedSteam = registrySteamPath();
  const candidates = [
    detectedSteam,
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    'D:\\Steam',
    'D:\\steam',
    'E:\\Steam',
    'E:\\steam',
  ].filter((item): item is string => Boolean(item));

  for (const root of candidates) {
    if (!fs.existsSync(root)) continue;
    roots.add(root);
    for (const library of vdfLibraryPaths(root)) roots.add(library);
  }

  const workshopDirectories = new Map<string, string>();
  for (const root of roots) {
    const workshop = path.join(root, 'steamapps', 'workshop', 'content', WORKSHOP_APP_ID);
    if (!fs.existsSync(workshop) || !fs.statSync(workshop).isDirectory()) continue;
    try {
      const canonical = fs.realpathSync.native(workshop);
      workshopDirectories.set(canonical.toLowerCase(), canonical);
    } catch {
      workshopDirectories.set(workshop.toLowerCase(), workshop);
    }
  }
  return [...workshopDirectories.values()];
}

function safePreviewName(workshopId: string, extension: string): string {
  return `we-${workshopId.replace(/[^a-zA-Z0-9_-]/g, '_')}${extension.toLowerCase()}`;
}

function cachePreview(projectDir: string, previewValue: unknown, workshopId: string, cacheDir: string): { url?: string; source?: string } {
  let previewPath: string | null = null;
  if (typeof previewValue === 'string' && previewValue) {
    const candidate = path.resolve(projectDir, previewValue);
    const relative = path.relative(projectDir, candidate);
    if (!relative.startsWith('..') && !path.isAbsolute(relative) && fs.existsSync(candidate)) previewPath = candidate;
  }
  if (!previewPath) {
    try {
      const file = fs.readdirSync(projectDir).find((name) => /^preview\.(png|jpe?g|webp|gif)$/i.test(name));
      if (file) previewPath = path.join(projectDir, file);
    } catch {
      // A missing preview does not prevent importing a plain video.
    }
  }
  if (!previewPath) return {};
  const extension = path.extname(previewPath);
  if (!IMAGE_EXTENSIONS.has(extension.toLowerCase())) return {};
  try {
    const stat = fs.statSync(previewPath);
    if (stat.size > 20 * 1024 * 1024) return { source: previewPath };
    fs.mkdirSync(cacheDir, { recursive: true });
    const cacheName = safePreviewName(workshopId, extension);
    const destination = path.join(cacheDir, cacheName);
    if (!fs.existsSync(destination)) fs.copyFileSync(previewPath, destination);
    return {
      source: previewPath,
      url: `shishi-media://wallpaper-cache/${encodeURIComponent(cacheName)}`,
    };
  } catch {
    return { source: previewPath };
  }
}

export function scanWallpaperProject(projectDir: string, cacheDir: string): ScannedWallpaper | null {
  const projectFile = path.join(projectDir, 'project.json');
  let project: Record<string, unknown>;
  try {
    project = JSON.parse(fs.readFileSync(projectFile, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }

  const workshopId = path.basename(projectDir);
  const title = typeof project.title === 'string' && project.title.trim() ? project.title.trim() : `工坊壁纸 ${workshopId}`;
  const projectType = typeof project.type === 'string' ? project.type.toLowerCase() : 'unknown';
  const preview = cachePreview(projectDir, project.preview, workshopId, cacheDir);

  if (projectType === 'video') {
    const rawFile = typeof project.file === 'string' ? project.file : '';
    const sourcePath = rawFile ? path.resolve(projectDir, rawFile) : '';
    const relative = sourcePath ? path.relative(projectDir, sourcePath) : '';
    const validPath = Boolean(sourcePath && !relative.startsWith('..') && !path.isAbsolute(relative));
    const extension = sourcePath ? path.extname(sourcePath).toLowerCase() : '';
    if (validPath && VIDEO_EXTENSIONS.has(extension) && fs.existsSync(sourcePath)) {
      const size = fs.statSync(sourcePath).size;
      return {
        projectDir,
        sourcePath,
        previewSource: preview.source,
        candidate: {
          key: workshopId,
          name: title,
          previewUrl: preview.url,
          supported: true,
          detail: `视频壁纸 · ${(size / 1024 / 1024).toFixed(0)} MB`,
          workshopId,
        },
      };
    }
    return {
      projectDir,
      previewSource: preview.source,
      candidate: {
        key: workshopId,
        name: title,
        previewUrl: preview.url,
        supported: false,
        detail: '视频文件不是可直接读取的 MP4/WebM，或文件尚未下载完成',
        workshopId,
      },
    };
  }

  if (projectType === 'scene') {
    return {
      projectDir,
      previewSource: preview.source,
      candidate: {
        key: workshopId,
        name: title,
        previewUrl: preview.url,
        supported: false,
        detail: '场景壁纸包含专有 scene.pkg，拾时笺不解析该格式；可在 Wallpaper Engine 中导出视频/截图后导入',
        workshopId,
      },
    };
  }

  return {
    projectDir,
    previewSource: preview.source,
    candidate: {
      key: workshopId,
      name: title,
      previewUrl: preview.url,
      supported: false,
      detail: `暂不支持 ${projectType || '未知'} 类型壁纸，仅支持本地普通视频项目`,
      workshopId,
    },
  };
}

export function scanWorkshopDirectories(directories: string[], cacheDir: string): ScannedWallpaper[] {
  const projectDirectories: string[] = [];
  for (const directory of directories) {
    if (!fs.existsSync(directory)) continue;
    if (fs.existsSync(path.join(directory, 'project.json'))) {
      projectDirectories.push(directory);
      continue;
    }
    try {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.isDirectory() && fs.existsSync(path.join(directory, entry.name, 'project.json'))) {
          projectDirectories.push(path.join(directory, entry.name));
        }
      }
    } catch {
      // Ignore unreadable workshop roots and continue with the next Steam library.
    }
  }

  const seen = new Set<string>();
  const result: ScannedWallpaper[] = [];
  for (const projectDir of projectDirectories.slice(0, 500)) {
    const scanned = scanWallpaperProject(projectDir, cacheDir);
    if (!scanned || seen.has(scanned.candidate.key)) continue;
    seen.add(scanned.candidate.key);
    result.push(scanned);
  }
  return result.sort((a, b) => Number(b.candidate.supported) - Number(a.candidate.supported) || a.candidate.name.localeCompare(b.candidate.name, 'zh-CN'));
}
