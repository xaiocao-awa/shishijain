import { useMemo, useState } from 'react';
import { Check, Film, FolderOpen, Image as ImageIcon, ImagePlus, LoaderCircle, Monitor, RefreshCw, StickyNote, Trash2 } from 'lucide-react';
import type { AppData, BackgroundTarget, WallpaperCandidate, WallpaperItem } from '../../shared/types';

function VideoPreview({ src }: { src: string }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div className="video-hover-preview" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      {hovered ? <video src={src} muted loop autoPlay playsInline preload="metadata" /> : <><Film size={20} /><span>悬停预览</span></>}
    </div>
  );
}

function WallpaperMedia({ item }: { item: WallpaperItem }) {
  if (item.thumbnail) return <img src={item.thumbnail} alt="" loading="lazy" />;
  if (item.kind === 'image') return <img src={item.value} alt="" loading="lazy" />;
  return <VideoPreview src={item.value} />;
}

function CandidatePreview({ candidate }: { candidate: WallpaperCandidate }) {
  if (candidate.previewUrl) return <img src={candidate.previewUrl} alt="" loading="lazy" />;
  return <div className="wallpaper-placeholder">{candidate.supported ? <Film size={24} /> : <ImageIcon size={24} />}</div>;
}

const sizeLabel = (bytes: number): string => bytes > 1024 * 1024 * 1024
  ? `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
  : `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;

export function WallpaperLibrary({ data, onMessage }: { data: AppData; onMessage: (message: string) => void }) {
  const [candidates, setCandidates] = useState<WallpaperCandidate[]>([]);
  const [scanning, setScanning] = useState(false);
  const [importingFiles, setImportingFiles] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [importedKeys, setImportedKeys] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'local' | 'wallpaper-engine'>('all');
  const wallpapers = useMemo(() => data.wallpapers.filter((item) => filter === 'all' || item.source === filter), [data.wallpapers, filter]);

  const importFiles = async () => {
    setImportingFiles(true);
    try {
      const count = await window.shishi.importWallpapers();
      if (count > 0) onMessage(`已导入 ${count} 个壁纸，可选择应用到便签或软件界面`);
    } catch (error) {
      onMessage(String(error));
    } finally {
      setImportingFiles(false);
    }
  };

  const scan = async (mode: 'auto' | 'folder') => {
    setScanning(true);
    try {
      const result = mode === 'auto' ? await window.shishi.scanWorkshop() : await window.shishi.chooseWorkshopFolder();
      if (result === null) return;
      setCandidates(result);
      onMessage(result.length > 0 ? `扫描到 ${result.length} 个 Wallpaper Engine 项目` : '未找到可读取的 Wallpaper Engine 工坊项目');
    } catch (error) {
      onMessage(String(error));
    } finally {
      setScanning(false);
    }
  };

  const importCandidate = async (candidate: WallpaperCandidate) => {
    setImportingKey(candidate.key);
    try {
      await window.shishi.importWorkshopWallpaper(candidate.key);
      setImportedKeys((current) => new Set(current).add(candidate.key));
      onMessage(`已收录“${candidate.name}”，可应用到便签或软件界面`);
    } catch (error) {
      onMessage(String(error));
    } finally {
      setImportingKey(null);
    }
  };

  const apply = async (item: WallpaperItem, target: BackgroundTarget) => {
    try {
      await window.shishi.applyWallpaper(item.id, target);
      onMessage(`已将“${item.name}”设为${target === 'note' ? '便签' : '软件界面'}背景`);
    } catch (error) {
      onMessage(String(error));
    }
  };

  const remove = async (item: WallpaperItem) => {
    if (!window.confirm(`从壁纸库删除“${item.name}”？已应用的背景会恢复纯色。`)) return;
    try {
      await window.shishi.deleteWallpaper(item.id);
      onMessage('壁纸已从壁纸库删除');
    } catch (error) {
      onMessage(String(error));
    }
  };

  return (
    <section className="settings-card wallpaper-library">
      <div className="card-heading wallpaper-heading">
        <div><h2>壁纸库</h2><p>收录本地壁纸，或扫描 Wallpaper Engine 已下载的工坊项目</p></div>
        <div className="library-main-actions">
          <button type="button" className="button button-primary" disabled={importingFiles} onClick={() => void importFiles()}><ImagePlus size={14} />{importingFiles ? '导入中…' : '导入壁纸文件'}</button>
          <button type="button" className="button button-ghost" disabled={scanning} onClick={() => void scan('auto')}><RefreshCw size={14} className={scanning ? 'spin' : ''} />{scanning ? '扫描中…' : '扫描 Wallpaper Engine'}</button>
        </div>
      </div>

      {candidates.length > 0 && (
        <div className="workshop-results">
          <div className="workshop-results-head">
            <div><strong>Wallpaper Engine 工坊</strong><span>{candidates.filter((item) => item.supported).length} 个可直接导入，{candidates.filter((item) => !item.supported).length} 个需导出</span></div>
            <div>
              <button type="button" className="text-button" onClick={() => void scan('folder')}><FolderOpen size={13} />选择其他目录</button>
              <button type="button" className="text-button" onClick={() => setCandidates([])}>收起</button>
            </div>
          </div>
          <p className="workshop-note">只读取本地工坊的 project.json 和普通 MP4/WebM；不会解包、破解或渲染专有 scene.pkg。场景壁纸请在 Wallpaper Engine 中导出视频或截图后使用。</p>
          <div className="wallpaper-grid workshop-grid">
            {candidates.map((candidate) => (
              <article className={`wallpaper-tile candidate ${candidate.supported ? '' : 'is-unsupported'}`} key={candidate.key}>
                <div className="wallpaper-media"><CandidatePreview candidate={candidate} /><span className={`format-badge ${candidate.supported ? 'supported' : ''}`}>{candidate.supported ? '可导入' : '需导出'}</span></div>
                <div className="wallpaper-info"><strong title={candidate.name}>{candidate.name}</strong><small>{candidate.detail}</small>
                  {candidate.supported && (
                    <button type="button" className="button button-ghost full-width" disabled={importingKey === candidate.key || importedKeys.has(candidate.key)} onClick={() => void importCandidate(candidate)}>
                      {importingKey === candidate.key ? <LoaderCircle size={13} className="spin" /> : importedKeys.has(candidate.key) ? <Check size={13} /> : <ImagePlus size={13} />}
                      {importingKey === candidate.key ? '正在复制…' : importedKeys.has(candidate.key) ? '已收录' : '收录到壁纸库'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="library-toolbar">
        <div className="library-tabs">
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>全部 <b>{data.wallpapers.length}</b></button>
          <button className={filter === 'local' ? 'active' : ''} onClick={() => setFilter('local')}>本地导入</button>
          <button className={filter === 'wallpaper-engine' ? 'active' : ''} onClick={() => setFilter('wallpaper-engine')}>创意工坊</button>
        </div>
        {candidates.length === 0 && <button type="button" className="text-button" disabled={scanning} onClick={() => void scan('folder')}><FolderOpen size={13} />手动选择工坊目录</button>}
      </div>

      {wallpapers.length === 0 ? (
        <div className="library-empty"><ImageIcon size={27} /><p>壁纸库还是空的</p><span>导入图片、GIF 或视频，也可以从 Wallpaper Engine 已下载项目中收录视频壁纸。</span></div>
      ) : (
        <div className="wallpaper-grid">
          {wallpapers.map((item) => {
            const noteActive = data.settings.noteBackground.value === item.value;
            const appActive = data.settings.appBackground.value === item.value;
            return (
              <article className={`wallpaper-tile ${noteActive ? 'active-note' : ''} ${appActive ? 'active-app' : ''}`} key={item.id}>
                <div className="wallpaper-media">
                  <WallpaperMedia item={item} />
                  <span className="format-badge">{item.kind === 'video' ? '视频' : '图片'}</span>
                  <span className="source-badge">{item.source === 'wallpaper-engine' ? '工坊' : '本地'}</span>
                  {(noteActive || appActive) && <span className="active-badge">{noteActive && appActive ? '双层使用中' : noteActive ? '便签使用中' : '界面使用中'}</span>}
                </div>
                <div className="wallpaper-info">
                  <strong title={item.name}>{item.name}</strong>
                  <small>{sizeLabel(item.fileSize)} · {item.kind === 'video' ? 'MP4 / WebM' : '图片'}</small>
                  <div className="wallpaper-actions">
                    <button type="button" className={`wallpaper-apply ${noteActive ? 'active' : ''}`} title="应用到便签" onClick={() => void apply(item, 'note')}><StickyNote size={13} />便签</button>
                    <button type="button" className={`wallpaper-apply ${appActive ? 'active' : ''}`} title="应用到软件界面" onClick={() => void apply(item, 'app')}><Monitor size={13} />界面</button>
                    <button type="button" className="wallpaper-delete" title="删除壁纸" onClick={() => void remove(item)}><Trash2 size={13} /></button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="note-manager-hint">应用壁纸后仍可在下方分别调整便签背景与软件界面背景的不透明度、模糊和填充方式。</p>
    </section>
  );
}
