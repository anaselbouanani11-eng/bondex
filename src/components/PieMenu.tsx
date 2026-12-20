import {
  Box,
  Layers,
  Paintbrush,
  Palette,
  Pentagon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';

export interface PieSlice {
  id: string;
  label: string;
  Icon: typeof Box;
  active?: boolean;
  onSelect: () => void;
}

interface PieMenuProps {
  open: boolean;
  onClose: () => void;
  slices: PieSlice[];
}

export function PieMenu({ open, onClose, slices }: PieMenuProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.38)' }}
      onClick={onClose}
    >
      <div
        className="studio-pop relative w-[min(290px,84vw)] aspect-square flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Center cancel button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Pie Menu"
          className="w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer shadow-xl z-10 studio-btn-hover active:scale-95"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Radial slices scaled cleanly for any screen width */}
        {slices.map((s, idx) => {
          const angle = (idx / slices.length) * Math.PI * 2 - Math.PI / 2;
          const pctX = Math.cos(angle) * 37;
          const pctY = Math.sin(angle) * 37;
          const Icon = s.Icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                s.onSelect();
                onClose();
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 min-w-[76px] sm:min-w-[88px] h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border shadow-lg flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-transform active:scale-95 hover:scale-105"
              style={{
                left: `calc(50% + ${pctX}%)`,
                top: `calc(50% + ${pctY}%)`,
                backgroundColor: s.active ? 'var(--tool-active)' : 'var(--bg-surface)',
                borderColor: s.active ? '#6c9be0' : 'var(--border-strong)',
                color: s.active ? '#ffffff' : 'var(--text-primary)',
                boxShadow: 'var(--shadow-overlay)',
              }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const PIE_DEFAULT_ICONS = {
  Box,
  Layers,
  Paintbrush,
  Palette,
  Pentagon,
  Sparkles,
  Sun,
};
