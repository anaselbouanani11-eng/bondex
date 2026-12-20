import { useMemo } from 'react';
import type { BlueprintPart } from '../lib/blueprint';

interface BlueprintPreviewProps {
  parts: BlueprintPart[];
  accentColor?: string;
  className?: string;
}

function shadeHex(hex: string, factor: number): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '9aa3b2';
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Renders a crisp depth-sorted isometric SVG thumbnail directly from a real
 * 3D asset blueprint's parts—no stock images or heavy base64 uploads needed.
 */
export function BlueprintPreview({ parts, accentColor = '#e87a2a', className = '' }: BlueprintPreviewProps) {
  const projected = useMemo(() => {
    const safe = parts.slice(0, 32);
    if (safe.length === 0) return { items: [], minX: -1, maxX: 1, minY: -1, maxY: 1 };

    const iso = (x: number, y: number, z: number) => ({
      px: (x - z) * 0.866,
      py: (x + z) * 0.42 - y * 0.92,
      depth: x + z + y * 0.25,
    });

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const items = safe
      .map((p, i) => {
        const [cx, cy, cz] = p.position;
        const [sx, sy, sz] = p.scale;
        const center = iso(cx, cy, cz);
        const rx = Math.max(0.08, (Math.abs(sx) + Math.abs(sz)) * 0.5);
        const ry = Math.max(0.08, Math.abs(sy) * 0.5);
        const w = rx * 0.92;
        const h = ry * 0.92;

        minX = Math.min(minX, center.px - w);
        maxX = Math.max(maxX, center.px + w);
        minY = Math.min(minY, center.py - h - w * 0.48);
        maxY = Math.max(maxY, center.py + h + w * 0.48);

        return { p, i, center, w, h, hx: Math.abs(sx) * 0.5, hy: Math.abs(sy) * 0.5, hz: Math.abs(sz) * 0.5 };
      })
      .sort((a, b) => a.center.depth - b.center.depth);

    return { items, minX, maxX, minY, maxY };
  }, [parts]);

  const spanX = Math.max(0.5, projected.maxX - projected.minX);
  const spanY = Math.max(0.5, projected.maxY - projected.minY);
  const scale = Math.min(72 / spanX, 66 / spanY);
  const midX = (projected.minX + projected.maxX) * 0.5;
  const midY = (projected.minY + projected.maxY) * 0.5;

  const toSvg = (x: number, y: number, z: number): [number, number] => {
    const px = (x - z) * 0.866;
    const py = (x + z) * 0.42 - y * 0.92;
    return [50 + (px - midX) * scale, 52 + (py - midY) * scale];
  };

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${className}`}
      style={{
        background: `radial-gradient(circle at 50% 35%, color-mix(in srgb, ${accentColor} 18%, var(--bg-elevated)), var(--bg-input))`,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {/* Subtle studio floor ellipse */}
        <ellipse cx="50" cy="84" rx="34" ry="8" fill="rgba(0,0,0,0.28)" />
        {projected.items.map(({ p, i, hx, hy, hz }) => {
          const [cx, cy, cz] = p.position;
          const isRound = p.shape === 'sphere' || p.shape === 'capsule' || p.shape === 'icosahedron';
          const isCone = p.shape === 'cone';
          const isTorus = p.shape === 'torus';
          const topCol = shadeHex(p.color, 1.18);
          const leftCol = shadeHex(p.color, 0.92);
          const rightCol = shadeHex(p.color, 0.68);
          const glow = (p.emissiveIntensity ?? 0) > 0.15;

          if (isRound) {
            const [sx, sy] = toSvg(cx, cy, cz);
            const r = Math.max(2.5, Math.min(28, ((hx + hy + hz) / 3) * scale * 0.92));
            return (
              <g key={i}>
                <circle
                  cx={sx}
                  cy={sy}
                  r={r}
                  fill={glow ? p.emissive || p.color : leftCol}
                  stroke={shadeHex(p.color, 0.55)}
                  strokeWidth="0.6"
                />
                <circle cx={sx - r * 0.28} cy={sy - r * 0.3} r={r * 0.28} fill={topCol} opacity="0.6" />
              </g>
            );
          }

          if (isTorus) {
            const [sx, sy] = toSvg(cx, cy, cz);
            const r = Math.max(3, Math.min(26, ((hx + hz) * 0.5) * scale * 0.85));
            return (
              <ellipse
                key={i}
                cx={sx}
                cy={sy}
                rx={r}
                ry={r * 0.62}
                fill="none"
                stroke={topCol}
                strokeWidth={Math.max(1.8, r * 0.28)}
              />
            );
          }

          if (isCone) {
            const apex = toSvg(cx, cy + hy, cz);
            const bl = toSvg(cx - hx, cy - hy, cz + hz);
            const br = toSvg(cx + hx, cy - hy, cz + hz);
            const bf = toSvg(cx, cy - hy, cz - hz);
            return (
              <g key={i}>
                <polygon points={`${apex[0]},${apex[1]} ${bl[0]},${bl[1]} ${bf[0]},${bf[1]}`} fill={leftCol} />
                <polygon points={`${apex[0]},${apex[1]} ${bf[0]},${bf[1]} ${br[0]},${br[1]}`} fill={rightCol} />
              </g>
            );
          }

          // Default crisp isometric prism for box / roundedBox / cylinder / slab / wedge
          const t0 = toSvg(cx - hx, cy + hy, cz - hz);
          const t1 = toSvg(cx + hx, cy + hy, cz - hz);
          const t2 = toSvg(cx + hx, cy + hy, cz + hz);
          const t3 = toSvg(cx - hx, cy + hy, cz + hz);
          const b1 = toSvg(cx + hx, cy - hy, cz - hz);
          const b2 = toSvg(cx + hx, cy - hy, cz + hz);
          const b3 = toSvg(cx - hx, cy - hy, cz + hz);
          const pts = (arr: [number, number][]) => arr.map((pt) => `${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(' ');

          return (
            <g key={i}>
              <polygon
                points={pts([t3, t2, b2, b3])}
                fill={glow ? p.emissive || p.color : leftCol}
                stroke="rgba(0,0,0,0.18)"
                strokeWidth="0.4"
              />
              <polygon
                points={pts([t2, t1, b1, b2])}
                fill={glow ? p.emissive || p.color : rightCol}
                stroke="rgba(0,0,0,0.18)"
                strokeWidth="0.4"
              />
              <polygon
                points={pts([t0, t1, t2, t3])}
                fill={glow ? p.emissive || p.color : topCol}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="0.45"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
