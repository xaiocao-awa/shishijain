import type { CSSProperties } from 'react';
import type { BackgroundSetting } from '../../shared/types';

const hexToRgba = (hex: string, opacity: number): string => {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : 'fbf6ec';
  const value = Number.parseInt(normalized, 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
};

export function BackgroundMedia({ setting, className = '' }: { setting: BackgroundSetting; className?: string }) {
  const mediaStyle: CSSProperties = {
    objectFit: setting.fit,
    filter: `blur(${setting.blur}px)`,
    opacity: setting.opacity,
    transform: setting.blur > 0 ? 'scale(1.08)' : undefined,
  };
  return (
    <div className={`background-media ${className}`} aria-hidden="true">
      <div className="background-color" style={{ background: hexToRgba(setting.value, setting.opacity) }} />
      {setting.type === 'image' && <img src={setting.value} alt="" style={mediaStyle} draggable={false} />}
      {setting.type === 'video' && (
        <video src={setting.value} style={mediaStyle} autoPlay loop muted playsInline disableRemotePlayback />
      )}
    </div>
  );
}
