export function GlassFilter({ strength }: { strength: number }) {
  return (
    <svg className="glass-filter-defs" width="0" height="0" aria-hidden="true">
      <defs>
        <filter id="liquid-glass-filter" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="9" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="1.1" result="soft-noise" />
          <feDisplacementMap in="SourceGraphic" in2="soft-noise" scale={strength} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}
