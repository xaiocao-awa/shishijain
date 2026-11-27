import type { CSSProperties } from 'react';
import type { AppSettings, GlassAppearance, GlassMaterial } from '../../shared/types';

export type GlassSurface = 'note' | 'settings';

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : 'e8f3f5';
  const value = Number.parseInt(normalized, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const rgba = (rgb: [number, number, number], alpha: number): string =>
  `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(alpha, 0, 1).toFixed(3)})`;

export function buildGlassVariables(glass: GlassAppearance, settings: AppSettings): CSSProperties {
  const tint = hexToRgb(glass.tint);
  const paper = glass.material === 'paper';
  const frosted = glass.material === 'frosted';
  const fillOpacity = paper ? 0.9 : frosted ? Math.min(0.9, glass.opacity + 0.18) : glass.opacity;
  const blur = paper ? 0 : frosted ? Math.max(glass.blur, 22) : glass.blur;
  const density = settings.layoutDensity === 'compact' ? 0.78 : 1;

  return {
    '--glass-tint': glass.tint,
    '--glass-tint-rgb': `${tint[0]}, ${tint[1]}, ${tint[2]}`,
    '--glass-fill-faint': rgba(tint, fillOpacity * 0.36),
    '--glass-fill-soft': rgba(tint, fillOpacity * 0.68),
    '--glass-fill': rgba(tint, fillOpacity),
    '--glass-fill-strong': rgba(tint, Math.min(0.96, fillOpacity + 0.24)),
    '--glass-border': `rgba(255, 255, 255, ${clamp(0.24 + glass.highlight * 0.56, 0, 0.92).toFixed(3)})`,
    '--glass-border-dark': `rgba(${Math.round(tint[0] * 0.55)}, ${Math.round(tint[1] * 0.58)}, ${Math.round(tint[2] * 0.62)}, 0.2)`,
    '--glass-blur': `${blur}px`,
    '--glass-blur-soft': `${Math.round(blur * 0.46)}px`,
    '--glass-saturation': `${glass.saturation}`,
    '--glass-highlight': glass.highlight,
    '--glass-radius': `${glass.radius}px`,
    '--glass-radius-sm': `${Math.max(8, Math.round(glass.radius * 0.58))}px`,
    '--glass-shadow': paper ? '0 10px 28px rgba(48, 36, 26, .16)' : `0 ${Math.round(14 + glass.highlight * 14)}px ${Math.round(34 + glass.highlight * 40)}px rgba(28, 39, 45, .18)`,
    '--glass-shadow-soft': paper ? '0 4px 14px rgba(48, 36, 26, .08)' : `0 7px 22px rgba(28, 39, 45, .09)`,
    '--glass-refraction': `${glass.refraction}`,
    '--glass-grain': paper ? '0' : frosted ? '0.025' : '0.055',
    '--glass-blob-opacity': paper ? '0' : frosted ? '0.18' : '0.34',
    '--layout-density': `${density}`,
  } as CSSProperties;
}

export function buildGlassStyle(settings: AppSettings, surface: GlassSurface): CSSProperties {
  const glass = surface === 'note' ? settings.noteGlass : settings.settingsGlass;
  return {
    ...buildGlassVariables(glass, settings),
    '--theme': settings.themeColor,
    '--note-font-size': `${settings.fontSize}px`,
    '--layout-density': settings.layoutDensity === 'compact' ? '0.78' : '1',
  } as CSSProperties;
}

export function glassClassName(settings: AppSettings, surface: GlassSurface): string {
  const glass = surface === 'note' ? settings.noteGlass : settings.settingsGlass;
  return `material-${glass.material} density-${settings.layoutDensity}${surface === 'settings' ? ` settings-${settings.settingsLayout}` : ''}`;
}

export const materialLabels: Record<GlassMaterial, string> = {
  liquid: '液态玻璃',
  frosted: '柔雾玻璃',
  paper: '细腻纸质',
};
