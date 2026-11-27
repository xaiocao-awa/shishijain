import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanWallpaperProject, scanWorkshopDirectories } from '../electron/wallpaper-scanner';

describe('Wallpaper Engine 工坊扫描', () => {
  let root: string;
  let cache: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'shishijian-wallpaper-'));
    cache = path.join(root, 'cache');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const createProject = (id: string, project: Record<string, unknown>, files: Record<string, string | Buffer>) => {
    const directory = path.join(root, 'workshop', id);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'project.json'), JSON.stringify(project));
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(directory, name), content);
    return directory;
  };

  it('识别普通视频工坊项目并缓存预览', () => {
    const directory = createProject('123456', {
      title: '测试视频壁纸', type: 'video', file: 'video.mp4', preview: 'preview.jpg',
    }, {
      'video.mp4': Buffer.from('fake video'), 'preview.jpg': Buffer.from('fake image'),
    });
    const scanned = scanWallpaperProject(directory, cache);
    expect(scanned?.candidate).toMatchObject({
      workshopId: '123456', name: '测试视频壁纸', supported: true,
    });
    expect(scanned?.candidate.previewUrl).toContain('shishi-media://wallpaper-cache/');
    expect(scanned?.sourcePath).toContain('video.mp4');
  });

  it('场景壁纸保留预览但标记为不可直接导入', () => {
    const directory = createProject('654321', {
      title: '场景壁纸', type: 'scene', file: 'scene.json', preview: 'preview.gif',
    }, {
      'scene.json': '{}', 'scene.pkg': Buffer.from('proprietary'), 'preview.gif': Buffer.from('gif'),
    });
    const scanned = scanWallpaperProject(directory, cache);
    expect(scanned?.candidate.supported).toBe(false);
    expect(scanned?.candidate.detail).toContain('scene.pkg');
    expect(scanned?.sourcePath).toBeUndefined();
  });

  it('拒绝越过项目目录的视频路径', () => {
    const directory = createProject('999', {
      title: '路径异常', type: 'video', file: '../outside.mp4',
    }, {});
    fs.writeFileSync(path.join(root, 'workshop', 'outside.mp4'), 'fake');
    expect(scanWallpaperProject(directory, cache)?.candidate.supported).toBe(false);
  });

  it('扫描工坊根目录并按可导入优先排序', () => {
    createProject('111', { title: '视频', type: 'video', file: 'v.mp4' }, { 'v.mp4': 'video' });
    createProject('222', { title: '场景', type: 'scene', file: 'scene.pkg' }, { 'scene.pkg': 'pkg' });
    const result = scanWorkshopDirectories([path.join(root, 'workshop')], cache);
    expect(result).toHaveLength(2);
    expect(result[0].candidate.supported).toBe(true);
    expect(result[0].candidate.name).toBe('视频');
  });
});
