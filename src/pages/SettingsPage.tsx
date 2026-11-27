import { useEffect, useState, type CSSProperties } from 'react';
import { BellRing, Check, Database, Download, FolderOpen, ImagePlus, Info, MonitorUp, Palette, RotateCcw, StickyNote, Upload } from 'lucide-react';
import type { AppData, AppSettings, BackgroundSetting, BackgroundTarget, NoteConfig } from '../../shared/types';
import { BackgroundMedia } from '../components/BackgroundMedia';
import { GlassControls } from '../components/GlassControls';
import { GlassFilter } from '../components/GlassFilter';
import { NoteManager } from '../components/NoteManager';
import { Toggle } from '../components/Toggle';
import { WallpaperLibrary } from '../components/WallpaperLibrary';
import { buildGlassStyle, glassClassName } from '../lib/appearance';

function BackgroundSection({ title, target, setting, onChange, onImport, onClear, busy }: {
  title: string;
  target: BackgroundTarget;
  setting: BackgroundSetting;
  onChange: (patch: Partial<BackgroundSetting>) => void;
  onImport: () => void;
  onClear: () => void;
  busy: boolean;
}) {
  return (
    <section className="settings-card background-section">
      <div className="card-heading"><div><h2>{title}</h2><p>{target === 'note' ? '仅应用于桌面悬浮便签' : '仅应用于当前设置界面'}</p></div><ImagePlus size={19} /></div>
      <div className="background-layout">
        <div className="background-preview"><BackgroundMedia setting={setting} /><span>{setting.type === 'color' ? '纯色背景' : setting.type === 'image' ? '图片背景' : '视频背景'}</span></div>
        <div className="background-actions">
          <button className="button button-primary" type="button" disabled={busy} onClick={onImport}><ImagePlus size={15} />{busy ? '正在导入…' : '导入图片 / 视频'}</button>
          <button className="button button-ghost" type="button" onClick={onClear}><RotateCcw size={14} />恢复纯色</button>
          <p>支持 PNG、JPG、WebP、GIF、MP4、WebM</p>
        </div>
      </div>
      <div className="background-controls">
        <label className="range-field"><span>不透明度 <b>{Math.round(setting.opacity * 100)}%</b></span><input type="range" min="0.2" max="1" step="0.01" value={setting.opacity} onChange={(event) => onChange({ opacity: Number(event.target.value) })} /></label>
        <label className="range-field"><span>模糊程度 <b>{setting.blur}px</b></span><input type="range" min="0" max="30" step="1" value={setting.blur} onChange={(event) => onChange({ blur: Number(event.target.value) })} /></label>
        <label className="select-field"><span>填充方式</span><select value={setting.fit} onChange={(event) => onChange({ fit: event.target.value as BackgroundSetting['fit'] })}><option value="cover">覆盖（保持比例）</option><option value="contain">完整显示</option><option value="fill">拉伸填满</option></select></label>
        {setting.type === 'color' && <label className="color-field"><span>背景颜色</span><input type="color" value={setting.value} onChange={(event) => onChange({ value: event.target.value })} /></label>}
      </div>
    </section>
  );
}

export function SettingsPage() {
  const [data, setData] = useState<AppData | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [dataPath, setDataPath] = useState('');
  const [busy, setBusy] = useState<BackgroundTarget | null>(null);
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    window.shishi.getData().then((value) => { setData(value); setSettings(value.settings); }).catch((error) => setMessage(String(error)));
    window.shishi.getDataPath().then(setDataPath);
    return window.shishi.onDataChanged((value) => { setData(value); setSettings(value.settings); });
  }, []);

  const patch = async (value: Partial<AppSettings>) => {
    if (!settings) return;
    setSettings((current) => current ? { ...current, ...value } : current);
    try {
      await window.shishi.saveSettings(value);
      setMessage('已自动保存');
    } catch (error) {
      setMessage(String(error));
    }
  };

  const patchBackground = (target: BackgroundTarget, value: Partial<BackgroundSetting>) => {
    if (!settings) return;
    const key = target === 'note' ? 'noteBackground' : 'appBackground';
    void patch({ [key]: { ...settings[key], ...value } });
  };

  const importBackground = async (target: BackgroundTarget) => {
    setBusy(target);
    try {
      await window.shishi.importBackground(target);
      const latest = await window.shishi.getData();
      setData(latest);
      setSettings(latest.settings);
      setMessage('背景已更新并保存');
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(null);
    }
  };

  const updateNote = async (id: string, patch: Partial<NoteConfig>) => {
    try {
      await window.shishi.updateNote(id, patch);
      setMessage('便签设置已保存');
    } catch (error) {
      setMessage(String(error));
    }
  };

  const createNote = async () => {
    try {
      await window.shishi.createNote();
      setMessage('已创建新便签');
    } catch (error) {
      setMessage(String(error));
    }
  };

  const deleteNote = async (id: string) => {
    try {
      await window.shishi.deleteNote(id);
      setMessage('便签已删除，日程仍保留');
    } catch (error) {
      setMessage(String(error));
    }
  };

  const exportBackup = async () => {
    setBackupBusy('export');
    try {
      const file = await window.shishi.exportBackup();
      if (file) setMessage('备份已导出');
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBackupBusy(null);
    }
  };

  const importBackup = async () => {
    setBackupBusy('import');
    try {
      const result = await window.shishi.importBackup();
      if (result.imported) setMessage(`已导入 ${result.scheduleCount} 条日程、${result.noteCount} 个便签`);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBackupBusy(null);
    }
  };

  if (!settings || !data) return <div className="settings-loading">正在读取设置…</div>;
  const style = buildGlassStyle(settings, 'settings') as CSSProperties;

  return (
    <main className={`settings-window ${glassClassName(settings, 'settings')}`} style={style}>
      <GlassFilter strength={settings.settingsGlass.refraction} />
      <BackgroundMedia setting={settings.appBackground} className="settings-background" />
      <div className="settings-ambient" aria-hidden="true"><span /><span /><span /></div>
      <div className="settings-backdrop" />
      <div className="settings-content">
        <header className="settings-header">
          <div className="settings-title"><span className="brand-mark large">拾</span><div><h1>拾时笺</h1><p>让每一天，都有一张清晰的纸笺</p></div></div>
          <span className="save-status"><Check size={14} />{message || '所有更改自动保存'}</span>
        </header>

        <div className="settings-columns">
          <div className="settings-main">
            <WallpaperLibrary data={data} onMessage={setMessage} />
            <NoteManager data={data} onCreate={createNote} onUpdate={updateNote} onShow={(id, visible) => window.shishi.showNote(id, visible)} onDelete={deleteNote} />
            <section className="settings-card">
              <div className="card-heading"><div><h2>日程与提醒</h2><p>设置新日程的默认提醒方式</p></div><BellRing size={19} /></div>
              <div className="setting-row"><div><strong>默认提醒提前量</strong><p>新建日程时自动使用，可单独修改</p></div><select value={settings.defaultReminderMinutes} onChange={(event) => void patch({ defaultReminderMinutes: Number(event.target.value) })}><option value={0}>开始时</option><option value={5}>提前 5 分钟</option><option value={10}>提前 10 分钟</option><option value={15}>提前 15 分钟</option><option value={30}>提前 30 分钟</option><option value={60}>提前 1 小时</option></select></div>
              <div className="setting-row"><div><strong>提醒提示音</strong><p>弹窗出现时播放柔和提示音</p></div><Toggle label="提醒提示音" checked={settings.soundEnabled} onChange={(value) => void patch({ soundEnabled: value })} /></div>
              <div className="setting-row"><div><strong>开机后立即提醒</strong><p>启动拾时笺时，立即提醒今天最近一条未完成日程；原定提醒仍保留</p></div><Toggle label="开机后立即提醒" checked={settings.startupReminder} onChange={(value) => void patch({ startupReminder: value })} /></div>
              {settings.startupReminder && !settings.autoLaunch && <p className="setting-inline-hint">尚未开启开机自启动，因此目前会在你手动打开拾时笺时提醒。可在右侧“系统”卡片中开启自启动。</p>}
              <div className="setting-row"><div><strong>测试提醒</strong><p>立即显示一个提醒弹窗，检查效果</p></div><button type="button" className="button button-ghost" onClick={() => { void window.shishi.testReminder(); setMessage('测试提醒已发送'); }}>发送测试</button></div>
            </section>

            <BackgroundSection title="便签背景" target="note" setting={settings.noteBackground} busy={busy === 'note'} onChange={(value) => patchBackground('note', value)} onImport={() => void importBackground('note')} onClear={() => void window.shishi.clearBackground('note')} />
            <BackgroundSection title="软件界面背景" target="app" setting={settings.appBackground} busy={busy === 'app'} onChange={(value) => patchBackground('app', value)} onImport={() => void importBackground('app')} onClear={() => void window.shishi.clearBackground('app')} />
          </div>

          <aside className="settings-side">
            <GlassControls settings={settings} onChange={(value) => void patch(value)} />
            <section className="settings-card">
              <div className="card-heading"><div><h2>便签外观</h2><p>调整桌面阅读体验</p></div><Palette size={19} /></div>
              <label className="range-field standalone"><span>字体大小 <b>{settings.fontSize}px</b></span><input type="range" min="12" max="22" step="1" value={settings.fontSize} onChange={(event) => void patch({ fontSize: Number(event.target.value) })} /></label>
              <label className="color-field standalone"><span>主题色</span><input type="color" value={settings.themeColor} onChange={(event) => void patch({ themeColor: event.target.value })} /></label>
              <div className="setting-row compact"><div><strong>桌面层显示</strong><p>便签沉到普通窗口下方，打开软件时不遮挡内容</p></div><Toggle label="桌面层显示" checked={settings.desktopLayer} onChange={(value) => void patch({ desktopLayer: value })} /></div>
              {!settings.desktopLayer && <div className="setting-row"><div><strong>窗口置顶</strong><p>关闭桌面层后，可让便签始终显示在其他窗口上方</p></div><Toggle label="窗口置顶" checked={settings.alwaysOnTop} onChange={(value) => void patch({ alwaysOnTop: value })} /></div>}
              <p className="layer-tip">{settings.desktopLayer ? '桌面层已开启：便签位于普通程序下方，点击桌面仍可直接编辑。' : '便签当前按普通窗口层级显示。'}</p>
            </section>

            <section className="settings-card">
              <div className="card-heading"><div><h2>系统</h2><p>登录 Windows 后自动运行</p></div><MonitorUp size={19} /></div>
              <div className="setting-row compact"><div><strong>开机自启动</strong><p>仅影响当前 Windows 用户</p></div><Toggle label="开机自启动" checked={settings.autoLaunch} onChange={(value) => void patch({ autoLaunch: value })} /></div>
            </section>

            <section className="settings-card data-card">
              <div className="card-heading"><div><h2>备份与数据</h2><p>图形化导出或恢复日程与便签</p></div><Database size={19} /></div>
              <div className="backup-actions">
                <button className="button button-primary" type="button" disabled={backupBusy !== null} onClick={() => void exportBackup()}><Download size={15} />{backupBusy === 'export' ? '正在导出…' : '导出备份'}</button>
                <button className="button button-ghost" type="button" disabled={backupBusy !== null} onClick={() => void importBackup()}><Upload size={15} />{backupBusy === 'import' ? '正在导入…' : '导入备份'}</button>
              </div>
              <p className="backup-hint">JSON 备份包含日程、便签布局和常规设置；本地背景媒体不写入备份，以免文件过大。</p>
              <p className="data-path">{dataPath}</p>
              <button className="button button-ghost full-width" type="button" onClick={() => void window.shishi.openDataFolder()}><FolderOpen size={15} />打开数据目录</button>
            </section>

            <section className="settings-card info-card">
              <div className="card-heading"><div><h2>Wallpaper Engine</h2><p>合规导入说明</p></div><Info size={19} /></div>
              <p>可导入从 Wallpaper Engine 合法导出的图片、MP4 或 WebM 文件。不支持直接解析 scene、PKG 等专有场景资源，也不会绕过其格式保护。</p>
            </section>
            <div className="version"><StickyNote size={13} />拾时笺 v1.7.0 · Liquid Glass</div>
          </aside>
        </div>
      </div>
    </main>
  );
}
