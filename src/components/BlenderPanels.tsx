import { useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Globe,
  Grid3X3,
  Hammer,
  Hand,
  Layers,
  Lock,
  Magnet,
  Minus,
  MousePointer2,
  Move,
  Paintbrush,
  Palette,
  Pentagon,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Scale,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { ToolPanels, type ToolPanelsProps } from './ToolPanels';
import { countGeometryTriangles } from '../lib/geometryOps';
import type {
  ActiveTool,
  AppMode,
  CameraPreset,
  DockSection,
  SceneObject,
  SculptBrush,
  ShadingMode,
  StudioSettings,
  TransformMode,
} from '../types';

interface BlenderLeftShelfProps {
  mode: AppMode;
  activeTool: ActiveTool;
  transformMode: TransformMode;
  sculptBrush: SculptBrush;
  onSelectTool: (
    mode: AppMode,
    tool?: ActiveTool,
    transform?: TransformMode,
    brush?: SculptBrush
  ) => void;
  onQuickAdd: () => void;
}

export function BlenderLeftShelf({
  mode,
  activeTool,
  transformMode,
  sculptBrush,
  onSelectTool,
  onQuickAdd,
}: BlenderLeftShelfProps) {
  const toolClass =
    'w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 studio-btn-hover';

  const activeStyle = (active: boolean) => ({
    backgroundColor: active ? 'var(--tool-active)' : 'transparent',
    color: active ? '#ffffff' : 'var(--text-secondary)',
  });

  return (
    <aside
      aria-label="Tool shelf"
      className="w-full h-full flex flex-col items-center py-1.5 gap-0.5 overflow-y-auto studio-scroll shrink-0"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      <button
        type="button"
        title="Select Box"
        aria-label="Select"
        onClick={() => onSelectTool('object', 'select')}
        className={toolClass}
        style={activeStyle(mode === 'object' && activeTool === 'select')}
      >
        <MousePointer2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="3D Cursor Placement"
        aria-label="3D Cursor"
        onClick={() => onSelectTool('object', 'cursor')}
        className={toolClass}
        style={activeStyle(activeTool === 'cursor')}
      >
        <Crosshair className="w-4 h-4" />
      </button>

      <div className="w-5 h-px my-1" style={{ backgroundColor: 'var(--border-hairline)' }} />

      <button
        type="button"
        title="Move (G)"
        aria-label="Move"
        onClick={() => onSelectTool('object', 'translate', 'translate')}
        className={toolClass}
        style={activeStyle(mode === 'object' && activeTool === 'translate' && transformMode === 'translate')}
      >
        <Move className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Rotate (R)"
        aria-label="Rotate"
        onClick={() => onSelectTool('object', 'rotate', 'rotate')}
        className={toolClass}
        style={activeStyle(mode === 'object' && activeTool === 'rotate' && transformMode === 'rotate')}
      >
        <RotateCw className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Scale (S)"
        aria-label="Scale"
        onClick={() => onSelectTool('object', 'scale', 'scale')}
        className={toolClass}
        style={activeStyle(mode === 'object' && activeTool === 'scale' && transformMode === 'scale')}
      >
        <Scale className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Measure Ruler (2-point)"
        aria-label="Measure Ruler"
        onClick={() => onSelectTool('object', 'measure')}
        className={toolClass}
        style={activeStyle(activeTool === 'measure')}
      >
        <Ruler className="w-4 h-4" />
      </button>

      <div className="w-5 h-px my-1" style={{ backgroundColor: 'var(--border-hairline)' }} />

      <button
        type="button"
        title="Sculpt: Draw"
        aria-label="Sculpt Draw"
        onClick={() => onSelectTool('sculpt', 'select', undefined, 'draw')}
        className={toolClass}
        style={activeStyle(mode === 'sculpt' && sculptBrush === 'draw')}
      >
        <Paintbrush className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Sculpt: Carve"
        aria-label="Sculpt Carve"
        onClick={() => onSelectTool('sculpt', 'select', undefined, 'carve')}
        className={toolClass}
        style={activeStyle(mode === 'sculpt' && sculptBrush === 'carve')}
      >
        <Minus className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Sculpt: Smooth"
        aria-label="Sculpt Smooth"
        onClick={() => onSelectTool('sculpt', 'select', undefined, 'smooth')}
        className={toolClass}
        style={activeStyle(mode === 'sculpt' && sculptBrush === 'smooth')}
      >
        <Sparkles className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Sculpt: Grab"
        aria-label="Sculpt Grab"
        onClick={() => onSelectTool('sculpt', 'select', undefined, 'grab')}
        className={toolClass}
        style={activeStyle(mode === 'sculpt' && sculptBrush === 'grab')}
      >
        <Hand className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Sculpt: Mask"
        aria-label="Sculpt Mask"
        onClick={() => onSelectTool('sculpt', 'select', undefined, 'mask')}
        className={toolClass}
        style={activeStyle(mode === 'sculpt' && sculptBrush === 'mask')}
      >
        <Shield className="w-4 h-4" />
      </button>

      <div className="w-5 h-px my-1" style={{ backgroundColor: 'var(--border-hairline)' }} />

      <button
        type="button"
        title="Texture Paint Brush"
        aria-label="Texture Paint"
        onClick={() => onSelectTool('paint', 'select')}
        className={toolClass}
        style={activeStyle(mode === 'paint')}
      >
        <Palette className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Vertex Edit Mode"
        aria-label="Vertex Edit Mode"
        onClick={() => onSelectTool('edit', 'select')}
        className={toolClass}
        style={activeStyle(mode === 'edit')}
      >
        <Pentagon className="w-4 h-4" />
      </button>

      <div className="w-5 h-px my-1" style={{ backgroundColor: 'var(--border-hairline)' }} />

      <button
        type="button"
        title="Add Primitive / Light / Group"
        aria-label="Add"
        onClick={onQuickAdd}
        className={toolClass}
        style={{ color: 'var(--accent)' }}
      >
        <Plus className="w-4 h-4" />
      </button>
    </aside>
  );
}

interface BlenderViewportHeaderProps {
  mode: AppMode;
  settings: StudioSettings;
  onModeChange: (mode: AppMode) => void;
  onOpenAdd: () => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onCameraPreset: (preset: CameraPreset) => void;
}

export function BlenderViewportHeader({
  mode,
  settings,
  onModeChange,
  onOpenAdd,
  onUpdateSettings,
  onCameraPreset,
}: BlenderViewportHeaderProps) {
  const shadingButtons: Array<{ id: ShadingMode; label: string; title: string }> = [
    { id: 'wireframe', label: 'Wire', title: 'Wireframe' },
    { id: 'clay', label: 'Clay', title: 'Solid Clay' },
    { id: 'matcap', label: 'Mat', title: 'Matcap Preview' },
    { id: 'pbr', label: 'PBR', title: 'Material PBR Preview' },
    { id: 'normals', label: 'Norm', title: 'Normals' },
  ];

  return (
    <div
      className="h-9 md:h-8 px-2 border-b flex items-center justify-between gap-2 shrink-0 text-[11px] md:text-[10px] overflow-x-auto studio-scroll"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center gap-1 shrink-0">
        <select
          aria-label="Interaction mode"
          value={mode}
          onChange={(e) => onModeChange(e.target.value as AppMode)}
          className="h-7 md:h-6 px-2 rounded-lg border text-[11px] md:text-[10px] font-medium focus:outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="object">Object Mode</option>
          <option value="edit">Edit Mode</option>
          <option value="sculpt">Sculpt Mode</option>
          <option value="paint">Texture Paint</option>
        </select>

        <button
          type="button"
          onClick={onOpenAdd}
          className="h-7 md:h-6 px-2 rounded-lg text-[11px] md:text-[10px] font-medium cursor-pointer whitespace-nowrap transition-colors studio-btn-hover"
          style={{ color: 'var(--text-secondary)' }}
        >
          Add
        </button>

        <button
          type="button"
          onClick={() => onCameraPreset('reset')}
          className="h-7 md:h-6 px-2 rounded-lg text-[11px] md:text-[10px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors studio-btn-hover"
          style={{ color: 'var(--text-secondary)' }}
        >
          <RotateCcw className="w-3 h-3 md:w-2.5 md:h-2.5" />
          <span className="hidden sm:inline">View</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          title="Snap to grid"
          onClick={() => onUpdateSettings({ snapToGrid: !settings.snapToGrid })}
          className={`h-7 w-7 md:h-6 md:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
            settings.snapToGrid ? '' : 'studio-btn-hover'
          }`}
          style={{
            backgroundColor: settings.snapToGrid ? 'var(--tool-active)' : 'transparent',
            color: settings.snapToGrid ? '#ffffff' : 'var(--text-muted)',
          }}
        >
          <Magnet className="w-3.5 h-3.5 md:w-3 md:h-3" />
        </button>
        <button
          type="button"
          title="Toggle grid"
          onClick={() => onUpdateSettings({ showGrid: !settings.showGrid })}
          className={`h-7 w-7 md:h-6 md:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
            settings.showGrid ? '' : 'studio-btn-hover'
          }`}
          style={{
            backgroundColor: settings.showGrid ? 'var(--bg-elevated)' : 'transparent',
            color: settings.showGrid ? 'var(--text-primary)' : 'var(--text-muted)',
          }}
        >
          <Grid3X3 className="w-3.5 h-3.5 md:w-3 md:h-3" />
        </button>
        <button
          type="button"
          title="Toggle bounding box cage"
          onClick={() => onUpdateSettings({ showBoundingBox: !settings.showBoundingBox })}
          className={`h-7 w-7 md:h-6 md:w-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
            settings.showBoundingBox ? '' : 'studio-btn-hover'
          }`}
          style={{
            backgroundColor: settings.showBoundingBox ? 'var(--bg-elevated)' : 'transparent',
            color: settings.showBoundingBox ? 'var(--accent)' : 'var(--text-muted)',
          }}
        >
          <Box className="w-3.5 h-3.5 md:w-3 md:h-3" />
        </button>

        <div className="flex items-center gap-0.5 p-0.5 rounded-lg" style={{ backgroundColor: 'var(--bg-input)' }}>
          {shadingButtons.map((sh) => {
            const active = settings.shading === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                title={sh.title}
                onClick={() => onUpdateSettings({ shading: sh.id })}
                className={`h-6 md:h-5 px-2 rounded-md text-[10px] md:text-[9px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  active ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {sh.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface BlenderRightSidebarProps {
  objects: SceneObject[];
  selectedId: string | null;
  activeSection: DockSection;
  onSectionChange: (section: DockSection) => void;
  onSelectObject: (id: string | null) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleSolo: (id: string) => void;
  onRenameObject: (id: string, name: string) => void;
  onDeleteObjectById: (id: string) => void;
  onAddQuickCube: () => void;
  onAddGroup: () => void;
  onClose?: () => void;
  toolPanelProps: Omit<ToolPanelsProps, 'section'>;
}

const PROPERTY_TABS: Array<{ id: DockSection; label: string; Icon: typeof Box }> = [
  { id: 'transform', label: 'Object & Transform', Icon: SlidersHorizontal },
  { id: 'edit', label: 'Modifiers & Edit', Icon: Wrench },
  { id: 'sculpt', label: 'Sculpt & Paint', Icon: Paintbrush },
  { id: 'material', label: 'Material & Matcap', Icon: Palette },
  { id: 'lighting', label: 'Lighting & Render', Icon: Sun },
  { id: 'create', label: 'Add & Presets', Icon: Box },
  { id: 'builders', label: 'Builders (Scratch)', Icon: Hammer },
  { id: 'export', label: 'Export & Roblox', Icon: Download },
  { id: 'settings', label: 'Preferences', Icon: Settings },
];

export function BlenderRightSidebar({
  objects,
  selectedId,
  activeSection,
  onSectionChange,
  onSelectObject,
  onToggleVisibility,
  onToggleLock,
  onToggleSolo,
  onRenameObject,
  onDeleteObjectById,
  onAddQuickCube,
  onAddGroup,
  onClose,
  toolPanelProps,
}: BlenderRightSidebarProps) {
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const q = search.trim().toLowerCase();

  // Build hierarchical tree order
  const orderedRows = useMemo(() => {
    if (q) {
      return objects
        .filter((o) => o.name.toLowerCase().includes(q))
        .map((obj) => ({ obj, depth: 0, hasChildren: false }));
    }
    const childrenMap = new Map<string | null, SceneObject[]>();
    for (const o of objects) {
      const p = o.parentId && objects.some((x) => x.id === o.parentId) ? o.parentId : null;
      const list = childrenMap.get(p) || [];
      list.push(o);
      childrenMap.set(p, list);
    }
    const result: Array<{ obj: SceneObject; depth: number; hasChildren: boolean }> = [];
    const visit = (parentId: string | null, depth: number) => {
      const list = childrenMap.get(parentId) || [];
      for (const obj of list) {
        const kids = childrenMap.get(obj.id) || [];
        result.push({ obj, depth, hasChildren: kids.length > 0 });
        if (kids.length > 0 && !collapsed.has(obj.id)) {
          visit(obj.id, depth + 1);
        }
      }
    };
    visit(null, 0);
    return result;
  }, [objects, q, collapsed]);

  const effectiveSection: DockSection =
    activeSection === 'scene' ? 'transform' : activeSection;

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <aside
      aria-label="Outliner and Properties"
      className="w-full h-full flex flex-col min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      {/* Top Split: Hierarchical Outliner */}
      <div
        className="flex flex-col border-b shrink-0 h-[34%] min-h-[135px] max-h-[250px]"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div
          className="h-8 md:h-7 px-2.5 flex items-center justify-between gap-1 border-b shrink-0"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <span className="text-[11px] md:text-[10px] font-semibold truncate">Scene Collection</span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              title="New Folder / Group"
              onClick={onAddGroup}
              className="w-7 h-7 md:w-5 md:h-5 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
              style={{ color: 'var(--text-secondary)' }}
            >
              <FolderPlus className="w-3.5 h-3.5 md:w-3 md:h-3" />
            </button>
            <button
              type="button"
              title="Add Cube"
              onClick={onAddQuickCube}
              className="w-7 h-7 md:w-5 md:h-5 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover"
              style={{ color: 'var(--accent)' }}
            >
              <Plus className="w-3.5 h-3.5 md:w-3 md:h-3" />
            </button>
            {onClose && (
              <button
                type="button"
                aria-label="Close sidebar"
                title="Close sidebar"
                onClick={onClose}
                className="md:hidden w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors studio-btn-hover ml-0.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="px-2 py-1.5 border-b shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
          <label
            className="flex items-center gap-1.5 px-2 h-7 md:h-6 rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Search className="w-3 h-3 md:w-2.5 md:h-2.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter..."
              className="w-full bg-transparent text-[11px] md:text-[10px] focus:outline-none min-w-0"
              style={{ color: 'var(--text-primary)' }}
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll py-1 px-1.5">
          {orderedRows.length === 0 ? (
            <p className="text-[11px] md:text-[10px] px-3 py-2" style={{ color: 'var(--text-muted)' }}>
              {objects.length === 0 ? 'Empty scene' : 'No matches'}
            </p>
          ) : (
            orderedRows.map(({ obj, depth, hasChildren }) => {
              const selected = obj.id === selectedId;
              const isGroup = obj.kind === 'group';
              const isLight = obj.kind === 'light';
              const isEditing = editingId === obj.id;
              return (
                <div
                  key={obj.id}
                  className={`group flex items-center gap-0.5 pr-1 h-8 md:h-[25px] rounded-lg cursor-pointer transition-colors ${
                    selected ? '' : 'studio-btn-hover'
                  }`}
                  style={{
                    paddingLeft: `${4 + depth * 11}px`,
                    backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                    color: selected ? 'var(--accent)' : 'var(--text-primary)',
                    opacity: obj.visible ? 1 : 0.55,
                  }}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleCollapse(obj.id)}
                      className="w-3.5 h-4 flex items-center justify-center shrink-0 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {collapsed.has(obj.id) ? (
                        <ChevronRight className="w-2.5 h-2.5" />
                      ) : (
                        <ChevronDown className="w-2.5 h-2.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-3.5 shrink-0" />
                  )}

                  {isEditing ? (
                    <input
                      autoFocus
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => {
                        if (draftName.trim()) onRenameObject(obj.id, draftName.trim());
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (draftName.trim()) onRenameObject(obj.id, draftName.trim());
                          setEditingId(null);
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      className="flex-1 min-w-0 h-4 px-1 text-[10px] rounded border focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectObject(obj.id)}
                      onDoubleClick={() => {
                        setEditingId(obj.id);
                        setDraftName(obj.name);
                      }}
                      className="flex-1 flex items-center gap-1 min-w-0 text-left h-full cursor-pointer"
                      title="Double-click to rename"
                    >
                      {isGroup ? (
                        <Folder className="w-2.5 h-2.5 shrink-0 opacity-85" />
                      ) : isLight ? (
                        <Sun className="w-2.5 h-2.5 shrink-0" style={{ color: obj.light?.color || '#ffd670' }} />
                      ) : (
                        <Globe className="w-2.5 h-2.5 shrink-0 opacity-75" />
                      )}
                      <span className="text-[10px] truncate font-medium">{obj.name}</span>
                    </button>
                  )}

                  {!isGroup && !isLight && !isEditing && (
                    <span
                      className="hidden xl:inline text-[9px] font-mono tabular-nums mr-0.5 opacity-60"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {countGeometryTriangles(obj.geometry)}
                    </span>
                  )}

                  <button
                    type="button"
                    title={obj.solo ? 'Unsolo' : 'Solo'}
                    onClick={() => onToggleSolo(obj.id)}
                    className="w-6 h-6 md:w-4 md:h-4 flex items-center justify-center rounded cursor-pointer text-[9px] md:text-[8px] font-bold studio-btn-hover"
                    style={{ color: obj.solo ? '#38bdf8' : 'var(--text-muted)', opacity: obj.solo ? 1 : 0.55 }}
                  >
                    S
                  </button>
                  <button
                    type="button"
                    title={obj.locked ? 'Unlock' : 'Lock'}
                    onClick={() => onToggleLock(obj.id)}
                    className="w-6 h-6 md:w-4 md:h-4 flex items-center justify-center rounded cursor-pointer studio-btn-hover"
                    style={{ color: obj.locked ? 'var(--accent)' : 'var(--text-muted)', opacity: obj.locked ? 1 : 0.55 }}
                  >
                    {obj.locked ? <Lock className="w-3 h-3 md:w-2.5 md:h-2.5" /> : <Unlock className="w-3 h-3 md:w-2.5 md:h-2.5" />}
                  </button>
                  <button
                    type="button"
                    title={obj.visible ? 'Hide' : 'Show'}
                    onClick={() => onToggleVisibility(obj.id)}
                    className="w-6 h-6 md:w-4 md:h-4 flex items-center justify-center rounded cursor-pointer studio-btn-hover"
                    style={{ color: obj.visible ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                  >
                    {obj.visible ? <Eye className="w-3 h-3 md:w-2.5 md:h-2.5" /> : <EyeOff className="w-3 h-3 md:w-2.5 md:h-2.5" />}
                  </button>
                  {selected && (
                    <button
                      type="button"
                      title="Delete"
                      onClick={() => onDeleteObjectById(obj.id)}
                      className="w-6 h-6 md:w-4 md:h-4 flex items-center justify-center rounded cursor-pointer studio-btn-hover"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3 h-3 md:w-2.5 md:h-2.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Split: Blender Properties vertical icon rail + active compact panel */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div
          className="w-9 md:w-8 shrink-0 border-r flex flex-col items-center py-1.5 gap-1 overflow-y-auto studio-scroll"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {PROPERTY_TABS.map(({ id, label, Icon }) => {
            const active = effectiveSection === id;
            return (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => onSectionChange(id)}
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                  active ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: active ? 'inset 0 0 0 1px var(--border-hairline)' : 'none',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div
            className="h-7 md:h-6 px-2.5 flex items-center justify-between border-b shrink-0"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <span className="text-[11px] md:text-[10px] font-semibold capitalize truncate">
              {PROPERTY_TABS.find((t) => t.id === effectiveSection)?.label || effectiveSection}
            </span>
          </div>
          <div
            className="flex-1 overflow-y-auto studio-scroll p-2.5"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <ToolPanels {...toolPanelProps} section={effectiveSection} />
          </div>
        </div>
      </div>
    </aside>
  );
}
