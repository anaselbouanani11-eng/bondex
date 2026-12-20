import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import type { DockSection } from '../types';

export interface BondaStep {
  title: string;
  body: string;
  actionLabel?: string;
  section?: DockSection;
  openAssetBrowser?: boolean;
}

const BONDA_STEPS: BondaStep[] = [
  {
    title: '1. Orbit & 3D Axis Triad',
    body: 'Drag anywhere in the viewport to orbit, pinch/scroll to zoom. Tap any colored sphere on the top-right XYZ gizmo to snap straight to Front, Side, Back, or Top view.',
  },
  {
    title: '2. Quick Pie Menu (Tab / Q)',
    body: 'Press Tab or Q — or tap the round radial button on phones — to flip instantly between Object, Edit, Sculpt, Texture Paint, Shading, Lighting, and Asset Browser.',
  },
  {
    title: '3. Build From Scratch (Builders)',
    body: 'Start from the Default Cube and shape your own creation. Open Builders or the bottom Asset Browser to generate curved Arches, Plank Walls, Riveted Bands, Lathe Profiles, and Curve Tubes.',
    actionLabel: 'Open Builders',
    section: 'builders',
    openAssetBrowser: true,
  },
  {
    title: '4. Non-Destructive Modifier Stack',
    body: 'In Modifiers, stack Bevel, Solidify, Mirror, Array, Subdivide, Taper, Twist, or Bend. Toggle eyes on/off, reorder up/down, tweak live sliders, and Apply when ready.',
    actionLabel: 'Open Modifiers',
    section: 'edit',
  },
  {
    title: '5. Sculpt, Mask & Texture Paint',
    body: 'Use 10 sculpt brushes with X/Y/Z symmetry, stamp alphas, surface noise, and protective Masks — or switch to Texture Paint to brush colors straight onto the 3D surface.',
    actionLabel: 'Open Sculpt',
    section: 'sculpt',
  },
  {
    title: '6. Zero-Glare Lighting Presets',
    body: 'Pick between 6 studio lighting moods (Soft Warm Studio default has zero glare!). Dial Key/Fill/Rim lights, Skybox, ACES exposure, and optional subtle Bloom.',
    actionLabel: 'Open Lighting',
    section: 'lighting',
  },
  {
    title: '7. Animate & Export',
    body: 'Use the bottom Timeline to keyframe position, rotation, and scale on any object. Export .GLB, .OBJ, standalone Blender .PY scripts, High-Res PNGs, or check Roblox 20k tri limits.',
    actionLabel: 'Open Export',
    section: 'export',
  },
  {
    title: '8. Build With AI & Share With Everyone',
    body: 'Tap AI in the top bar to generate custom 3D models from any description or chat with the Creative Coach. Open Community to browse assets, follow creators, leave comments, and publish your builds.',
  },
];

interface BondaGuideProps {
  open: boolean;
  showInvite: boolean;
  stepIndex: number;
  onStart: () => void;
  onDismissInvite: () => void;
  onClose: () => void;
  onStepChange: (idx: number) => void;
  onJumpTo: (section?: DockSection, openAssetBrowser?: boolean) => void;
}

export function BondaGuide({
  open,
  showInvite,
  stepIndex,
  onStart,
  onDismissInvite,
  onClose,
  onStepChange,
  onJumpTo,
}: BondaGuideProps) {
  if (!open && showInvite) {
    return (
      <div
        className="studio-pop fixed bottom-20 md:bottom-14 left-3 z-40 rounded-xl border px-3 py-2 flex items-center gap-2.5 max-w-[min(252px,calc(100vw-4.75rem))] backdrop-blur-md"
        style={{
          backgroundColor: 'var(--hud-bg)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-overlay)',
        }}
      >
        <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold leading-tight">Meet Bonda</div>
          <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
            Quick guide to every tool
          </div>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="h-7 px-2.5 rounded-lg text-[10px] font-semibold cursor-pointer shrink-0 active:scale-95 transition-transform"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          Start
        </button>
        <button
          type="button"
          aria-label="Dismiss Bonda"
          onClick={onDismissInvite}
          className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0 studio-btn-hover"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (!open) return null;

  const step = BONDA_STEPS[Math.max(0, Math.min(BONDA_STEPS.length - 1, stepIndex))];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === BONDA_STEPS.length - 1;

  return (
    <div
      className="studio-pop fixed bottom-20 md:bottom-14 left-1/2 -translate-x-1/2 z-50 w-[min(360px,calc(100vw-1.5rem))] rounded-2xl border overflow-hidden backdrop-blur-md"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--accent)',
        boxShadow: 'var(--shadow-overlay)',
      }}
    >
      <div
        className="h-9 px-3 border-b flex items-center justify-between"
        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-bold">Bonda Guide</span>
          <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {stepIndex + 1}/{BONDA_STEPS.length}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close Bonda"
          onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 flex flex-col gap-3">
        <div>
          <p className="text-xs font-semibold mb-1">{step.title}</p>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {step.body}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onStepChange(stepIndex - 1)}
              className="h-8 px-2.5 rounded-lg border flex items-center gap-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-35 studio-btn-hover"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Back
            </button>
            {step.actionLabel && (
              <button
                type="button"
                onClick={() => onJumpTo(step.section, step.openAssetBrowser)}
                className="h-8 px-2.5 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap studio-btn-hover"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                {step.actionLabel}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => (isLast ? onClose() : onStepChange(stepIndex + 1))}
            className="h-8 px-3 rounded-lg flex items-center gap-0.5 text-[11px] font-semibold cursor-pointer active:scale-95 transition-transform"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            {isLast ? 'Done' : 'Next'}
            {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
