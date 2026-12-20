import { useState } from 'react';
import { ChevronDown, ChevronUp, Package } from 'lucide-react';
import type { PrimitiveType } from '../types';

type AssetTab = 'parts' | 'vessels' | 'curves' | 'primitives';

interface AssetBrowserShelfProps {
  expanded: boolean;
  onToggle: () => void;
  onSpawnArchLid: () => void;
  onSpawnPlankWall: () => void;
  onSpawnBand: (style: 'iron' | 'leather' | 'brass') => void;
  onSpawnLathe: (style: 'goblet' | 'vase' | 'bottle') => void;
  onSpawnCurve: (style: 'handle' | 'rope' | 'tentacle') => void;
  onSpawnPrimitive: (type: PrimitiveType) => void;
}

export function AssetBrowserShelf(props: AssetBrowserShelfProps) {
  const [tab, setTab] = useState<AssetTab>('parts');

  const btnCls =
    'h-12 sm:h-11 px-3 rounded-lg border flex flex-col items-center justify-center shrink-0 cursor-pointer whitespace-nowrap transition-all studio-btn-hover active:scale-[0.98]';
  const btnStyle = {
    backgroundColor: 'var(--bg-elevated)',
    borderColor: 'var(--border-hairline)',
    color: 'var(--text-primary)',
  };

  return (
    <div
      className="shrink-0 border-t flex flex-col z-20"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div
        className="h-8 sm:h-7 px-2.5 flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--bg-input)' }}
      >
        <button
          type="button"
          onClick={props.onToggle}
          className="h-full pr-2 flex items-center gap-1.5 text-[11px] sm:text-[10px] font-semibold cursor-pointer shrink-0"
          style={{ color: 'var(--text-secondary)' }}
        >
          {props.expanded ? <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> : <ChevronUp className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
          <Package className="w-3.5 h-3.5 sm:w-3 sm:h-3" style={{ color: 'var(--accent)' }} />
          <span>Asset Browser</span>
        </button>

        {props.expanded && (
          <div className="flex items-center gap-0.5 overflow-x-auto studio-scroll">
            {([
              { id: 'parts', label: 'Parts' },
              { id: 'vessels', label: 'Lathe' },
              { id: 'curves', label: 'Curves' },
              { id: 'primitives', label: 'Primitives' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-6 sm:h-5 px-2 rounded-md text-[10px] sm:text-[9px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  tab === t.id ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: tab === t.id ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === t.id ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {props.expanded && (
        <div
          className="h-[68px] sm:h-[62px] px-2.5 py-1.5 flex items-center gap-2 overflow-x-auto studio-scroll border-t"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {tab === 'parts' && (
            <>
              <button type="button" onClick={props.onSpawnArchLid} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Curved Arch</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Parametric vault</span>
              </button>
              <button type="button" onClick={props.onSpawnPlankWall} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Plank Wall</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Beveled rows</span>
              </button>
              <button type="button" onClick={() => props.onSpawnBand('iron')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Iron Band</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>+ Rivets</span>
              </button>
              <button type="button" onClick={() => props.onSpawnBand('leather')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Leather Strap</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Stitched</span>
              </button>
              <button type="button" onClick={() => props.onSpawnBand('brass')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Brass Trim</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>+ Studs</span>
              </button>
            </>
          )}
          {tab === 'vessels' && (
            <>
              <button type="button" onClick={() => props.onSpawnLathe('goblet')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Goblet Profile</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Lathe</span>
              </button>
              <button type="button" onClick={() => props.onSpawnLathe('vase')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Vase Profile</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Lathe</span>
              </button>
              <button type="button" onClick={() => props.onSpawnLathe('bottle')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Bottle Profile</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Glass lathe</span>
              </button>
            </>
          )}
          {tab === 'curves' && (
            <>
              <button type="button" onClick={() => props.onSpawnCurve('handle')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Handle Arc</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Curve tube</span>
              </button>
              <button type="button" onClick={() => props.onSpawnCurve('rope')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Rope Coil</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Swirl tube</span>
              </button>
              <button type="button" onClick={() => props.onSpawnCurve('tentacle')} className={btnCls} style={btnStyle}>
                <span className="text-[10px] font-semibold">Spiral Curl</span>
                <span className="text-[8px]" style={{ color: 'var(--text-muted)' }}>Organic arc</span>
              </button>
            </>
          )}
          {tab === 'primitives' && (
            <>
              {(['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'wedge'] as PrimitiveType[]).map((pr) => (
                <button key={pr} type="button" onClick={() => props.onSpawnPrimitive(pr)} className={btnCls} style={btnStyle}>
                  <span className="text-[10px] font-semibold capitalize">{pr}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
