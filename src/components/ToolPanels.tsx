import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Camera,
  Check,
  Circle,
  Cone,
  Copy,
  Cylinder,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FolderPlus,
  Hammer,
  Hexagon,
  Link2,
  Move,
  Pill,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Scale,
  Square,
  Sun,
  Torus,
  Trash2,
  Triangle,
  Upload,
} from 'lucide-react';
import {
  countGeometryTriangles,
  countGeometryVertices,
  ROBLOX_MESH_TRIANGLE_LIMIT,
} from '../lib/geometryOps';
import { LIGHTING_PRESETS } from '../lib/lightingPresets';
import { PWAInstallButton } from './PWAInstallButton';
import type {
  BooleanOp,
  CameraPreset,
  CollisionPreviewMode,
  DockSection,
  EnvironmentPreset,
  LayoutId,
  LightingPresetId,
  LightType,
  MatcapId,
  MeasureResult,
  MeshModifier,
  ModifierItem,
  NormalShadingMode,
  OriginTarget,
  PrimitiveType,
  ProceduralMaterialPreset,
  QualityTier,
  SceneObject,
  SceneStats,
  SculptBrush,
  ShadingMode,
  StackModifierType,
  StampAlpha,
  StudioSettings,
  ThemeId,
  TransformMode,
} from '../types';

export interface ToolPanelsProps {
  section: DockSection;
  objects: SceneObject[];
  selectedObject: SceneObject | null;
  transformMode: TransformMode;
  sculptBrush: SculptBrush;
  cursorPos: [number, number, number];
  measureResult: MeasureResult;
  chestLidAngle: number;
  hasChest: boolean;
  settings: StudioSettings;
  stats: SceneStats;
  onSelectObject: (id: string | null) => void;
  onToggleVisibility: (id: string) => void;
  onAddPrimitive: (type: PrimitiveType, sculptReady?: boolean) => void;
  onAddLight: (type: LightType) => void;
  onAddGroup: () => void;
  onTransformModeChange: (mode: TransformMode) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>) => void;
  onUpdateMaterial: (id: string, patch: Partial<SceneObject['material']>) => void;
  onDuplicate: () => void;
  onDuplicateLinked: () => void;
  onMirrorX: () => void;
  onSnapGround: () => void;
  onSetOrigin: (target: OriginTarget) => void;
  onDelete: () => void;
  onClearScene: () => void;
  onSculptBrushChange: (brush: SculptBrush) => void;
  onInvertMask: () => void;
  onClearMask: () => void;
  onApplyModifier: (modifier: MeshModifier) => void;
  onAddStackModifier: (type: StackModifierType) => void;
  onUpdateStackModifier: (modId: string, patch: Partial<ModifierItem>) => void;
  onMoveStackModifier: (modId: string, dir: -1 | 1) => void;
  onRemoveStackModifier: (modId: string) => void;
  onApplyAllStackModifiers: () => void;
  onBooleanOp: (cutterId: string, op: BooleanOp) => void;
  onEnterPaintMode: () => void;
  onChestLidAngleChange: (angle: number) => void;
  onSelectLightingPreset: (id: LightingPresetId) => void;
  onSpawnArchLid: (width: number, depth: number, thickness: number) => void;
  onSpawnPlankWall: (width: number, height: number, rows: number) => void;
  onSpawnLathe: (style: 'goblet' | 'vase' | 'bottle') => void;
  onSpawnBand: (style: 'iron' | 'leather' | 'brass', radius: number, width: number, rivets: number) => void;
  onSpawnCurve: (style: 'handle' | 'rope' | 'tentacle', radius: number, curl: number) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onUpdateCursor: (pos: [number, number, number]) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onExportGLB: () => void;
  onExportOBJ: () => void;
  onExportBlenderPy: () => void;
  onCapturePNG: () => void;
  onCaptureTurntable: () => void;
  onImportFile: (file: File) => void;
}

const PRIMITIVES: Array<{ type: PrimitiveType; label: string; Icon: typeof Box }> = [
  { type: 'box', label: 'Cube', Icon: Box },
  { type: 'sphere', label: 'Sphere', Icon: Circle },
  { type: 'cylinder', label: 'Cyl', Icon: Cylinder },
  { type: 'cone', label: 'Cone', Icon: Cone },
  { type: 'torus', label: 'Torus', Icon: Torus },
  { type: 'capsule', label: 'Capsule', Icon: Pill },
  { type: 'icosahedron', label: 'Rock', Icon: Hexagon },
  { type: 'wedge', label: 'Wedge', Icon: Triangle },
  { type: 'slab', label: 'Slab', Icon: Square },
];

const BRUSHES: Array<{ id: SculptBrush; label: string }> = [
  { id: 'draw', label: 'Draw' },
  { id: 'carve', label: 'Carve' },
  { id: 'smooth', label: 'Smooth' },
  { id: 'grab', label: 'Grab' },
  { id: 'flatten', label: 'Flatten' },
  { id: 'pinch', label: 'Pinch' },
  { id: 'crease', label: 'Crease' },
  { id: 'inflate', label: 'Inflate' },
  { id: 'clayStrips', label: 'Clay Strip' },
  { id: 'snakeHook', label: 'Snake Hook' },
  { id: 'mask', label: 'Mask' },
];

const MAT_PRESETS: Array<{ id: ProceduralMaterialPreset; label: string }> = [
  { id: 'none', label: 'Flat' },
  { id: 'wood', label: 'Wood' },
  { id: 'iron', label: 'Iron' },
  { id: 'brass', label: 'Brass' },
  { id: 'gold', label: 'Gold' },
  { id: 'leather', label: 'Leather' },
  { id: 'stone', label: 'Stone' },
];

const MATCAPS: Array<{ id: MatcapId; label: string; swatch: string }> = [
  { id: 'none', label: 'Off', swatch: '#666' },
  { id: 'gold', label: 'Gold', swatch: 'radial-gradient(circle at 35% 30%, #fff6cc, #e5b23a, #4d3209)' },
  { id: 'clay', label: 'Clay', swatch: 'radial-gradient(circle at 35% 30%, #f1ccb4, #b86847, #3e1b0d)' },
  { id: 'steel', label: 'Steel', swatch: 'radial-gradient(circle at 35% 30%, #f0f4f8, #8d99a8, #242b33)' },
  { id: 'chrome', label: 'Chrome', swatch: 'radial-gradient(circle at 35% 30%, #fff, #9cb4cc, #141d28)' },
  { id: 'terracotta', label: 'Terra', swatch: 'radial-gradient(circle at 35% 30%, #f4b49a, #c95c3c, #4a190d)' },
  { id: 'emerald', label: 'Jade', swatch: 'radial-gradient(circle at 35% 30%, #c4ffe4, #2cb67d, #0a3b29)' },
];

const SWATCHES = ['#6b3e24', '#464a52', '#c99b44', '#efc247', '#9c4e36', '#c4835f', '#7c8696', '#2d6a4f', '#2563eb', '#dc2626', '#f2f4f7'];

function btnStyle(active: boolean) {
  return active
    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }
    : { backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', borderColor: 'var(--border-hairline)' };
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--text-muted)' }}>
      {children}
    </p>
  );
}

function CompactSlider({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {step < 0.01 ? value.toFixed(4) : step < 0.1 ? value.toFixed(2) : Math.round(value * 10) / 10}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </label>
  );
}

function Vec3Row({
  label,
  value,
  step = 0.05,
  onChange,
}: {
  label: string;
  value: [number, number, number];
  step?: number;
  onChange: (v: [number, number, number]) => void;
}) {
  const axes: Array<{ label: string; color: string; idx: 0 | 1 | 2 }> = [
    { label: 'X', color: '#ef6b6b', idx: 0 },
    { label: 'Y', color: '#7ec850', idx: 1 },
    { label: 'Z', color: '#58a6ff', idx: 2 },
  ];
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <div className="grid grid-cols-3 gap-1">
        {axes.map(({ label: al, color, idx }) => (
          <label
            key={al}
            className="flex items-center h-6 px-1 rounded border gap-0.5"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
          >
            <span className="text-[9px] font-bold shrink-0" style={{ color }}>{al}</span>
            <input
              type="number"
              step={step}
              value={value[idx]}
              onChange={(e) => {
                const next: [number, number, number] = [...value];
                next[idx] = Number(e.target.value) || 0;
                onChange(next);
              }}
              className="w-full min-w-0 bg-transparent text-[10px] font-mono tabular-nums focus:outline-none text-right"
              style={{ color: 'var(--text-primary)' }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function fileToDataUrl(file: File, cb: (url: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') cb(reader.result);
  };
  reader.readAsDataURL(file);
}

export function ToolPanels(props: ToolPanelsProps) {
  const { section, objects, selectedObject, transformMode, sculptBrush, settings, stats } = props;
  const [boolCutterId, setBoolCutterId] = useState<string>('');
  const [addModType, setAddModType] = useState<StackModifierType>('bevel');
  const [lidW, setLidW] = useState(2.0);
  const [lidD, setLidD] = useState(1.4);
  const [lidT, setLidT] = useState(0.09);
  const [wallW, setWallW] = useState(2.1);
  const [wallH, setWallH] = useState(1.0);
  const [wallRows, setWallRows] = useState(4);
  const [bandStyle, setBandStyle] = useState<'iron' | 'leather' | 'brass'>('iron');
  const [bandRadius, setBandRadius] = useState(0.72);
  const [bandRivets, setBandRivets] = useState(9);
  const [curveStyle, setCurveStyle] = useState<'handle' | 'rope' | 'tentacle'>('rope');
  const [curveCurl, setCurveCurl] = useState(1.0);

  const meshTargets = objects.filter((o) => o.kind !== 'group' && o.kind !== 'light' && o.id !== selectedObject?.id);
  const effectiveCutterId = meshTargets.some((m) => m.id === boolCutterId) ? boolCutterId : meshTargets[0]?.id || '';

  /* ---------- ADD / PRESETS / LIGHTS ---------- */
  if (section === 'create') {
    return (
      <div className="flex flex-col gap-2.5">
        <div>
          <SectionLabel>Primitives</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {PRIMITIVES.map(({ type, label, Icon }) => (
              <button
                key={type}
                type="button"
                onClick={() => props.onAddPrimitive(type, false)}
                className="h-9 px-1 flex flex-col items-center justify-center gap-0.5 rounded border text-[10px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <Icon className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Lights & Organization</SectionLabel>
          <div className="grid grid-cols-2 gap-1 mb-1">
            {(['point', 'spot', 'sun', 'area'] as LightType[]).map((lt) => (
              <button
                key={lt}
                type="button"
                onClick={() => props.onAddLight(lt)}
                className="h-6 px-1.5 rounded border flex items-center justify-center gap-1 text-[10px] font-medium capitalize cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <Sun className="w-2.5 h-2.5" style={{ color: '#ffd670' }} />
                {lt} Light
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={props.onAddGroup}
            className="w-full h-7 px-2 rounded border flex items-center justify-center gap-1.5 text-[10px] font-medium cursor-pointer studio-btn-hover"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <FolderPlus className="w-3 h-3" style={{ color: 'var(--accent)' }} />
            New Collection Group
          </button>
        </div>
      </div>
    );
  }

  /* ---------- SCRATCH BUILDERS ---------- */
  if (section === 'builders') {
    return (
      <div className="flex flex-col gap-2.5">
        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <SectionLabel>1. Curved Arch</SectionLabel>
          <CompactSlider label="Width" value={lidW} min={1.0} max={3.5} step={0.1} onChange={setLidW} />
          <CompactSlider label="Depth" value={lidD} min={0.8} max={2.4} step={0.1} onChange={setLidD} />
          <CompactSlider label="Thickness" value={lidT} min={0.04} max={0.22} step={0.01} onChange={setLidT} />
          <button
            type="button"
            onClick={() => props.onSpawnArchLid(lidW, lidD, lidT)}
            className="h-6 rounded flex items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Hammer className="w-2.5 h-2.5" /> Spawn Arch
          </button>
        </div>

        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <SectionLabel>2. Beveled Plank Wall</SectionLabel>
          <CompactSlider label="Width" value={wallW} min={1.0} max={3.6} step={0.1} onChange={setWallW} />
          <CompactSlider label="Height" value={wallH} min={0.5} max={2.4} step={0.1} onChange={setWallH} />
          <CompactSlider label="Rows" value={wallRows} min={2} max={8} step={1} onChange={setWallRows} />
          <button
            type="button"
            onClick={() => props.onSpawnPlankWall(wallW, wallH, wallRows)}
            className="h-6 rounded border text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Spawn Plank Wall
          </button>
        </div>

        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <SectionLabel>3. Lathe Vessel</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {(['goblet', 'vase', 'bottle'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => props.onSpawnLathe(st)}
                className="h-6 rounded border text-[10px] font-medium capitalize cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <SectionLabel>4. Riveted Band / Strap</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {(['iron', 'leather', 'brass'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setBandStyle(st)}
                className="h-5 rounded border text-[9px] font-medium capitalize cursor-pointer"
                style={btnStyle(bandStyle === st)}
              >
                {st}
              </button>
            ))}
          </div>
          <CompactSlider label="Band Radius" value={bandRadius} min={0.35} max={1.4} step={0.02} onChange={setBandRadius} />
          <CompactSlider label="Rivets" value={bandRivets} min={3} max={16} step={1} onChange={setBandRivets} />
          <button
            type="button"
            onClick={() => props.onSpawnBand(bandStyle, bandRadius, 0.16, bandRivets)}
            className="h-6 rounded border text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Spawn {bandStyle} Band
          </button>
        </div>

        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <SectionLabel>5. Curve Tube Builder</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {([
              { id: 'handle', label: 'Arc' },
              { id: 'rope', label: 'Coil' },
              { id: 'tentacle', label: 'Spiral' },
            ] as const).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setCurveStyle(st.id)}
                className="h-5 rounded border text-[9px] font-medium cursor-pointer"
                style={btnStyle(curveStyle === st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>
          <CompactSlider label="Curl" value={curveCurl} min={0.3} max={2.0} step={0.1} onChange={setCurveCurl} />
          <button
            type="button"
            onClick={() => props.onSpawnCurve(curveStyle, 0.045, curveCurl)}
            className="h-6 rounded border text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Spawn Curve Tube
          </button>
        </div>
      </div>
    );
  }

  /* ---------- OBJECT & TRANSFORM ---------- */
  if (section === 'transform' || section === 'scene') {
    const groups = objects.filter((o) => o.kind === 'group' && o.id !== selectedObject?.id);
    return (
      <div className="flex flex-col gap-2.5">
        {props.hasChest && (
          <div
            className="p-2 rounded border flex flex-col gap-1.5"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
          >
            <SectionLabel>Hinge Control</SectionLabel>
            <CompactSlider
              label="Lid Open Angle"
              value={Math.round(Math.abs(props.chestLidAngle))}
              min={0}
              max={105}
              step={1}
              suffix="°"
              onChange={(deg) => props.onChestLidAngleChange(-deg)}
            />
          </div>
        )}

        {!selectedObject ? (
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Select an object in the 3D view or Outliner to edit transforms.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold truncate">{selectedObject.name}</span>
              <span className="font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {selectedObject.kind === 'group'
                  ? 'Group'
                  : selectedObject.kind === 'light'
                    ? 'Light'
                    : `${countGeometryTriangles(selectedObject.geometry)} tris`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {([
                { id: 'translate', label: 'Move', Icon: Move },
                { id: 'rotate', label: 'Rotate', Icon: RotateCw },
                { id: 'scale', label: 'Scale', Icon: Scale },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.onTransformModeChange(id)}
                  className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer"
                  style={btnStyle(transformMode === id)}
                >
                  <Icon className="w-2.5 h-2.5" />
                  {label}
                </button>
              ))}
            </div>

            <Vec3Row
              label="Location"
              value={selectedObject.position}
              step={0.05}
              onChange={(position) => props.onUpdateObject(selectedObject.id, { position })}
            />
            <Vec3Row
              label="Rotation (°)"
              value={selectedObject.rotation}
              step={2}
              onChange={(rotation) => props.onUpdateObject(selectedObject.id, { rotation })}
            />
            <Vec3Row
              label="Scale"
              value={selectedObject.scale}
              step={0.05}
              onChange={(scale) => props.onUpdateObject(selectedObject.id, { scale })}
            />

            {/* Selected Light Object Inspector */}
            {selectedObject.kind === 'light' && selectedObject.light && (
              <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <SectionLabel>Light Properties</SectionLabel>
                <div className="flex items-center justify-between text-[10px]">
                  <span style={{ color: 'var(--text-secondary)' }}>Color</span>
                  <input
                    type="color"
                    value={selectedObject.light.color}
                    onChange={(e) =>
                      props.onUpdateObject(selectedObject.id, {
                        light: { ...selectedObject.light!, color: e.target.value },
                      })
                    }
                    className="w-8 h-5 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
                <CompactSlider
                  label="Intensity"
                  value={selectedObject.light.intensity}
                  min={0}
                  max={10}
                  step={0.1}
                  onChange={(intensity) =>
                    props.onUpdateObject(selectedObject.id, {
                      light: { ...selectedObject.light!, intensity },
                    })
                  }
                />
              </div>
            )}

            {/* Parent / Group assignment */}
            <label className="flex flex-col gap-0.5 pt-1">
              <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>Parent / Group</span>
              <select
                value={selectedObject.parentId || ''}
                onChange={(e) => props.onUpdateObject(selectedObject.id, { parentId: e.target.value || null })}
                className="h-6 px-1.5 rounded border text-[10px] focus:outline-none"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <option value="">Scene Root</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </label>

            {/* Set Origin Menu */}
            {selectedObject.kind !== 'group' && selectedObject.kind !== 'light' && (
              <div className="pt-1.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <SectionLabel>Set Origin</SectionLabel>
                <div className="grid grid-cols-4 gap-1">
                  {(['center', 'bottom', 'cursor', 'world'] as OriginTarget[]).map((ot) => (
                    <button
                      key={ot}
                      type="button"
                      onClick={() => props.onSetOrigin(ot)}
                      className="h-5 rounded border text-[9px] font-medium capitalize cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    >
                      {ot}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 pt-1.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={props.onDuplicate}
                className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <Copy className="w-2.5 h-2.5" /> Duplicate
              </button>
              <button
                type="button"
                onClick={props.onDuplicateLinked}
                className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <Link2 className="w-2.5 h-2.5" /> Linked Dup
              </button>
              <button
                type="button"
                onClick={props.onMirrorX}
                className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <FlipHorizontal2 className="w-2.5 h-2.5" /> Mirror X
              </button>
              <button
                type="button"
                onClick={props.onSnapGround}
                className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                Ground Y=0
              </button>
            </div>

            <button
              type="button"
              onClick={props.onDelete}
              className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              <Trash2 className="w-2.5 h-2.5" /> Delete Selected
            </button>
          </>
        )}

        {/* Dimensions & 3D Cursor readout */}
        <div className="pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between text-[10px]">
            <span style={{ color: 'var(--text-muted)' }}>Bounds (W×H×D)</span>
            <span className="font-mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {stats.size[0].toFixed(2)}×{stats.size[1].toFixed(2)}×{stats.size[2].toFixed(2)}m
            </span>
          </div>
          <Vec3Row label="3D Cursor" value={props.cursorPos} step={0.1} onChange={props.onUpdateCursor} />
        </div>
      </div>
    );
  }

  /* ---------- MODELING, MODIFIERS, KNIFE & BOOLEANS ---------- */
  if (section === 'edit') {
    const mods: Array<{ id: MeshModifier; label: string }> = [
      { id: 'extrude', label: 'Extrude' },
      { id: 'inset', label: 'Inset' },
      { id: 'bevel', label: 'Bevel' },
      { id: 'array', label: 'Array' },
      { id: 'mirror', label: 'Mirror' },
      { id: 'solidify', label: 'Solidify' },
      { id: 'subdivide', label: 'Subdivide' },
      { id: 'smooth', label: 'Smooth' },
      { id: 'taper', label: 'Taper' },
      { id: 'twist', label: 'Twist' },
      { id: 'bend', label: 'Bend' },
      { id: 'knifeSlice', label: 'Knife Slice' },
      { id: 'loopCut', label: 'Loop Cut' },
      { id: 'weld', label: 'Weld Verts' },
      { id: 'recalcNormals', label: 'Normals' },
    ];
    const stackTypes: StackModifierType[] = [
      'bevel',
      'solidify',
      'mirror',
      'array',
      'subdivide',
      'taper',
      'twist',
      'bend',
      'smooth',
    ];
    const isEditableMesh = Boolean(selectedObject && selectedObject.kind !== 'group' && selectedObject.kind !== 'light');
    const stack = selectedObject?.modifiers || [];

    return (
      <div className="flex flex-col gap-2.5">
        {/* Non-Destructive Modifier Stack */}
        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between">
            <SectionLabel>Modifier Stack (Live)</SectionLabel>
            {stack.length > 0 && isEditableMesh && (
              <button
                type="button"
                onClick={props.onApplyAllStackModifiers}
                className="h-4 px-1.5 rounded text-[9px] font-semibold flex items-center gap-0.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Check className="w-2.5 h-2.5" /> Apply All
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <select
              value={addModType}
              onChange={(e) => setAddModType(e.target.value as StackModifierType)}
              className="flex-1 min-w-0 h-6 px-1.5 rounded border text-[10px] capitalize focus:outline-none"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              {stackTypes.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!isEditableMesh}
              onClick={() => props.onAddStackModifier(addModType)}
              className="h-6 px-2 rounded border flex items-center gap-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-35"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <Plus className="w-2.5 h-2.5" /> Add
            </button>
          </div>

          {stack.length === 0 ? (
            <p className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
              {isEditableMesh ? 'Add modifiers to tweak non-destructively.' : 'Select a mesh to stack modifiers.'}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {stack.map((mod, idx) => (
                <div
                  key={mod.id}
                  className="p-1.5 rounded border flex flex-col gap-1"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: mod.enabled ? 'var(--border-strong)' : 'var(--border-hairline)',
                    opacity: mod.enabled ? 1 : 0.6,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold capitalize">{mod.type}</span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        title={mod.enabled ? 'Disable' : 'Enable'}
                        onClick={() => props.onUpdateStackModifier(mod.id, { enabled: !mod.enabled })}
                        className="w-4 h-4 flex items-center justify-center rounded cursor-pointer"
                        style={{ color: mod.enabled ? 'var(--accent)' : 'var(--text-muted)' }}
                      >
                        {mod.enabled ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
                      </button>
                      <button
                        type="button"
                        title="Move Up"
                        disabled={idx === 0}
                        onClick={() => props.onMoveStackModifier(mod.id, -1)}
                        className="w-4 h-4 flex items-center justify-center rounded cursor-pointer disabled:opacity-30"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ArrowUp className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        title="Move Down"
                        disabled={idx === stack.length - 1}
                        onClick={() => props.onMoveStackModifier(mod.id, 1)}
                        className="w-4 h-4 flex items-center justify-center rounded cursor-pointer disabled:opacity-30"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ArrowDown className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        title="Remove"
                        onClick={() => props.onRemoveStackModifier(mod.id)}
                        className="w-4 h-4 flex items-center justify-center rounded cursor-pointer"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  {mod.type !== 'subdivide' && (
                    <CompactSlider
                      label={mod.type === 'twist' ? 'Angle' : mod.type === 'solidify' ? 'Thickness' : mod.type === 'array' ? 'Spacing' : 'Amount'}
                      value={mod.amount}
                      min={
                        mod.type === 'twist'
                          ? -120
                          : mod.type === 'bend'
                            ? -1.0
                            : mod.type === 'taper'
                              ? -0.8
                              : mod.type === 'solidify'
                                ? 0.02
                                : 0.05
                      }
                      max={mod.type === 'twist' ? 120 : mod.type === 'array' ? 2.5 : 1.0}
                      step={mod.type === 'twist' ? 2 : 0.02}
                      onChange={(amount) => props.onUpdateStackModifier(mod.id, { amount })}
                    />
                  )}
                  {(mod.type === 'array' || mod.type === 'mirror') && (
                    <div className="flex items-center gap-1">
                      {(['x', 'y', 'z'] as const).map((ax) => (
                        <button
                          key={ax}
                          type="button"
                          onClick={() => props.onUpdateStackModifier(mod.id, { axis: ax })}
                          className="h-4 px-1.5 rounded border text-[8px] font-bold uppercase cursor-pointer"
                          style={btnStyle((mod.axis || 'x') === ax)}
                        >
                          {ax}
                        </button>
                      ))}
                      {mod.type === 'array' && (
                        <div className="flex items-center gap-1 ml-auto text-[9px]">
                          <span style={{ color: 'var(--text-muted)' }}>Cnt</span>
                          <input
                            type="number"
                            min={2}
                            max={8}
                            value={mod.count || 3}
                            onChange={(e) => props.onUpdateStackModifier(mod.id, { count: Math.max(2, Math.min(8, Number(e.target.value) || 2)) })}
                            className="w-8 h-4 px-1 rounded border text-right font-mono text-[9px]"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <SectionLabel>Edit Mode Options</SectionLabel>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ proportionalEdit: !settings.proportionalEdit })}
              className="h-6 rounded border text-[10px] font-medium cursor-pointer"
              style={btnStyle(settings.proportionalEdit)}
            >
              Proportional
            </button>
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ snapToGrid: !settings.snapToGrid })}
              className="h-6 rounded border text-[10px] font-medium cursor-pointer"
              style={btnStyle(settings.snapToGrid)}
            >
              Grid Snap
            </button>
          </div>
          {settings.proportionalEdit && (
            <CompactSlider
              label="Falloff Radius"
              value={settings.proportionalRadius}
              min={0.15}
              max={1.8}
              step={0.05}
              onChange={(proportionalRadius) => props.onUpdateSettings({ proportionalRadius })}
            />
          )}
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Mesh Modifiers & Cuts</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {mods.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={!selectedObject || selectedObject.kind === 'group' || selectedObject.kind === 'light'}
                onClick={() => props.onApplyModifier(m.id)}
                className="h-6 px-1 rounded border text-[9px] font-medium cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Boolean CSG</SectionLabel>
          <select
            value={effectiveCutterId}
            onChange={(e) => setBoolCutterId(e.target.value)}
            className="h-6 px-1.5 rounded border text-[10px] focus:outline-none"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            {meshTargets.length === 0 ? (
              <option value="">Need 2nd mesh</option>
            ) : (
              meshTargets.map((m) => <option key={m.id} value={m.id}>With: {m.name}</option>)
            )}
          </select>
          <div className="grid grid-cols-3 gap-1">
            {(['union', 'subtract', 'intersect'] as BooleanOp[]).map((op) => (
              <button
                key={op}
                type="button"
                disabled={!effectiveCutterId || !selectedObject || selectedObject.kind !== 'mesh'}
                onClick={() => props.onBooleanOp(effectiveCutterId, op)}
                className="h-6 rounded border text-[10px] font-medium capitalize cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                {op === 'union' ? 'Join' : op === 'subtract' ? 'Cut' : 'Intersect'}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- SCULPTING, MASKING, ALPHAS, REMESH & PAINT ---------- */
  if (section === 'sculpt') {
    return (
      <div className="flex flex-col gap-2.5">
        <div>
          <SectionLabel>Sculpt Brushes (10 + Mask)</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {BRUSHES.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => props.onSculptBrushChange(b.id)}
                className="h-6 px-1 rounded border text-[9px] font-medium cursor-pointer truncate"
                style={btnStyle(sculptBrush === b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <CompactSlider
            label="Brush Radius"
            value={settings.brushRadius}
            min={0.08}
            max={1.4}
            step={0.02}
            onChange={(brushRadius) => props.onUpdateSettings({ brushRadius })}
          />
          <CompactSlider
            label="Strength"
            value={settings.brushStrength}
            min={0.05}
            max={1.0}
            step={0.05}
            onChange={(brushStrength) => props.onUpdateSettings({ brushStrength })}
          />
          <CompactSlider
            label="Hardness"
            value={settings.brushHardness}
            min={0.05}
            max={1.0}
            step={0.05}
            onChange={(brushHardness) => props.onUpdateSettings({ brushHardness })}
          />
          <CompactSlider
            label="Surface Noise"
            value={settings.sculptNoise}
            min={0}
            max={1.0}
            step={0.05}
            onChange={(sculptNoise) => props.onUpdateSettings({ sculptNoise })}
          />
        </div>

        <div>
          <SectionLabel>Stamp Alpha</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            {(['radial', 'ridge', 'square', 'cracked', 'pore', 'none'] as StampAlpha[]).map((al) => (
              <button
                key={al}
                type="button"
                onClick={() => props.onUpdateSettings({ stampAlpha: al })}
                className="h-5 rounded border text-[9px] capitalize cursor-pointer"
                style={btnStyle(settings.stampAlpha === al)}
              >
                {al}
              </button>
            ))}
          </div>
        </div>

        <div>
          <SectionLabel>Symmetry Axes</SectionLabel>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ symmetryX: !settings.symmetryX })}
              className="h-5 rounded border text-[10px] font-bold cursor-pointer"
              style={btnStyle(settings.symmetryX)}
            >
              X
            </button>
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ symmetryY: !settings.symmetryY })}
              className="h-5 rounded border text-[10px] font-bold cursor-pointer"
              style={btnStyle(settings.symmetryY)}
            >
              Y
            </button>
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ symmetryZ: !settings.symmetryZ })}
              className="h-5 rounded border text-[10px] font-bold cursor-pointer"
              style={btnStyle(settings.symmetryZ)}
            >
              Z
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={props.onInvertMask}
            className="h-5 rounded border text-[9px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Invert Mask
          </button>
          <button
            type="button"
            onClick={props.onClearMask}
            className="h-5 rounded border text-[9px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Clear Mask
          </button>
        </div>

        <div className="pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Auto-Remesh Detail</SectionLabel>
          <CompactSlider
            label="Target Tris"
            value={settings.remeshTargetTris}
            min={400}
            max={16000}
            step={400}
            onChange={(remeshTargetTris) => props.onUpdateSettings({ remeshTargetTris })}
          />
          <button
            type="button"
            onClick={() => props.onApplyModifier('remesh')}
            className="h-6 rounded border text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
          >
            Remesh Selected Mesh
          </button>
        </div>

        <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between">
            <SectionLabel>Texture Paint</SectionLabel>
            <button
              type="button"
              onClick={props.onEnterPaintMode}
              className="h-5 px-2 rounded text-[9px] font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--tool-active)', color: '#fff' }}
            >
              Paint Mode
            </button>
          </div>
          <div className="flex flex-wrap gap-1 items-center">
            {SWATCHES.slice(0, 7).map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => props.onUpdateSettings({ paintColor: hex, paintErase: false })}
                className="w-4 h-4 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: hex,
                  borderColor: settings.paintColor === hex && !settings.paintErase ? '#fff' : 'rgba(0,0,0,0.4)',
                }}
              />
            ))}
            <input
              type="color"
              value={settings.paintColor}
              onChange={(e) => props.onUpdateSettings({ paintColor: e.target.value, paintErase: false })}
              className="w-5 h-5 bg-transparent border-0 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => props.onUpdateSettings({ paintErase: !settings.paintErase })}
              className="h-5 px-1.5 rounded border text-[9px] cursor-pointer ml-auto"
              style={btnStyle(settings.paintErase)}
            >
              Erase
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- MATERIALS, PBR, WEATHERING, CUSTOM PNG & MATCAPS ---------- */
  if (section === 'material') {
    const mat = selectedObject?.material;
    return (
      <div className="flex flex-col gap-2.5">
        {!selectedObject || !mat || selectedObject.kind === 'group' || selectedObject.kind === 'light' ? (
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Select a 3D mesh to edit its material & textures.
          </p>
        ) : (
          <>
            <div>
              <SectionLabel>Procedural Surface</SectionLabel>
              <div className="grid grid-cols-4 gap-1">
                {MAT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => props.onUpdateMaterial(selectedObject.id, { preset: p.id })}
                    className="h-5 rounded border text-[9px] font-medium cursor-pointer"
                    style={btnStyle((mat.preset || 'none') === p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1 items-center">
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => props.onUpdateMaterial(selectedObject.id, { color: hex, paintedAlbedoUrl: null })}
                  className="w-4 h-4 rounded-sm border cursor-pointer"
                  style={{
                    backgroundColor: hex,
                    borderColor: mat.color.toLowerCase() === hex.toLowerCase() ? '#fff' : 'rgba(0,0,0,0.4)',
                  }}
                />
              ))}
              <input
                type="color"
                value={mat.color}
                onChange={(e) => props.onUpdateMaterial(selectedObject.id, { color: e.target.value })}
                className="w-5 h-5 border-0 bg-transparent cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <CompactSlider label="Roughness" value={mat.roughness} min={0} max={1} step={0.02} onChange={(roughness) => props.onUpdateMaterial(selectedObject.id, { roughness })} />
              <CompactSlider label="Metalness" value={mat.metalness} min={0} max={1} step={0.02} onChange={(metalness) => props.onUpdateMaterial(selectedObject.id, { metalness })} />
              <CompactSlider label="Env Reflection" value={mat.envIntensity ?? settings.render.envMapIntensity} min={0} max={1.8} step={0.04} onChange={(envIntensity) => props.onUpdateMaterial(selectedObject.id, { envIntensity })} />
              <CompactSlider label="Rust" value={mat.rust || 0} min={0} max={1} step={0.02} onChange={(rust) => props.onUpdateMaterial(selectedObject.id, { rust })} />
              <CompactSlider label="Patina (Verdigris)" value={mat.patina || 0} min={0} max={1} step={0.02} onChange={(patina) => props.onUpdateMaterial(selectedObject.id, { patina })} />
              <CompactSlider label="Edge Wear" value={mat.edgeWear || 0} min={0} max={1} step={0.02} onChange={(edgeWear) => props.onUpdateMaterial(selectedObject.id, { edgeWear })} />
              <CompactSlider label="Clearcoat" value={mat.clearcoat || 0} min={0} max={1} step={0.02} onChange={(clearcoat) => props.onUpdateMaterial(selectedObject.id, { clearcoat })} />
              <CompactSlider label="Glass Transmission" value={mat.transmission || 0} min={0} max={1} step={0.02} onChange={(transmission) => props.onUpdateMaterial(selectedObject.id, { transmission })} />
            </div>

            <div className="pt-1.5 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
              <SectionLabel>Normal Shading</SectionLabel>
              <div className="grid grid-cols-3 gap-1">
                {(['smooth', 'flat', 'auto'] as NormalShadingMode[]).map((nm) => (
                  <button
                    key={nm}
                    type="button"
                    onClick={() => props.onUpdateMaterial(selectedObject.id, { normalMode: nm, flatShading: nm === 'flat' })}
                    className="h-5 rounded border text-[9px] font-medium capitalize cursor-pointer"
                    style={btnStyle((mat.normalMode || 'auto') === nm)}
                  >
                    {nm === 'auto' ? 'Auto-Smooth' : nm}
                  </button>
                ))}
              </div>
              {(mat.normalMode || 'auto') === 'auto' && (
                <CompactSlider
                  label="Crease Angle"
                  value={mat.autoSmoothAngle ?? 42}
                  min={15}
                  max={89}
                  step={1}
                  suffix="°"
                  onChange={(autoSmoothAngle) => props.onUpdateMaterial(selectedObject.id, { autoSmoothAngle })}
                />
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>Emissive</span>
              <input
                type="color"
                value={mat.emissive || '#000000'}
                onChange={(e) => props.onUpdateMaterial(selectedObject.id, { emissive: e.target.value })}
                className="w-5 h-5 border-0 bg-transparent cursor-pointer"
              />
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={mat.emissiveIntensity || 0}
                onChange={(e) => props.onUpdateMaterial(selectedObject.id, { emissiveIntensity: Number(e.target.value) })}
                className="studio-slider flex-1"
              />
            </div>

            <div className="pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
              <SectionLabel>Upload Custom PNG Maps</SectionLabel>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { key: 'customAlbedoUrl', label: 'Color' },
                  { key: 'customNormalUrl', label: 'Normal' },
                  { key: 'customRoughnessUrl', label: 'Rough' },
                ] as const).map((m) => (
                  <label
                    key={m.key}
                    className="h-6 rounded border flex items-center justify-center text-[9px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: mat[m.key] ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: mat[m.key] ? 'var(--accent)' : 'var(--border-hairline)',
                      color: mat[m.key] ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) fileToDataUrl(f, (url) => props.onUpdateMaterial(selectedObject.id, { [m.key]: url }));
                      }}
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Matcap Gallery</SectionLabel>
          <div className="grid grid-cols-4 gap-1">
            {MATCAPS.map((mc) => (
              <button
                key={mc.id}
                type="button"
                onClick={() => {
                  props.onUpdateSettings({ globalMatcap: mc.id, shading: mc.id === 'none' ? 'pbr' : 'matcap' });
                  if (selectedObject && selectedObject.kind === 'mesh') {
                    props.onUpdateMaterial(selectedObject.id, { matcap: mc.id });
                  }
                }}
                className="flex flex-col items-center gap-0.5 p-1 rounded border cursor-pointer"
                style={btnStyle(settings.globalMatcap === mc.id)}
              >
                <span className="w-5 h-5 rounded-full" style={{ background: mc.swatch }} />
                <span className="text-[8px] font-medium">{mc.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- LIGHTING, POST-PROCESSING & RENDER CAPTURE ---------- */
  if (section === 'lighting') {
    const { lights, render } = settings;
    const setLight = (patch: Partial<StudioSettings['lights']>) =>
      props.onUpdateSettings({ lights: { ...lights, ...patch } });
    const setRender = (patch: Partial<StudioSettings['render']>) =>
      props.onUpdateSettings({ render: { ...render, ...patch } });

    return (
      <div className="flex flex-col gap-2.5">
        <div>
          <SectionLabel>Studio Lighting Presets (6)</SectionLabel>
          <div className="grid grid-cols-2 gap-1">
            {LIGHTING_PRESETS.map((lp) => (
              <button
                key={lp.id}
                type="button"
                onClick={() => props.onSelectLightingPreset(lp.id)}
                className="p-1.5 rounded border text-left cursor-pointer"
                style={btnStyle(render.lightingPreset === lp.id)}
              >
                <div className="flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full border shrink-0"
                    style={{ backgroundColor: lp.backgroundHex, borderColor: 'rgba(255,255,255,0.35)' }}
                  />
                  <span className="text-[9px] font-semibold truncate">{lp.label}</span>
                </div>
                <div className="text-[8px] truncate opacity-75">{lp.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Environment Skybox</SectionLabel>
          <div className="grid grid-cols-2 gap-1">
            {(['studio', 'vault', 'dusk', 'cyclorama'] as EnvironmentPreset[]).map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setRender({ environment: env })}
                className="h-6 rounded border text-[10px] font-medium capitalize cursor-pointer"
                style={btnStyle(render.environment === env)}
              >
                {env}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Three-Point Lights</SectionLabel>
          {([
            { label: 'Key', ck: 'keyColor', ik: 'keyIntensity' },
            { label: 'Fill', ck: 'fillColor', ik: 'fillIntensity' },
            { label: 'Rim', ck: 'rimColor', ik: 'rimIntensity' },
          ] as const).map((l) => (
            <div key={l.label} className="flex items-center gap-1.5">
              <span className="text-[10px] w-7" style={{ color: 'var(--text-secondary)' }}>{l.label}</span>
              <input
                type="color"
                value={lights[l.ck]}
                onChange={(e) => setLight({ [l.ck]: e.target.value })}
                className="w-5 h-4 border-0 bg-transparent cursor-pointer"
              />
              <input
                type="range"
                min={0}
                max={4.5}
                step={0.05}
                value={lights[l.ik]}
                onChange={(e) => setLight({ [l.ik]: Number(e.target.value) })}
                className="studio-slider flex-1"
              />
            </div>
          ))}
        </div>

        <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Post-Processing & Exposure</SectionLabel>
          <CompactSlider label="ACES Exposure" value={render.exposure} min={0.4} max={2.0} step={0.02} onChange={(exposure) => setRender({ exposure })} />
          <CompactSlider label="Env Reflection" value={render.envMapIntensity} min={0.1} max={1.6} step={0.04} onChange={(envMapIntensity) => setRender({ envMapIntensity })} />
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setRender({ bloomEnabled: !render.bloomEnabled })}
              className="h-5 rounded border text-[9px] font-medium cursor-pointer"
              style={btnStyle(render.bloomEnabled)}
            >
              Bloom Glow
            </button>
            <button
              type="button"
              onClick={() => setRender({ dofEnabled: !render.dofEnabled })}
              className="h-5 rounded border text-[9px] font-medium cursor-pointer"
              style={btnStyle(render.dofEnabled)}
            >
              Depth of Field
            </button>
          </div>
          {render.bloomEnabled && (
            <CompactSlider label="Bloom Strength" value={render.bloomStrength} min={0} max={1.2} step={0.02} onChange={(bloomStrength) => setRender({ bloomStrength })} />
          )}
          {render.dofEnabled && (
            <CompactSlider label="DOF Focus" value={render.dofFocus} min={1.5} max={14} step={0.2} onChange={(dofFocus) => setRender({ dofFocus })} />
          )}
        </div>

        <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Graphics Weight (Device Load)</SectionLabel>
          <div className="grid grid-cols-2 gap-1">
            {([
              { id: 'light' as QualityTier, label: 'Light (Weak Phones)', fps: 30, bloom: false },
              { id: 'balanced' as QualityTier, label: 'Balanced', fps: 60, bloom: false },
              { id: 'heavy' as QualityTier, label: 'Heavy (2K Shadows)', fps: 120, bloom: render.bloomEnabled },
              { id: 'ultra' as QualityTier, label: 'Ultra Heavy', fps: 0, bloom: true },
            ]).map((qt) => (
              <button
                key={qt.id}
                type="button"
                onClick={() =>
                  setRender({
                    qualityTier: qt.id,
                    fpsLimit: qt.fps,
                    bloomEnabled: qt.bloom,
                    dofEnabled: qt.id === 'light' ? false : render.dofEnabled,
                  })
                }
                className="h-6 px-1.5 rounded border text-[9px] font-semibold cursor-pointer truncate"
                style={btnStyle((render.qualityTier ?? 'balanced') === qt.id)}
              >
                {qt.label}
              </button>
            ))}
          </div>
          <SectionLabel>FPS Limit (Performance)</SectionLabel>
          <div className="grid grid-cols-5 gap-1">
            {([
              { value: 30, label: '30' },
              { value: 60, label: '60' },
              { value: 120, label: '120' },
              { value: 144, label: '144' },
              { value: 0, label: 'Max' },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRender({ fpsLimit: opt.value })}
                className="h-6 rounded border text-[9.5px] font-mono font-semibold cursor-pointer"
                style={btnStyle((render.fpsLimit ?? 60) === opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <SectionLabel>Turntable &amp; Render Capture</SectionLabel>
          <button
            type="button"
            onClick={() => setRender({ turntable: !render.turntable })}
            className="h-6 rounded border text-[10px] font-medium cursor-pointer"
            style={btnStyle(render.turntable)}
          >
            {render.turntable ? 'Stop Turntable Spin' : 'Start Turntable Spin'}
          </button>
          <label className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-secondary)' }}>
            <span>Transparent PNG bg</span>
            <input
              type="checkbox"
              checked={render.transparentCapture}
              onChange={(e) => setRender({ transparentCapture: e.target.checked })}
            />
          </label>
          <button
            type="button"
            onClick={props.onCapturePNG}
            className="h-7 rounded flex items-center justify-center gap-1.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Camera className="w-3 h-3" /> Capture High-Res PNG
          </button>
        </div>
      </div>
    );
  }

  /* ---------- EXPORT & ROBLOX CHECK ---------- */
  if (section === 'export') {
    const pct = Math.min(100, Math.round((stats.maxMeshTriangles / ROBLOX_MESH_TRIANGLE_LIMIT) * 100));
    return (
      <div className="flex flex-col gap-2.5">
        <div
          className="p-2 rounded border flex flex-col gap-1.5"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: stats.overRobloxLimit ? 'var(--danger)' : 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold">Roblox Mesh Limit</span>
            <span
              className="font-mono tabular-nums font-semibold"
              style={{ color: stats.overRobloxLimit ? 'var(--danger)' : 'var(--success)' }}
            >
              {stats.maxMeshTriangles.toLocaleString()} / 20k
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-strong)' }}>
            <div
              className="h-full transition-all"
              style={{
                width: `${pct}%`,
                backgroundColor: stats.overRobloxLimit ? 'var(--danger)' : pct > 80 ? 'var(--warning)' : 'var(--success)',
              }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {(['off', 'box', 'hull'] as CollisionPreviewMode[]).map((cm) => (
              <button
                key={cm}
                type="button"
                onClick={() => props.onUpdateSettings({ collisionPreview: cm })}
                className="h-5 rounded border text-[9px] font-medium capitalize cursor-pointer"
                style={btnStyle(settings.collisionPreview === cm)}
              >
                {cm === 'off' ? 'No Coll' : cm === 'box' ? 'Box Hull' : 'Per Mesh'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <SectionLabel>3D Model & Script Export</SectionLabel>
          <button
            type="button"
            disabled={objects.length === 0}
            onClick={props.onExportGLB}
            className="h-7 rounded flex items-center justify-center gap-1.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Download className="w-3 h-3" /> Export .GLB (PBR + Hierarchy)
          </button>
          <button
            type="button"
            disabled={objects.length === 0}
            onClick={props.onExportOBJ}
            className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <Download className="w-3 h-3" /> Export .OBJ
          </button>
          <button
            type="button"
            disabled={objects.length === 0}
            onClick={props.onExportBlenderPy}
            className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <Download className="w-3 h-3" /> Export Blender .PY Script
          </button>
        </div>

        <div className="pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
          <SectionLabel>Render & Turntable</SectionLabel>
          <button
            type="button"
            onClick={props.onCapturePNG}
            className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <Camera className="w-3 h-3" /> High-Res PNG Render
          </button>
          <button
            type="button"
            onClick={props.onCaptureTurntable}
            className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <Film className="w-3 h-3" /> Record Turntable Video
          </button>
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <label
            className="h-7 rounded border flex items-center justify-center gap-1.5 text-[10px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <input
              type="file"
              accept=".glb,.gltf,.obj"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) props.onImportFile(file);
                e.target.value = '';
              }}
            />
            <Upload className="w-3 h-3" /> Import .GLB / .OBJ
          </label>
        </div>

        <div className="text-[9px] font-mono tabular-nums pt-1 flex justify-between" style={{ color: 'var(--text-muted)' }}>
          <span>Objects: {stats.objectCount}</span>
          <span>Verts: {stats.vertexCount.toLocaleString()}</span>
          <span>Tris: {stats.triangleCount.toLocaleString()}</span>
        </div>
      </div>
    );
  }

  /* ---------- SETTINGS / PREFERENCES ---------- */
  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <SectionLabel>Theme</SectionLabel>
        <div className="grid grid-cols-3 gap-1">
          {([
            { id: 'blender-gray', label: 'Blender' },
            { id: 'dark-studio', label: 'Dark' },
            { id: 'light-clean', label: 'Light' },
          ] as Array<{ id: ThemeId; label: string }>).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onUpdateSettings({ theme: t.id })}
              className="h-6 rounded border text-[10px] font-medium cursor-pointer"
              style={btnStyle(settings.theme === t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <SectionLabel>Layout Mode</SectionLabel>
        <div className="flex flex-col gap-1">
          {([
            { id: 'blender-split', label: 'Blender Split (Compact Left + Right)' },
            { id: 'thumb-bar', label: 'Thumb Bar (Touch Bottom Sheet)' },
            { id: 'compact-drawers', label: 'Compact Side Drawers' },
          ] as Array<{ id: LayoutId; label: string }>).map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => props.onUpdateSettings({ layout: l.id })}
              className="h-6 px-2 rounded border text-left text-[10px] font-medium cursor-pointer"
              style={btnStyle(settings.layout === l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <SectionLabel>Viewport Shading</SectionLabel>
        <div className="grid grid-cols-3 gap-1">
          {(['wireframe', 'clay', 'matcap', 'pbr', 'normals'] as ShadingMode[]).map((sh) => (
            <button
              key={sh}
              type="button"
              onClick={() => props.onUpdateSettings({ shading: sh })}
              className="h-5 rounded border text-[9px] capitalize cursor-pointer"
              style={btnStyle(settings.shading === sh)}
            >
              {sh}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <SectionLabel>Graphics Weight (Device Load)</SectionLabel>
        <div className="grid grid-cols-2 gap-1">
          {([
            { id: 'light' as QualityTier, label: 'Light (Weak Phones)', fps: 30, bloom: false },
            { id: 'balanced' as QualityTier, label: 'Balanced', fps: 60, bloom: false },
            { id: 'heavy' as QualityTier, label: 'Heavy (2K Shadows)', fps: 120, bloom: settings.render.bloomEnabled },
            { id: 'ultra' as QualityTier, label: 'Ultra Heavy', fps: 0, bloom: true },
          ]).map((qt) => (
            <button
              key={qt.id}
              type="button"
              onClick={() =>
                props.onUpdateSettings({
                  render: {
                    ...settings.render,
                    qualityTier: qt.id,
                    fpsLimit: qt.fps,
                    bloomEnabled: qt.bloom,
                    dofEnabled: qt.id === 'light' ? false : settings.render.dofEnabled,
                  },
                })
              }
              className="h-6 px-1.5 rounded border text-[9px] font-semibold cursor-pointer truncate"
              style={btnStyle((settings.render.qualityTier ?? 'balanced') === qt.id)}
            >
              {qt.label}
            </button>
          ))}
        </div>
        <SectionLabel>Viewport FPS Limit</SectionLabel>
        <div className="grid grid-cols-5 gap-1">
          {([
            { value: 30, label: '30' },
            { value: 60, label: '60' },
            { value: 120, label: '120' },
            { value: 144, label: '144' },
            { value: 0, label: 'Max' },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                props.onUpdateSettings({
                  render: { ...settings.render, fpsLimit: opt.value },
                })
              }
              className="h-6 rounded border text-[9.5px] font-mono font-semibold cursor-pointer"
              style={btnStyle((settings.render.fpsLimit ?? 60) === opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <SectionLabel>Viewport Overlays & Phone UX</SectionLabel>
        <label className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-secondary)' }}>
          <span>Show Bounding Box Cage</span>
          <input
            type="checkbox"
            checked={settings.showBoundingBox}
            onChange={(e) => props.onUpdateSettings({ showBoundingBox: e.target.checked })}
          />
        </label>
        <label className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-secondary)' }}>
          <span>Show Radial Pie Button</span>
          <input
            type="checkbox"
            checked={settings.showRadialButton}
            onChange={(e) => props.onUpdateSettings({ showRadialButton: e.target.checked })}
          />
        </label>
      </div>

      <div className="pt-2 border-t flex flex-col gap-1" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center justify-between text-[10px]">
          <span className="flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
            <Ruler className="w-3 h-3" /> Measure Ruler
          </span>
          <span className="font-mono tabular-nums" style={{ color: 'var(--accent)' }}>
            {props.measureResult.distance !== null ? `${props.measureResult.distance.toFixed(3)} m` : 'Tap 2 pts'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => props.onCameraPreset('reset')}
            className="h-6 rounded border flex items-center justify-center gap-1 text-[10px] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset Cam
          </button>
          <button
            type="button"
            onClick={props.onClearScene}
            className="h-6 rounded border text-[10px] cursor-pointer"
            style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            Clear Scene
          </button>
        </div>
      </div>

      <PWAInstallButton variant="panel" />
    </div>
  );
}
