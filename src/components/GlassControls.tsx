import { useState } from 'react';
import { AlignJustify, LayoutPanelLeft, Monitor, RotateCcw, Sparkles, StickyNote } from 'lucide-react';
import { defaultGlass } from '../../shared/defaults';
import type { AppSettings, GlassAppearance, GlassMaterial } from '../../shared/types';
import { buildGlassVariables, type GlassSurface } from '../lib/appearance';

const materials: Array<{ value: GlassMaterial; title: string; description: string }> = [
  { value: 'liquid', title: '液态玻璃', description: '高光折射' },
  { value: 'frosted', title: '柔雾玻璃', description: '柔和磨砂' },
  { value: 'paper', title: '细腻纸质', description: '清晰素雅' },
];

const densityOptions: Array<{ value: AppSettings['layoutDensity']; label: string }> = [
  { value: 'cozy', label: '舒适' },
  { value: 'compact', label: '紧凑' },
];

const layoutOptions: Array<{ value: AppSettings['settingsLayout']; label: string }> = [
  { value: 'two-column', label: '双栏' },
  { value: 'single-column', label: '单栏' },
];

export function GlassControls({ settings, onChange }: {
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
}) {
  const [surface, setSurface] = useState<GlassSurface>('note');
  const glass = surface === 'note' ? settings.noteGlass : settings.settingsGlass;
  const surfaceKey = surface === 'note' ? 'noteGlass' : 'settingsGlass';
  const patchGlass = (patch: Partial<GlassAppearance>) => onChange({ [surfaceKey]: { ...glass, ...patch } } as Partial<AppSettings>);
  const glassDisabled = glass.material === 'paper';

  return (
    <section className="settings-card glass-controls">
      <div className="card-heading">
        <div><h2>液态玻璃</h2><p>便签与设置界面独立调节</p></div>
        <button type="button" className="text-button" title={`恢复默认${surface === 'note' ? '便签' : '设置界面'}玻璃`} onClick={() => onChange({ [surfaceKey]: { ...defaultGlass } } as Partial<AppSettings>)}><RotateCcw size={13} />重置</button>
      </div>

      <div className="surface-switch" role="tablist" aria-label="选择要调整的界面">
        <button type="button" role="tab" aria-selected={surface === 'note'} className={surface === 'note' ? 'active' : ''} onClick={() => setSurface('note')}><StickyNote size={14} /><span>便签</span><small>{settings.noteGlass.material === 'liquid' ? '液态' : settings.noteGlass.material === 'frosted' ? '柔雾' : '纸质'}</small></button>
        <button type="button" role="tab" aria-selected={surface === 'settings'} className={surface === 'settings' ? 'active' : ''} onClick={() => setSurface('settings')}><Monitor size={14} /><span>设置界面</span><small>{settings.settingsGlass.material === 'liquid' ? '液态' : settings.settingsGlass.material === 'frosted' ? '柔雾' : '纸质'}</small></button>
      </div>
      <p className="surface-hint">当前编辑：<b>{surface === 'note' ? '桌面便签' : '设置界面'}</b>{surface === 'note' ? '（提醒弹窗同步使用）' : ''}</p>

      <div className="material-picker" role="group" aria-label="界面材质">
        {materials.map((material) => (
          <button
            key={material.value}
            type="button"
            className={`material-option ${glass.material === material.value ? 'active' : ''}`}
            onClick={() => patchGlass({ material: material.value })}
          >
            <span className={`material-swatch swatch-${material.value}`}><Sparkles size={13} /></span>
            <strong>{material.title}</strong>
            <small>{material.description}</small>
          </button>
        ))}
      </div>

      <div className="glass-live-preview" style={buildGlassVariables(glass, settings)} aria-hidden="true">
        <span className="preview-orb" />
        <span className="preview-sheen" />
        <span className="preview-copy">拾时笺 · {surface === 'note' ? '便签' : '设置'}</span>
      </div>

      <div className={`glass-slider-stack ${glassDisabled ? 'is-disabled' : ''}`}>
        <label className="range-field"><span>玻璃浓度 <b>{Math.round(glass.opacity * 100)}%</b></span><input type="range" min="0.08" max="0.92" step="0.01" disabled={glassDisabled} value={glass.opacity} onChange={(event) => patchGlass({ opacity: Number(event.target.value) })} /></label>
        <label className="range-field"><span>背景模糊 <b>{glass.blur}px</b></span><input type="range" min="0" max="50" step="1" disabled={glassDisabled} value={glass.blur} onChange={(event) => patchGlass({ blur: Number(event.target.value) })} /></label>
        <label className="range-field"><span>折射强度 <b>{glass.refraction}</b></span><input type="range" min="0" max="40" step="1" disabled={glassDisabled} value={glass.refraction} onChange={(event) => patchGlass({ refraction: Number(event.target.value) })} /></label>
        <label className="range-field"><span>边缘高光 <b>{Math.round(glass.highlight * 100)}%</b></span><input type="range" min="0" max="1" step="0.01" disabled={glassDisabled} value={glass.highlight} onChange={(event) => patchGlass({ highlight: Number(event.target.value) })} /></label>
        <label className="range-field"><span>玻璃透色 <b>{glass.tint.toUpperCase()}</b></span><input type="color" value={glass.tint} disabled={glassDisabled} onChange={(event) => patchGlass({ tint: event.target.value })} /></label>
        <label className="range-field"><span>圆角大小 <b>{glass.radius}px</b></span><input type="range" min="6" max="40" step="1" value={glass.radius} onChange={(event) => patchGlass({ radius: Number(event.target.value) })} /></label>
      </div>

      <div className="layout-options">
        <div className="layout-option-row"><div><strong>日程密度</strong><p>控制便签列表和卡片的疏密</p></div><div className="segmented">{densityOptions.map((option) => <button key={option.value} className={settings.layoutDensity === option.value ? 'active' : ''} onClick={() => onChange({ layoutDensity: option.value })}>{option.value === 'compact' ? <AlignJustify size={12} /> : <LayoutPanelLeft size={12} />}{option.label}</button>)}</div></div>
        <div className="layout-option-row"><div><strong>设置页布局</strong><p>单栏更专注，双栏更高效</p></div><div className="segmented">{layoutOptions.map((option) => <button key={option.value} className={settings.settingsLayout === option.value ? 'active' : ''} onClick={() => onChange({ settingsLayout: option.value })}>{option.label}</button>)}</div></div>
      </div>
    </section>
  );
}
