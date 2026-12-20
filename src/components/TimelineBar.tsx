import {
  ChevronDown,
  ChevronUp,
  Diamond,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type { TimelineState } from '../types';

interface TimelineBarProps {
  timeline: TimelineState;
  expanded: boolean;
  hasChestLid: boolean;
  chestLidAngle: number;
  selectedName: string | null;
  onToggleExpand: () => void;
  onUpdateTimeline: (patch: Partial<TimelineState>) => void;
  onSetFrame: (frame: number) => void;
  onAddKeyframe: () => void;
  onDeleteKeyframeAtFrame: () => void;
  onLidAngleChange: (angle: number) => void;
}

export function TimelineBar({
  timeline,
  expanded,
  hasChestLid,
  chestLidAngle,
  selectedName,
  onToggleExpand,
  onUpdateTimeline,
  onSetFrame,
  onAddKeyframe,
  onDeleteKeyframeAtFrame,
  onLidAngleChange,
}: TimelineBarProps) {
  const keyFramesSet = new Set(timeline.keyframes.map((k) => k.frame));
  const hasKeyAtCurrent = keyFramesSet.has(timeline.currentFrame);
  const frameSpan = Math.max(1, timeline.endFrame - timeline.startFrame);

  return (
    <div
      className="shrink-0 border-t flex flex-col select-none z-20"
      style={{
        backgroundColor: 'var(--bg-input)',
        borderColor: 'var(--border-hairline)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Compact control strip (Blender 5.3 style) */}
      <div
        className="h-9 sm:h-7 px-1.5 flex items-center justify-between gap-2 overflow-x-auto studio-scroll"
        style={{
          paddingLeft: 'max(0.375rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.375rem, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title={expanded ? 'Collapse Timeline' : 'Expand Timeline'}
            onClick={onToggleExpand}
            className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
            style={{ color: 'var(--text-muted)' }}
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> : <ChevronUp className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
          </button>

          <button
            type="button"
            title="Jump to Start"
            onClick={() => onSetFrame(timeline.startFrame)}
            className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
            style={{ color: 'var(--text-secondary)' }}
          >
            <SkipBack className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>

          <button
            type="button"
            title={timeline.playing ? 'Pause' : 'Play'}
            onClick={() => onUpdateTimeline({ playing: !timeline.playing })}
            className={`h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              timeline.playing ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: timeline.playing ? 'var(--tool-active)' : 'transparent',
              color: timeline.playing ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {timeline.playing ? <Pause className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> : <Play className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
          </button>

          <button
            type="button"
            title="Jump to End"
            onClick={() => onSetFrame(timeline.endFrame)}
            className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
            style={{ color: 'var(--text-secondary)' }}
          >
            <SkipForward className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>

          <button
            type="button"
            title="Loop Playback"
            onClick={() => onUpdateTimeline({ loop: !timeline.loop })}
            className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
            style={{ color: timeline.loop ? 'var(--accent)' : 'var(--text-muted)' }}
          >
            <Repeat className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>

          <div className="w-px h-4 mx-1" style={{ backgroundColor: 'var(--border-strong)' }} />

          <button
            type="button"
            title="Insert Keyframe (Pos / Rot / Scale / Lid)"
            onClick={onAddKeyframe}
            className={`h-7 sm:h-6 px-2 rounded-lg flex items-center gap-1 text-[10px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
              hasKeyAtCurrent ? '' : 'studio-btn-hover'
            }`}
            style={{
              backgroundColor: hasKeyAtCurrent ? 'var(--accent-soft)' : 'transparent',
              color: hasKeyAtCurrent ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Diamond className="w-2.5 h-2.5 fill-current" />
            <span className="hidden sm:inline">Key</span>
          </button>

          {hasKeyAtCurrent && (
            <button
              type="button"
              title="Delete Keyframe at current frame"
              onClick={onDeleteKeyframeAtFrame}
              className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
            </button>
          )}
        </div>

        {/* Center quick frame readout & optional Chest Lid slider */}
        <div className="flex items-center gap-2 shrink-0">
          {hasChestLid && (
            <label className="flex items-center gap-1.5 text-[10px] whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
              <span className="hidden md:inline">Lid</span>
              <input
                type="range"
                min={0}
                max={105}
                step={1}
                value={Math.round(Math.abs(chestLidAngle))}
                onChange={(e) => onLidAngleChange(-Number(e.target.value))}
                className="studio-slider w-16 sm:w-28"
              />
              <span className="font-mono tabular-nums w-7 text-right" style={{ color: 'var(--accent)' }}>
                {Math.round(Math.abs(chestLidAngle))}°
              </span>
            </label>
          )}

          <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
            <span style={{ color: 'var(--text-muted)' }}>F</span>
            <input
              type="number"
              min={timeline.startFrame}
              max={timeline.endFrame}
              value={timeline.currentFrame}
              onChange={(e) => onSetFrame(Math.max(timeline.startFrame, Math.min(timeline.endFrame, Number(e.target.value) || 1)))}
              className="w-10 h-6 sm:h-5 px-1 text-center rounded-md border focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            <span style={{ color: 'var(--text-muted)' }}>/ {timeline.endFrame}</span>
          </div>
        </div>
      </div>

      {/* Expanded scrubber ruler & keyframe diamonds */}
      {expanded && (
        <div
          className="px-2.5 py-2 border-t flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between text-[10px] sm:text-[9px] font-mono" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">{selectedName || 'Scene'} · {timeline.keyframes.length} keys</span>
            <span className="shrink-0 ml-2">{timeline.fps} fps</span>
          </div>
          <div className="relative h-7 flex items-center">
            <div
              className="absolute inset-x-0 h-1 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
            {Array.from(keyFramesSet).map((frame) => {
              const pct = ((frame - timeline.startFrame) / frameSpan) * 100;
              return (
                <button
                  key={frame}
                  type="button"
                  title={`Frame ${frame}`}
                  onClick={() => onSetFrame(frame)}
                  className="absolute w-3 h-3 rotate-45 -translate-x-1/2 cursor-pointer transition-transform hover:scale-125"
                  style={{
                    left: `${pct}%`,
                    backgroundColor: frame === timeline.currentFrame ? 'var(--accent)' : '#e5b94c',
                  }}
                />
              );
            })}
            <input
              type="range"
              min={timeline.startFrame}
              max={timeline.endFrame}
              value={timeline.currentFrame}
              onChange={(e) => onSetFrame(Number(e.target.value))}
              className="studio-slider relative z-10 opacity-85"
            />
          </div>
        </div>
      )}
    </div>
  );
}
