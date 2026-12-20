import { useMemo } from 'react';
import type { CameraPreset } from '../types';

interface AxisTriadProps {
  /** Camera orientation quaternion (x, y, z, w) for live 3D gizmo rotation */
  quat: [number, number, number, number];
  onSelectView: (preset: CameraPreset) => void;
}

interface AxisNode {
  label: string;
  vec: [number, number, number];
  color: string;
  preset: CameraPreset;
  positive: boolean;
}

const AXES: AxisNode[] = [
  { label: 'X', vec: [1, 0, 0], color: '#f15b5b', preset: 'side', positive: true },
  { label: '-X', vec: [-1, 0, 0], color: '#7a3333', preset: 'left', positive: false },
  { label: 'Y', vec: [0, 1, 0], color: '#79c255', preset: 'top', positive: true },
  { label: 'Z', vec: [0, 0, 1], color: '#4d9bf7', preset: 'front', positive: true },
  { label: '-Z', vec: [0, 0, -1], color: '#294c7a', preset: 'back', positive: false },
];

function rotateByInvQuat(
  v: [number, number, number],
  q: [number, number, number, number]
): [number, number, number] {
  // Inverse unit quaternion = conjugate (-x, -y, -z, w)
  const qx = -q[0];
  const qy = -q[1];
  const qz = -q[2];
  const qw = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

export function AxisTriad({ quat, onSelectView }: AxisTriadProps) {
  const projected = useMemo(() => {
    const cx = 34;
    const cy = 34;
    const radius = 22;
    return AXES.map((a) => {
      const [rx, ry, rz] = rotateByInvQuat(a.vec, quat);
      return {
        ...a,
        sx: cx + rx * radius,
        sy: cy - ry * radius,
        depth: rz,
      };
    }).sort((a, b) => a.depth - b.depth);
  }, [quat]);

  return (
    <div
      className="studio-hud relative w-[60px] h-[60px] sm:w-[72px] sm:h-[72px] rounded-full select-none shadow-lg"
      aria-label="3D axis orientation gizmo"
    >
      <svg viewBox="0 0 68 68" className="w-full h-full">
        {projected
          .filter((p) => p.positive)
          .map((p) => (
            <line
              key={`line_${p.label}`}
              x1={34}
              y1={34}
              x2={p.sx}
              y2={p.sy}
              stroke={p.color}
              strokeWidth={2.2}
              strokeOpacity={0.92}
              strokeLinecap="round"
            />
          ))}
        {projected.map((p) => (
          <g
            key={p.label}
            className="cursor-pointer transition-opacity hover:opacity-100"
            onClick={() => onSelectView(p.preset)}
          >
            <circle
              cx={p.sx}
              cy={p.sy}
              r={p.positive ? 8 : 5.5}
              fill={p.color}
              fillOpacity={p.positive ? 0.96 : 0.72}
              stroke={p.positive ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.2)'}
              strokeWidth={0.9}
            />
            {p.positive && (
              <text
                x={p.sx}
                y={p.sy + 3}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#111111"
                className="pointer-events-none"
              >
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
