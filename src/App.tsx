import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  Disc,
  Download,
  Hammer,
  Move,
  Paintbrush,
  Palette,
  Pentagon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { StudioTopBar, type WorkspaceTab } from './components/StudioTopBar';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { ToolPanels } from './components/ToolPanels';
import {
  BlenderLeftShelf,
  BlenderRightSidebar,
  BlenderViewportHeader,
} from './components/BlenderPanels';
import { TimelineBar } from './components/TimelineBar';
import { CommandPalette } from './components/CommandPalette';
import { ProjectsModal } from './components/ProjectsModal';
import { AxisTriad } from './components/AxisTriad';
import { PieMenu, type PieSlice } from './components/PieMenu';
import { AssetBrowserShelf } from './components/AssetBrowserShelf';
import { BondaGuide } from './components/BondaGuide';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { InstallSlideoutDrawer } from './components/InstallSlideoutDrawer';
import {
  type AILightingRig,
  type AIMaterialPalette,
  type AIModifierStack,
  AIStudioModal,
} from './components/AIStudioModal';
import { CommunityModal } from './components/CommunityModal';
import { getBridgeSessionId } from './lib/aiEngines';
import { consumeJustUpdatedFlag } from './lib/pwaUpdates';
import { type AssetBlueprint, blueprintToSceneObjects } from './lib/blueprint';
import {
  applyMeshModifier,
  clearGeometryMask,
  invertGeometryMask,
  makeObjectId,
  serializeGeometry,
  shiftGeometryOrigin,
} from './lib/geometryOps';
import { evaluateModifierStack, makeModifierId } from './lib/modifiers';
import {
  generateArchLidObject,
  generateCurveTubeObject,
  generateLatheObject,
  generatePlankWallObject,
  generateRivetedBandObject,
} from './lib/builders';
import { getLightingPreset, LIGHTING_PRESETS } from './lib/lightingPresets';
import { performBooleanOp } from './lib/csg';
import {
  exportSceneToBlenderPy,
  exportSceneToGLB,
  exportSceneToOBJ,
  importModelFile,
} from './lib/io';
import {
  buildPresetObjects,
  createGroupObject,
  createLightObject,
  createPrimitiveObject,
} from './lib/presets';
import {
  cloneSceneObjects,
  createProjectId,
  deleteProject,
  getProject,
  hasSeenBonda,
  listProjects,
  loadActiveProjectId,
  loadSettings,
  markBondaSeen,
  saveActiveProjectId,
  saveProject,
  saveSettings,
} from './lib/storage';
import type {
  ActiveTool,
  AppMode,
  BooleanOp,
  CameraPreset,
  CommandItem,
  DockSection,
  Keyframe,
  LightingPresetId,
  LightType,
  MeasureResult,
  MeshModifier,
  ModifierItem,
  OriginTarget,
  PrimitiveType,
  ProjectSummary,
  SceneObject,
  SceneStats,
  SculptBrush,
  SerializedGeometry,
  StackModifierType,
  StudioSettings,
  TimelineState,
  TransformMode,
} from './types';

const MAX_HISTORY = 30;

const DOCK_ITEMS: Array<{ id: DockSection; label: string; Icon: typeof Box; modeHint?: AppMode }> = [
  { id: 'create', label: 'Add', Icon: Plus },
  { id: 'transform', label: 'Move', Icon: Move, modeHint: 'object' },
  { id: 'sculpt', label: 'Sculpt', Icon: Paintbrush, modeHint: 'sculpt' },
  { id: 'edit', label: 'Edit', Icon: Pentagon, modeHint: 'edit' },
  { id: 'material', label: 'Mat', Icon: Palette },
  { id: 'lighting', label: 'Light', Icon: Sun },
  { id: 'export', label: 'Export', Icon: Download },
  { id: 'settings', label: 'Prefs', Icon: Settings },
];

function lerpTuple(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function collectSubtreeIds(list: SceneObject[], rootId: string): Set<string> {
  const removeIds = new Set<string>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const pid = stack.pop()!;
    for (const o of list) {
      if (o.parentId === pid && !removeIds.has(o.id)) {
        removeIds.add(o.id);
        stack.push(o.id);
      }
    }
  }
  return removeIds;
}

export default function App() {
  const viewportRef = useRef<Viewport3DHandle | null>(null);

  const [settings, setSettings] = useState<StudioSettings>(loadSettings);
  const [projectId, setProjectId] = useState<string>(() => loadActiveProjectId() || createProjectId());
  const [projectName, setProjectName] = useState<string>('Untitled Scene');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pieOpen, setPieOpen] = useState(false);
  const [assetBrowserOpen, setAssetBrowserOpen] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [bondaOpen, setBondaOpen] = useState(false);
  const [bondaStep, setBondaStep] = useState(0);
  const [bondaInvite, setBondaInvite] = useState<boolean>(() => !hasSeenBonda());
  const [aiOpen, setAiOpen] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [installDrawerOpen, setInstallDrawerOpen] = useState(false);
  const [installDrawerDevice, setInstallDrawerDevice] = useState<'android' | 'ios' | 'desktop'>('android');
  const [communityDraft, setCommunityDraft] = useState<AssetBlueprint | null>(null);
  const [cameraQuat, setCameraQuat] = useState<[number, number, number, number]>([0, 0, 0, 1]);
  const [fps, setFps] = useState<number>(60);

  const initialObjectsRef = useRef<SceneObject[] | null>(null);
  if (initialObjectsRef.current === null) {
    initialObjectsRef.current = buildPresetObjects('cube');
  }
  const [objects, setObjects] = useState<SceneObject[]>(() => initialObjectsRef.current!);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialObjectsRef.current?.[0]?.id ?? null
  );

  const [mode, setMode] = useState<AppMode>('object');
  const [activeTool, setActiveTool] = useState<ActiveTool>('translate');
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [sculptBrush, setSculptBrush] = useState<SculptBrush>('draw');
  const [cursorPos, setCursorPos] = useState<[number, number, number]>([0, 0, 0]);
  const [measureResult, setMeasureResult] = useState<MeasureResult>({ a: null, b: null, distance: null });

  const [chestLidAngle, setChestLidAngle] = useState<number>(-52);

  const [timeline, setTimeline] = useState<TimelineState>({
    currentFrame: 1,
    startFrame: 1,
    endFrame: 120,
    fps: 24,
    playing: false,
    loop: true,
    keyframes: [],
  });

  const [activeSection, setActiveSection] = useState<DockSection>('transform');
  const [panelOpen, setPanelOpen] = useState<boolean>(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768
  );

  const [stats, setStats] = useState<SceneStats>({
    objectCount: 0,
    triangleCount: 0,
    vertexCount: 0,
    size: [0, 0, 0],
    selectedTriangles: 0,
    maxMeshTriangles: 0,
    overRobloxLimit: false,
  });

  const [undoStack, setUndoStack] = useState<SceneObject[][]>([]);
  const [redoStack, setRedoStack] = useState<SceneObject[][]>([]);
  const objectsRef = useRef<SceneObject[]>(objects);
  objectsRef.current = objects;

  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.setAttribute('data-layout', settings.layout);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        settings.theme === 'light-clean' ? '#eef1f5' : settings.theme === 'blender-gray' ? '#2d2d2d' : '#14171c'
      );
    }
    saveSettings(settings);
  }, [settings]);

  // Initial IndexedDB hydration (replaces legacy starter chest projects with clean Blender Default Cube)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existing = await listProjects();
      const storedActiveId = loadActiveProjectId();
      if (storedActiveId) {
        const loaded = await getProject(storedActiveId);
        if (!cancelled && loaded && loaded.objects.length > 0) {
          const isOldStarterChest =
            loaded.name === 'Treasure Chest' || loaded.name === 'Pirate Treasure Chest';
          if (!isOldStarterChest) {
            setProjectId(loaded.id);
            setProjectName(loaded.name);
            setObjects(loaded.objects);
            setSelectedId(loaded.objects[0]?.id ?? null);
            if (loaded.keyframes && loaded.keyframes.length > 0) {
              setTimeline((t) => ({ ...t, keyframes: loaded.keyframes! }));
            }
            if (typeof loaded.chestLidAngle === 'number') setChestLidAngle(loaded.chestLidAngle);
            setProjects(existing);
            setHydrated(true);
            return;
          }
        }
      }
      const starterId = createProjectId();
      const starterObjects = buildPresetObjects('cube');
      await saveProject({
        id: starterId,
        name: 'Untitled Scene',
        updatedAt: Date.now(),
        objects: starterObjects,
        keyframes: [],
      });
      if (!cancelled) {
        setProjectId(starterId);
        setProjectName('Untitled Scene');
        setObjects(starterObjects);
        setSelectedId(starterObjects[0]?.id ?? null);
        saveActiveProjectId(starterId);
        setProjects(await listProjects());
        setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced IndexedDB autosave
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(async () => {
      await saveProject({
        id: projectId,
        name: projectName,
        updatedAt: Date.now(),
        objects,
        keyframes: timeline.keyframes,
        chestLidAngle,
      });
      saveActiveProjectId(projectId);
      setProjects(await listProjects());
    }, 450);
    return () => window.clearTimeout(timer);
  }, [hydrated, projectId, projectName, objects, timeline.keyframes, chestLidAngle]);

  // Handle PWA shortcut query params (?action=ai | ?action=community | ?install=1)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      const installParam = params.get('install') || params.get('download');
      if (action === 'ai') {
        setAiOpen(true);
      } else if (action === 'community') {
        setCommunityDraft(null);
        setCommunityOpen(true);
      }
      if (installParam !== null) {
        setInstallDrawerOpen(true);
      }
      if (action || installParam !== null) {
        params.delete('action');
        params.delete('install');
        params.delete('download');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore query parsing issues in constrained sandboxes.
    }
  }, []);

  const selectedObject = useMemo(
    () => objects.find((o) => o.id === selectedId) ?? null,
    [objects, selectedId]
  );
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  // Sync lightweight viewport snapshot for external Antigravity / MCP `get_live_scene`
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      const sessionId = getBridgeSessionId();
      const meshNames = objects
        .filter((o) => o.kind !== 'group' && o.kind !== 'light')
        .map((o) => o.name)
        .slice(0, 40);
      fetch('/api/mcp/scene-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          objectCount: stats.objectCount,
          triangleCount: stats.triangleCount,
          selectedObjectName: selectedObject ? selectedObject.name : null,
          objectNames: meshNames,
          lightingPreset: settings.render.lightingPreset,
        }),
      }).catch(() => {
        // Non-critical live bridge heartbeat.
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [hydrated, objects, selectedObject, stats.objectCount, stats.triangleCount, settings.render.lightingPreset]);

  // Subscribe to Live Antigravity MCP SSE build stream
  useEffect(() => {
    const sessionId = getBridgeSessionId();
    const es = new EventSource(`/api/mcp/stream?session=${encodeURIComponent(sessionId)}`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'blueprint' && msg.payload?.blueprint) {
          const bp = msg.payload.blueprint as AssetBlueprint;
          const replaceScene = Boolean(msg.payload.replaceScene);
          const built = blueprintToSceneObjects(bp);
          setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objectsRef.current)]);
          setRedoStack([]);
          if (replaceScene) {
            setObjects(built.objects);
            setProjectName(bp.title);
          } else {
            setObjects((prev) => [...prev, ...built.objects]);
          }
          setSelectedId(built.rootId);
          viewportRef.current?.setCameraPreset('reset');
          showToast(`Antigravity built "${bp.title}" (${built.objects.length - 1} parts)`);
        } else if (msg.type === 'lighting' && msg.payload?.rig) {
          const rig = msg.payload.rig as AILightingRig;
          setSettings((prev) => ({
            ...prev,
            lights: { ...rig.lights },
            render: {
              ...prev.render,
              environment: rig.environment,
              backgroundHex: rig.backgroundHex,
              exposure: rig.exposure,
              envMapIntensity: rig.envMapIntensity,
              bloomEnabled: rig.bloomEnabled,
              bloomStrength: rig.bloomStrength,
            },
          }));
          showToast(`Antigravity applied "${rig.name}" lighting`);
        } else if (msg.type === 'materials' && msg.payload?.palette) {
          const palette = msg.payload.palette as AIMaterialPalette;
          const scope = msg.payload.scope === 'selected' ? 'selected' : 'all';
          const swatches = [palette.primary, palette.secondary, palette.accent];
          const activeSelId = selectedIdRef.current;
          let idx = 0;
          setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objectsRef.current)]);
          setRedoStack([]);
          setObjects((prev) =>
            prev.map((o) => {
              if (o.kind === 'group' || o.kind === 'light') return o;
              if (scope === 'selected' && o.id !== activeSelId) return o;
              const s = swatches[idx % swatches.length];
              idx += 1;
              return {
                ...o,
                material: {
                  ...o.material,
                  color: s.color,
                  roughness: s.roughness,
                  metalness: s.metalness,
                  preset: s.preset,
                  clearcoat: s.clearcoat,
                  emissive: s.emissive,
                  emissiveIntensity: s.emissiveIntensity,
                  flatShading: s.flatShading,
                  normalMode: s.flatShading ? 'flat' : 'auto',
                },
              };
            })
          );
          showToast(`Antigravity painted "${palette.name}"`);
        }
      } catch {
        // Ignore malformed SSE packets safely.
      }
    };
    return () => {
      es.close();
    };
  }, [showToast]);

  const commitObjects = useCallback((updater: (prev: SceneObject[]) => SceneObject[]) => {
    setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objectsRef.current)]);
    setRedoStack([]);
    setObjects(updater);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objectsRef.current)]);
      setObjects(previous);
      showToast('Undid last action');
      return hist.slice(0, -1);
    });
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objectsRef.current)]);
      setObjects(next);
      showToast('Redid action');
      return r.slice(0, -1);
    });
  }, [showToast]);

  const hasChest = useMemo(
    () => objects.some((o) => o.meta?.role === 'chestLid'),
    [objects]
  );

  // Sync articulated chest lid angle (only used if a hinged lid object exists in scene)
  const handleChestLidAngleChange = useCallback((angle: number) => {
    setChestLidAngle(angle);
    setObjects((prev) =>
      prev.map((o) => (o.meta?.role === 'chestLid' ? { ...o, rotation: [angle, o.rotation[1], o.rotation[2]] } : o))
    );
  }, []);

  // Evaluate timeline keyframes at a given frame
  const evaluateFrame = useCallback((frame: number) => {
    setTimeline((t) => ({ ...t, currentFrame: frame }));
    const keys = timeline.keyframes;
    if (keys.length === 0) return;

    // Lid track
    const lidKeys = keys.filter((k) => k.objectId === '__chest_lid__' && typeof k.lidAngle === 'number').sort((a, b) => a.frame - b.frame);
    let nextLidAngle: number | null = null;
    if (lidKeys.length > 0) {
      if (frame <= lidKeys[0].frame) nextLidAngle = lidKeys[0].lidAngle!;
      else if (frame >= lidKeys[lidKeys.length - 1].frame) nextLidAngle = lidKeys[lidKeys.length - 1].lidAngle!;
      else {
        for (let i = 0; i < lidKeys.length - 1; i++) {
          const a = lidKeys[i];
          const b = lidKeys[i + 1];
          if (frame >= a.frame && frame <= b.frame) {
            const t = (frame - a.frame) / Math.max(1, b.frame - a.frame);
            nextLidAngle = a.lidAngle! + (b.lidAngle! - a.lidAngle!) * t;
            break;
          }
        }
      }
    }

    if (nextLidAngle !== null) setChestLidAngle(nextLidAngle);

    // Object tracks
    const objIds = Array.from(new Set(keys.filter((k) => k.objectId !== '__chest_lid__').map((k) => k.objectId)));
    if (nextLidAngle === null && objIds.length === 0) return;

    setObjects((prev) =>
      prev.map((o) => {
        if (o.meta?.role === 'chestLid' && nextLidAngle !== null) {
          return { ...o, rotation: [nextLidAngle, o.rotation[1], o.rotation[2]] };
        }
        const ok = keys.filter((k) => k.objectId === o.id).sort((a, b) => a.frame - b.frame);
        if (ok.length === 0) return o;
        let a = ok[0];
        let b = ok[ok.length - 1];
        if (frame <= a.frame) b = a;
        else if (frame >= b.frame) a = b;
        else {
          for (let i = 0; i < ok.length - 1; i++) {
            if (frame >= ok[i].frame && frame <= ok[i + 1].frame) {
              a = ok[i];
              b = ok[i + 1];
              break;
            }
          }
        }
        const t = a === b ? 0 : (frame - a.frame) / Math.max(1, b.frame - a.frame);
        return {
          ...o,
          position: a.position && b.position ? lerpTuple(a.position, b.position, t) : o.position,
          rotation: a.rotation && b.rotation ? lerpTuple(a.rotation, b.rotation, t) : o.rotation,
          scale: a.scale && b.scale ? lerpTuple(a.scale, b.scale, t) : o.scale,
        };
      })
    );
  }, [timeline.keyframes]);

  // Playback loop
  useEffect(() => {
    if (!timeline.playing) return;
    const ms = Math.max(24, Math.round(1000 / Math.max(1, timeline.fps)));
    const id = window.setInterval(() => {
      const next = timeline.currentFrame + 1;
      if (next > timeline.endFrame) {
        if (timeline.loop) evaluateFrame(timeline.startFrame);
        else setTimeline((t) => ({ ...t, playing: false }));
      } else {
        evaluateFrame(next);
      }
    }, ms);
    return () => window.clearInterval(id);
  }, [timeline.playing, timeline.currentFrame, timeline.endFrame, timeline.startFrame, timeline.fps, timeline.loop, evaluateFrame]);

  const handleAddKeyframe = () => {
    const f = timeline.currentFrame;
    const nextKeys: Keyframe[] = timeline.keyframes.filter(
      (k) => !(k.frame === f && (k.objectId === selectedId || k.objectId === '__chest_lid__'))
    );
    if (hasChest) {
      nextKeys.push({ frame: f, objectId: '__chest_lid__', lidAngle: chestLidAngle });
    }
    if (selectedObject) {
      nextKeys.push({
        frame: f,
        objectId: selectedObject.id,
        position: [...selectedObject.position],
        rotation: [...selectedObject.rotation],
        scale: [...selectedObject.scale],
      });
    }
    setTimeline((t) => ({ ...t, keyframes: nextKeys }));
    showToast(`Saved keyframe at F${f}`);
  };

  const handleDeleteKeyframeAtFrame = () => {
    const f = timeline.currentFrame;
    setTimeline((t) => ({ ...t, keyframes: t.keyframes.filter((k) => k.frame !== f) }));
    showToast(`Removed keyframe at F${f}`);
  };

  const handleModeChange = useCallback(
    (nextMode: AppMode) => {
      setMode(nextMode);
      if (nextMode === 'sculpt' || nextMode === 'paint') setActiveSection('sculpt');
      else if (nextMode === 'edit') setActiveSection('edit');
      else if (activeSection === 'sculpt' || activeSection === 'edit') setActiveSection('transform');
    },
    [activeSection]
  );

  const handleWorkspaceTab = (tab: WorkspaceTab) => {
    setRightSidebarOpen(true);
    if (tab === 'layout') {
      setMode('object');
      setActiveSection('transform');
    } else if (tab === 'modeling') {
      setMode('edit');
      setActiveSection('edit');
    } else if (tab === 'sculpting') {
      setMode('sculpt');
      setActiveSection('sculpt');
    } else if (tab === 'paint') {
      setMode('paint');
      setActiveSection('sculpt');
    } else if (tab === 'shading') {
      setMode('object');
      setSettings((s) => ({ ...s, shading: 'pbr' }));
      setActiveSection('material');
    } else {
      setActiveSection('export');
    }
  };

  const handleLeftShelfTool = (
    nextMode: AppMode,
    nextTool?: ActiveTool,
    nextTransform?: TransformMode,
    nextBrush?: SculptBrush
  ) => {
    setMode(nextMode);
    if (nextTool) setActiveTool(nextTool);
    if (nextTransform) {
      setTransformMode(nextTransform);
      setActiveSection('transform');
    } else if (nextBrush) {
      setSculptBrush(nextBrush);
      setActiveSection('sculpt');
    } else if (nextMode === 'edit') {
      setActiveSection('edit');
    } else if (nextMode === 'paint') {
      setActiveSection('sculpt');
    }
  };

  // Resizable panel drag handlers
  const startResize = (side: 'left' | 'right', ev: React.PointerEvent) => {
    ev.preventDefault();
    const startX = ev.clientX;
    const startW = side === 'left' ? settings.leftPanelWidth : settings.rightPanelWidth;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - startX;
      if (side === 'left') {
        setSettings((s) => ({ ...s, leftPanelWidth: Math.max(38, Math.min(72, startW + dx)) }));
      } else {
        setSettings((s) => ({ ...s, rightPanelWidth: Math.max(220, Math.min(440, startW - dx)) }));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      const lower = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && lower === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (lower === 'escape') {
        if (pieOpen) { setPieOpen(false); return; }
        if (bondaOpen) { setBondaOpen(false); return; }
        if (aiOpen) { setAiOpen(false); return; }
        if (communityOpen) { setCommunityOpen(false); return; }
        if (commandOpen) { setCommandOpen(false); return; }
        if (projectsOpen) { setProjectsOpen(false); return; }
        if (rightSidebarOpen && window.innerWidth < 768) { setRightSidebarOpen(false); return; }
        setSelectedId(null);
        return;
      }
      if (commandOpen || projectsOpen || aiOpen || communityOpen) return;
      if (lower === 'tab' || lower === 'q') {
        e.preventDefault();
        setPieOpen((v) => !v);
      } else if (lower === 'g') {
        setMode('object'); setActiveTool('translate'); setTransformMode('translate');
      } else if (lower === 'r') {
        setMode('object'); setActiveTool('rotate'); setTransformMode('rotate');
      } else if (lower === 's') {
        setMode('object'); setActiveTool('scale'); setTransformMode('scale');
      } else if (lower === 'n') {
        setRightSidebarOpen((v) => !v);
      } else if (lower === ' ') {
        e.preventDefault();
        setTimeline((t) => ({ ...t, playing: !t.playing }));
      } else if ((lower === 'delete' || lower === 'backspace') && selectedId) {
        commitObjects((prev) => {
          const toRemove = collectSubtreeIds(prev, selectedId);
          return prev.filter((o) => !toRemove.has(o.id));
        });
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, pieOpen, bondaOpen, aiOpen, communityOpen, commandOpen, projectsOpen, rightSidebarOpen, commitObjects, handleUndo, handleRedo]);

  // Scene mutations
  const handleAddPrimitive = (type: PrimitiveType, sculptReady = false) => {
    const obj = createPrimitiveObject(type, objects.length, sculptReady);
    commitObjects((prev) => [...prev, obj]);
    setSelectedId(obj.id);
    showToast(`Added ${obj.name}`);
  };

  const handleAddLight = (type: LightType) => {
    const obj = createLightObject(type, objects.filter((o) => o.kind === 'light').length);
    commitObjects((prev) => [...prev, obj]);
    setSelectedId(obj.id);
    showToast(`Added ${obj.name}`);
  };

  const handleAddGroup = () => {
    const grp = createGroupObject(`Group ${objects.filter((o) => o.kind === 'group').length + 1}`);
    commitObjects((prev) => [...prev, grp]);
    setSelectedId(grp.id);
    showToast('Added folder group');
  };

  const handleSpawnDefaultCube = () => {
    const next = buildPresetObjects('cube');
    commitObjects((prev) => [...prev, ...next]);
    setSelectedId(next[0]?.id ?? null);
    viewportRef.current?.setCameraPreset('reset');
    showToast('Added Default Cube');
  };

  const handleUpdateObject = useCallback(
    (id: string, patch: Partial<SceneObject>) => {
      commitObjects((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    },
    [commitObjects]
  );

  const handleUpdateMaterial = useCallback(
    (id: string, patch: Partial<SceneObject['material']>) => {
      setObjects((prev) =>
        prev.map((o) => (o.id === id ? { ...o, material: { ...o.material, ...patch } } : o))
      );
    },
    []
  );

  const handleTransformCommit = useCallback(
    (id: string, next: { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] }) => {
      commitObjects((prev) => prev.map((o) => (o.id === id ? { ...o, ...next } : o)));
    },
    [commitObjects]
  );

  const handleGeometryCommit = useCallback(
    (id: string, nextGeo: SerializedGeometry) => {
      commitObjects((prev) => {
        const target = prev.find((o) => o.id === id);
        const linkId = target?.linkedGeometryId;
        return prev.map((o) => {
          if (o.id === id) {
            return { ...o, geometry: nextGeo, baseGeometry: undefined, modifiers: [] };
          }
          if (linkId && (o.id === linkId || o.linkedGeometryId === linkId)) {
            return { ...o, geometry: nextGeo, baseGeometry: undefined, modifiers: [] };
          }
          return o;
        });
      });
    },
    [commitObjects]
  );

  const handlePaintCommit = useCallback((id: string, paintedDataUrl: string) => {
    setObjects((prev) =>
      prev.map((o) => (o.id === id ? { ...o, material: { ...o.material, paintedAlbedoUrl: paintedDataUrl } } : o))
    );
    showToast('Saved paint stroke');
  }, [showToast]);

  const handleDuplicate = () => {
    if (!selectedObject) return;
    const copy: SceneObject = {
      ...cloneSceneObjects([selectedObject])[0],
      id: makeObjectId(selectedObject.sourceType),
      name: `${selectedObject.name} Copy`,
      linkedGeometryId: null,
      position: [selectedObject.position[0] + 0.5, selectedObject.position[1], selectedObject.position[2]],
    };
    commitObjects((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    showToast('Duplicated object');
  };

  const handleDuplicateLinked = () => {
    if (!selectedObject) return;
    const linkId = selectedObject.linkedGeometryId || selectedObject.id;
    const copy: SceneObject = {
      ...cloneSceneObjects([selectedObject])[0],
      id: makeObjectId('lnk'),
      name: `${selectedObject.name} Inst`,
      linkedGeometryId: linkId,
      position: [selectedObject.position[0] + 0.75, selectedObject.position[1], selectedObject.position[2]],
    };
    commitObjects((prev) => [
      ...prev.map((o) => (o.id === selectedObject.id ? { ...o, linkedGeometryId: linkId } : o)),
      copy,
    ]);
    setSelectedId(copy.id);
    showToast('Created linked instance');
  };

  const handleMirrorX = () => {
    if (!selectedObject) return;
    const copy: SceneObject = {
      ...cloneSceneObjects([selectedObject])[0],
      id: makeObjectId(selectedObject.sourceType),
      name: `${selectedObject.name} Mirror`,
      position: [-selectedObject.position[0], selectedObject.position[1], selectedObject.position[2]],
      rotation: [selectedObject.rotation[0], -selectedObject.rotation[1], -selectedObject.rotation[2]],
      scale: [-selectedObject.scale[0], selectedObject.scale[1], selectedObject.scale[2]],
    };
    commitObjects((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    showToast('Created X mirror');
  };

  const handleSnapGround = () => {
    if (!selectedObject) return;
    const pos = selectedObject.geometry.positions;
    let minY = Infinity;
    for (let i = 1; i < pos.length; i += 3) if (pos[i] < minY) minY = pos[i];
    if (!Number.isFinite(minY)) return;
    handleUpdateObject(selectedObject.id, {
      position: [selectedObject.position[0], Number((-minY * selectedObject.scale[1]).toFixed(3)), selectedObject.position[2]],
    });
  };

  const handleSetOrigin = (target: OriginTarget) => {
    if (!selectedObject || selectedObject.kind !== 'mesh') return;
    const res = shiftGeometryOrigin(selectedObject.geometry, selectedObject.position, selectedObject.scale, target, cursorPos);
    commitObjects((prev) =>
      prev.map((o) => (o.id === selectedObject.id ? { ...o, geometry: res.geometry, position: res.position } : o))
    );
    showToast(`Origin moved to ${target}`);
  };

  const handleInvertMask = () => {
    if (!selectedObject || selectedObject.kind !== 'mesh') return;
    handleGeometryCommit(selectedObject.id, invertGeometryMask(selectedObject.geometry));
    showToast('Inverted sculpt mask');
  };

  const handleClearMask = () => {
    if (!selectedObject || selectedObject.kind !== 'mesh') return;
    handleGeometryCommit(selectedObject.id, clearGeometryMask(selectedObject.geometry));
    showToast('Cleared sculpt mask');
  };

  const handleApplyModifier = (modifier: MeshModifier) => {
    if (!selectedObject || selectedObject.kind === 'group' || selectedObject.kind === 'light') return;
    const result = applyMeshModifier(selectedObject.geometry, modifier, settings.remeshTargetTris);
    if (!result) {
      showToast('Mesh reached safe mobile detail limit');
      return;
    }
    handleGeometryCommit(selectedObject.id, result);
    showToast(`Applied ${modifier}`);
  };

  // Non-destructive Modifier Stack handlers
  const handleAddStackModifier = (type: StackModifierType) => {
    if (!selectedObject || selectedObject.kind === 'group' || selectedObject.kind === 'light') return;
    const defaultAmount =
      type === 'solidify' ? 0.06 : type === 'twist' ? 28 : type === 'array' ? 0.85 : type === 'bevel' ? 0.25 : 0.35;
    const newMod: ModifierItem = {
      id: makeModifierId(type),
      type,
      enabled: true,
      amount: defaultAmount,
      count: type === 'array' ? 3 : undefined,
      axis: type === 'array' || type === 'mirror' ? 'x' : undefined,
    };
    commitObjects((prev) =>
      prev.map((o) => {
        if (o.id !== selectedObject.id) return o;
        const base = o.baseGeometry || o.geometry;
        const nextStack = [...(o.modifiers || []), newMod];
        const evaluated = evaluateModifierStack(base, nextStack);
        return { ...o, baseGeometry: base, modifiers: nextStack, geometry: evaluated };
      })
    );
    showToast(`Added ${type} modifier`);
  };

  const handleUpdateStackModifier = (modId: string, patch: Partial<ModifierItem>) => {
    if (!selectedObject) return;
    setObjects((prev) =>
      prev.map((o) => {
        if (o.id !== selectedObject.id) return o;
        const base = o.baseGeometry || o.geometry;
        const nextStack = (o.modifiers || []).map((m) => (m.id === modId ? { ...m, ...patch } : m));
        const evaluated = evaluateModifierStack(base, nextStack);
        return { ...o, baseGeometry: base, modifiers: nextStack, geometry: evaluated };
      })
    );
  };

  const handleMoveStackModifier = (modId: string, dir: -1 | 1) => {
    if (!selectedObject) return;
    commitObjects((prev) =>
      prev.map((o) => {
        if (o.id !== selectedObject.id || !o.modifiers) return o;
        const idx = o.modifiers.findIndex((m) => m.id === modId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= o.modifiers.length) return o;
        const nextStack = [...o.modifiers];
        const [item] = nextStack.splice(idx, 1);
        nextStack.splice(target, 0, item);
        const base = o.baseGeometry || o.geometry;
        const evaluated = evaluateModifierStack(base, nextStack);
        return { ...o, baseGeometry: base, modifiers: nextStack, geometry: evaluated };
      })
    );
  };

  const handleRemoveStackModifier = (modId: string) => {
    if (!selectedObject) return;
    commitObjects((prev) =>
      prev.map((o) => {
        if (o.id !== selectedObject.id) return o;
        const base = o.baseGeometry || o.geometry;
        const nextStack = (o.modifiers || []).filter((m) => m.id !== modId);
        const evaluated = evaluateModifierStack(base, nextStack);
        return { ...o, baseGeometry: nextStack.length > 0 ? base : undefined, modifiers: nextStack, geometry: evaluated };
      })
    );
    showToast('Removed modifier');
  };

  const handleApplyAllStackModifiers = () => {
    if (!selectedObject) return;
    commitObjects((prev) =>
      prev.map((o) =>
        o.id === selectedObject.id ? { ...o, baseGeometry: undefined, modifiers: [] } : o
      )
    );
    showToast('Applied modifier stack');
  };

  // Lighting preset switcher
  const handleSelectLightingPreset = (id: LightingPresetId) => {
    const p = getLightingPreset(id);
    setSettings((s) => ({
      ...s,
      lights: { ...p.lights },
      render: {
        ...s.render,
        lightingPreset: p.id,
        environment: p.environment,
        backgroundHex: p.backgroundHex,
        exposure: p.exposure,
        envMapIntensity: p.envMapIntensity,
        bloomEnabled: p.bloomEnabled,
        bloomStrength: p.bloomStrength,
        bloomThreshold: p.bloomThreshold,
      },
    }));
    showToast(`Lighting: ${p.label}`);
  };

  // Scratch Builder spawn helpers
  const spawnBuiltObject = (obj: SceneObject) => {
    commitObjects((prev) => [...prev, obj]);
    setSelectedId(obj.id);
    showToast(`Spawned ${obj.name}`);
  };
  const handleSpawnArchLid = (w = 2.0, d = 1.4, t = 0.09) => spawnBuiltObject(generateArchLidObject(w, d, t));
  const handleSpawnPlankWall = (w = 2.1, h = 1.0, rows = 4) => spawnBuiltObject(generatePlankWallObject(w, h, rows));
  const handleSpawnLathe = (style: 'goblet' | 'vase' | 'bottle') => spawnBuiltObject(generateLatheObject(style));
  const handleSpawnBand = (style: 'iron' | 'leather' | 'brass', r = 0.72, w = 0.16, rivets = 9) =>
    spawnBuiltObject(generateRivetedBandObject(style, r, w, rivets));
  const handleSpawnCurve = (style: 'handle' | 'rope' | 'tentacle', radius = 0.045, curl = 1.0) =>
    spawnBuiltObject(generateCurveTubeObject(style, radius, curl));

  const handleBooleanOp = (cutterId: string, op: BooleanOp) => {
    if (!selectedObject || selectedObject.kind !== 'mesh') return;
    const cutter = objects.find((o) => o.id === cutterId && o.kind === 'mesh');
    if (!cutter) return;
    try {
      const result = performBooleanOp(selectedObject, cutter, op);
      if (!result) {
        showToast('Boolean produced empty geometry');
        return;
      }
      handleGeometryCommit(selectedObject.id, result);
      showToast(`Applied boolean ${op}`);
    } catch {
      showToast('Boolean failed — try simpler meshes');
    }
  };

  const handleDeleteById = (id: string) => {
    const toRemove = collectSubtreeIds(objectsRef.current, id);
    commitObjects((prev) => {
      const ids = collectSubtreeIds(prev, id);
      return prev.filter((o) => !ids.has(o.id));
    });
    if (selectedId && toRemove.has(selectedId)) setSelectedId(null);
    showToast('Deleted object');
  };

  const handleExportGLB = async () => {
    if (objects.length === 0) return;
    try {
      await exportSceneToGLB(objects, projectName);
      showToast('Exported .glb model');
    } catch {
      showToast('Could not export .glb');
    }
  };

  const handleExportOBJ = () => {
    if (objects.length === 0) return;
    exportSceneToOBJ(objects, projectName);
    showToast('Exported .obj model');
  };

  const handleExportBlenderPy = () => {
    if (objects.length === 0) return;
    exportSceneToBlenderPy(objects, projectName);
    showToast('Exported Blender .py script');
  };

  const handleCapturePNG = async () => {
    await viewportRef.current?.capturePNG(projectName, 2, settings.render.transparentCapture);
    showToast('Captured PNG render');
  };

  const handleCaptureTurntable = async () => {
    showToast('Recording 360° turntable...');
    const fmt = await viewportRef.current?.captureTurntableVideo(projectName);
    showToast(`Saved turntable (${fmt?.toUpperCase()})`);
  };

  const handleImportFile = async (file: File) => {
    try {
      const imported = await importModelFile(file);
      if (imported.length === 0) return showToast('No meshes found in file');
      commitObjects((prev) => [...prev, ...imported]);
      setSelectedId(imported[0].id);
      viewportRef.current?.setCameraPreset('reset');
      showToast(`Imported ${imported.length} mesh${imported.length > 1 ? 'es' : ''}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import model');
    }
  };

  // Build fuzzy Command Palette list covering all 42 tools
  const commands = useMemo<CommandItem[]>(() => [
    { id: 'c_bonda', label: 'Open Bonda Tutorial Guide', group: 'Help', run: () => { setBondaOpen(true); setBondaStep(0); setBondaInvite(false); markBondaSeen(); } },
    { id: 'c_pie', label: 'Open Quick Pie Menu', group: 'Tools', shortcut: 'Tab', run: () => setPieOpen(true) },
    { id: 'c_assets', label: 'Toggle Asset Browser Shelf', group: 'Builders', run: () => setAssetBrowserOpen((v) => !v) },
    { id: 'c_cube', label: 'Add Default Cube', group: 'Create', run: handleSpawnDefaultCube },
    { id: 'c_ai', label: 'Open AI Suite (Build, Materials, Lighting, Crew)', group: 'AI', run: () => setAiOpen(true) },
    { id: 'c_com', label: 'Open Community Hub (Assets, People, Comments)', group: 'Community', run: () => { setCommunityDraft(null); setCommunityOpen(true); } },
    { id: 'c_sph', label: 'Add Sculpt Sphere', group: 'Create', run: () => handleAddPrimitive('sphere', true) },
    { id: 'c_grp', label: 'Add Collection Group', group: 'Create', run: handleAddGroup },
    { id: 'c_bld_lid', label: 'Builder: Curved Arch', group: 'Builders', run: () => handleSpawnArchLid() },
    { id: 'c_bld_wall', label: 'Builder: Beveled Plank Wall', group: 'Builders', run: () => handleSpawnPlankWall() },
    { id: 'c_bld_gob', label: 'Builder: Lathe Vessel', group: 'Builders', run: () => handleSpawnLathe('goblet') },
    { id: 'c_bld_band', label: 'Builder: Riveted Iron Band', group: 'Builders', run: () => handleSpawnBand('iron') },
    { id: 'c_bld_rope', label: 'Builder: Curve Coil Tube', group: 'Builders', run: () => handleSpawnCurve('rope') },
    { id: 'c_l_pt', label: 'Add Point Light', group: 'Lights', run: () => handleAddLight('point') },
    { id: 'c_l_sp', label: 'Add Spot Light', group: 'Lights', run: () => handleAddLight('spot') },
    { id: 'c_l_su', label: 'Add Sun Light', group: 'Lights', run: () => handleAddLight('sun') },
    ...LIGHTING_PRESETS.map((lp) => ({
      id: `c_lp_${lp.id}`,
      label: `Lighting: ${lp.label}`,
      group: 'Lighting Presets',
      run: () => handleSelectLightingPreset(lp.id),
    })),
    { id: 'c_move', label: 'Move Tool', group: 'Transform', shortcut: 'G', run: () => handleLeftShelfTool('object', 'translate', 'translate') },
    { id: 'c_rot', label: 'Rotate Tool', group: 'Transform', shortcut: 'R', run: () => handleLeftShelfTool('object', 'rotate', 'rotate') },
    { id: 'c_scl', label: 'Scale Tool', group: 'Transform', shortcut: 'S', run: () => handleLeftShelfTool('object', 'scale', 'scale') },
    { id: 'c_cur', label: '3D Cursor Placement', group: 'Tools', run: () => setActiveTool('cursor') },
    { id: 'c_rul', label: 'Measure Ruler (2-point)', group: 'Tools', run: () => { setActiveTool('measure'); setSettings((s) => ({ ...s, showRuler: true })); } },
    { id: 'c_paint', label: 'Texture Paint Mode', group: 'Mode', run: () => { setMode('paint'); setActiveSection('sculpt'); } },
    { id: 'c_edit', label: 'Edit Vertices Mode', group: 'Mode', run: () => { setMode('edit'); setActiveSection('edit'); } },
    { id: 'c_sub', label: 'Modifier: Subdivide', group: 'Edit', run: () => handleApplyModifier('subdivide') },
    { id: 'c_ext', label: 'Modifier: Extrude', group: 'Edit', run: () => handleApplyModifier('extrude') },
    { id: 'c_ins', label: 'Modifier: Inset', group: 'Edit', run: () => handleApplyModifier('inset') },
    { id: 'c_bev', label: 'Modifier: Bevel', group: 'Edit', run: () => handleApplyModifier('bevel') },
    { id: 'c_arr', label: 'Modifier: Array', group: 'Edit', run: () => handleApplyModifier('array') },
    { id: 'c_mir', label: 'Modifier: Mirror', group: 'Edit', run: () => handleApplyModifier('mirror') },
    { id: 'c_sol', label: 'Modifier: Solidify', group: 'Edit', run: () => handleApplyModifier('solidify') },
    { id: 'c_knf', label: 'Knife Slice Plane', group: 'Edit', run: () => handleApplyModifier('knifeSlice') },
    { id: 'c_lpc', label: 'Edge Loop Cut', group: 'Edit', run: () => handleApplyModifier('loopCut') },
    { id: 'c_wld', label: 'Weld Vertices', group: 'Edit', run: () => handleApplyModifier('weld') },
    { id: 'c_rem', label: 'Auto-Remesh Selected', group: 'Sculpt', run: () => handleApplyModifier('remesh') },
    { id: 'c_glb', label: 'Export .GLB Model', group: 'Export', run: handleExportGLB },
    { id: 'c_obj', label: 'Export .OBJ Model', group: 'Export', run: handleExportOBJ },
    { id: 'c_py', label: 'Export Blender .PY Script', group: 'Export', run: handleExportBlenderPy },
    { id: 'c_png', label: 'Capture High-Res PNG Render', group: 'Render', run: handleCapturePNG },
    { id: 'c_vid', label: 'Record Turntable Video', group: 'Render', run: handleCaptureTurntable },
    { id: 'c_play', label: 'Play / Pause Timeline', group: 'Animation', shortcut: 'Space', run: () => setTimeline((t) => ({ ...t, playing: !t.playing })) },
    { id: 'c_key', label: 'Insert Keyframe', group: 'Animation', run: handleAddKeyframe },
    { id: 'c_col', label: 'Toggle Roblox Collision Box', group: 'Roblox', run: () => setSettings((s) => ({ ...s, collisionPreview: s.collisionPreview === 'box' ? 'off' : 'box' })) },
  ], [objects, selectedObject, chestLidAngle, settings.remeshTargetTris, projectName]);

  const sharedPanelProps = {
    objects,
    selectedObject,
    transformMode,
    sculptBrush,
    cursorPos,
    measureResult,
    chestLidAngle,
    hasChest,
    settings,
    stats,
    onSelectObject: setSelectedId,
    onToggleVisibility: (id: string) =>
      setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o))),
    onAddPrimitive: handleAddPrimitive,
    onAddLight: handleAddLight,
    onAddGroup: handleAddGroup,
    onTransformModeChange: (tm: TransformMode) => { setTransformMode(tm); setActiveTool(tm); },
    onUpdateObject: handleUpdateObject,
    onUpdateMaterial: handleUpdateMaterial,
    onDuplicate: handleDuplicate,
    onDuplicateLinked: handleDuplicateLinked,
    onMirrorX: handleMirrorX,
    onSnapGround: handleSnapGround,
    onSetOrigin: handleSetOrigin,
    onDelete: () => selectedId && handleDeleteById(selectedId),
    onClearScene: () => { commitObjects(() => []); setSelectedId(null); showToast('Cleared scene'); },
    onSculptBrushChange: (b: SculptBrush) => { setSculptBrush(b); setMode('sculpt'); },
    onInvertMask: handleInvertMask,
    onClearMask: handleClearMask,
    onApplyModifier: handleApplyModifier,
    onAddStackModifier: handleAddStackModifier,
    onUpdateStackModifier: handleUpdateStackModifier,
    onMoveStackModifier: handleMoveStackModifier,
    onRemoveStackModifier: handleRemoveStackModifier,
    onApplyAllStackModifiers: handleApplyAllStackModifiers,
    onBooleanOp: handleBooleanOp,
    onEnterPaintMode: () => { setMode('paint'); setActiveTool('select'); showToast('Texture Paint active'); },
    onChestLidAngleChange: handleChestLidAngleChange,
    onSelectLightingPreset: handleSelectLightingPreset,
    onSpawnArchLid: handleSpawnArchLid,
    onSpawnPlankWall: handleSpawnPlankWall,
    onSpawnLathe: handleSpawnLathe,
    onSpawnBand: handleSpawnBand,
    onSpawnCurve: handleSpawnCurve,
    onUpdateSettings: (patch: Partial<StudioSettings>) => setSettings((prev) => ({ ...prev, ...patch })),
    onUpdateCursor: setCursorPos,
    onCameraPreset: (preset: CameraPreset) => viewportRef.current?.setCameraPreset(preset),
    onExportGLB: handleExportGLB,
    onExportOBJ: handleExportOBJ,
    onExportBlenderPy: handleExportBlenderPy,
    onCapturePNG: handleCapturePNG,
    onCaptureTurntable: handleCaptureTurntable,
    onImportFile: handleImportFile,
  };

  const pieSlices: PieSlice[] = [
    { id: 'p_obj', label: 'Object', Icon: Move, active: mode === 'object', onSelect: () => handleModeChange('object') },
    { id: 'p_edit', label: 'Edit', Icon: Pentagon, active: mode === 'edit', onSelect: () => { handleModeChange('edit'); setRightSidebarOpen(true); } },
    { id: 'p_scu', label: 'Sculpt', Icon: Paintbrush, active: mode === 'sculpt', onSelect: () => { handleModeChange('sculpt'); setRightSidebarOpen(true); } },
    { id: 'p_pnt', label: 'Paint', Icon: Palette, active: mode === 'paint', onSelect: () => { handleModeChange('paint'); setRightSidebarOpen(true); } },
    { id: 'p_bld', label: 'Builders', Icon: Hammer, active: activeSection === 'builders', onSelect: () => { setActiveSection('builders'); setRightSidebarOpen(true); } },
    { id: 'p_lgt', label: 'Lighting', Icon: Sun, active: activeSection === 'lighting', onSelect: () => { setActiveSection('lighting'); setRightSidebarOpen(true); } },
    { id: 'p_ast', label: 'Assets', Icon: Box, active: assetBrowserOpen, onSelect: () => setAssetBrowserOpen((v) => !v) },
    { id: 'p_exp', label: 'Export', Icon: Download, active: activeSection === 'export', onSelect: () => { setActiveSection('export'); setRightSidebarOpen(true); } },
  ];

  const isBlenderLayout = settings.layout === 'blender-split';
  const isDrawerLayout = settings.layout === 'compact-drawers';

  // Project library actions
  const handleCreateProject = async () => {
    const id = createProjectId();
    const freshName = `Untitled ${projects.length + 1}`;
    const starter = [createPrimitiveObject('box', 0, false)];
    await saveProject({ id, name: freshName, updatedAt: Date.now(), objects: starter, keyframes: [] });
    setProjectId(id); setProjectName(freshName); setObjects(starter); setSelectedId(starter[0].id);
    setTimeline((t) => ({ ...t, currentFrame: 1, playing: false, keyframes: [] }));
    setUndoStack([]); setRedoStack([]); setProjects(await listProjects());
    viewportRef.current?.setCameraPreset('reset');
    showToast(`Created ${freshName}`);
  };
  const handleSelectProject = async (id: string) => {
    const loaded = await getProject(id);
    if (!loaded) return;
    setProjectId(loaded.id); setProjectName(loaded.name); setObjects(loaded.objects);
    setSelectedId(loaded.objects[0]?.id ?? null); setUndoStack([]); setRedoStack([]);
    setChestLidAngle(typeof loaded.chestLidAngle === 'number' ? loaded.chestLidAngle : -52);
    setTimeline((t) => ({
      ...t,
      currentFrame: 1,
      playing: false,
      keyframes: loaded.keyframes ? loaded.keyframes : [],
    }));
    saveActiveProjectId(loaded.id); viewportRef.current?.setCameraPreset('reset');
  };
  const handleDuplicateProject = async (id: string) => {
    const src = await getProject(id);
    if (!src) return;
    await saveProject({ id: createProjectId(), name: `${src.name} Copy`, updatedAt: Date.now(), objects: cloneSceneObjects(src.objects) });
    setProjects(await listProjects()); showToast('Duplicated project');
  };
  const handleDeleteProject = async (id: string) => {
    if (projects.length <= 1) return;
    await deleteProject(id);
    const remaining = await listProjects();
    setProjects(remaining);
    if (id === projectId && remaining.length > 0) await handleSelectProject(remaining[0].id);
    showToast('Deleted project');
  };

  return (
    <div
      className="h-[100dvh] w-screen max-w-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <StudioTopBar
        projectName={projectName}
        mode={mode}
        layout={settings.layout}
        activeSection={activeSection}
        shading={settings.shading}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        rightSidebarOpen={rightSidebarOpen}
        onToggleRightSidebar={() => setRightSidebarOpen((v) => !v)}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenBonda={() => { setBondaOpen(true); setBondaStep(0); setBondaInvite(false); markBondaSeen(); }}
        onOpenAI={() => setAiOpen(true)}
        onOpenCommunity={() => { setCommunityDraft(null); setCommunityOpen(true); }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onModeChange={handleModeChange}
        onWorkspaceTab={handleWorkspaceTab}
        onOpenInstall={(dev) => {
          if (dev) setInstallDrawerDevice(dev);
          setInstallDrawerOpen(true);
        }}
        onOpenExport={() => {
          setActiveSection('export');
          if (isBlenderLayout) setRightSidebarOpen(true);
          else setPanelOpen(true);
        }}
        onLoadModel={(name, content) => {
          try {
            const parsed = JSON.parse(content) as AssetBlueprint;
            if (parsed && Array.isArray(parsed.parts)) {
              const built = blueprintToSceneObjects(parsed);
              setObjects(built.objects);
              setProjectName(parsed.title || name.replace(/\.[^/.]+$/, ''));
              setSelectedId(built.rootId);
              showToast(`Loaded "${name}" from Google Drive`);
              return;
            }
          } catch {
            // Not a blueprint JSON
          }
          showToast(`Loaded ${name} from Google Drive`);
        }}
      />

      {/* Main split workspace row: Resizable Left | Center Viewport | Resizable Right */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {isBlenderLayout && (
          <>
            <div
              className="shrink-0 h-full border-r z-20 w-[42px] md:w-[var(--left-panel-w)]"
              style={{
                ['--left-panel-w' as string]: `${Math.max(40, settings.leftPanelWidth)}px`,
                borderColor: 'var(--border-hairline)',
              } as CSSProperties}
            >
              <BlenderLeftShelf
                mode={mode}
                activeTool={activeTool}
                transformMode={transformMode}
                sculptBrush={sculptBrush}
                onSelectTool={handleLeftShelfTool}
                onQuickAdd={() => { setActiveSection('create'); setRightSidebarOpen(true); }}
              />
            </div>
            <div
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize left tool rail"
              onPointerDown={(e) => startResize('left', e)}
              className="hidden md:block panel-resizer w-1 shrink-0 h-full z-20"
              style={{ backgroundColor: 'transparent' }}
            />
          </>
        )}

        {isDrawerLayout && (
          <aside
            className="w-11 sm:w-12 shrink-0 border-r flex flex-col items-center py-1.5 gap-1 z-20 overflow-y-auto studio-scroll"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            {DOCK_ITEMS.map(({ id, label, Icon, modeHint }) => {
              const active = panelOpen && activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => {
                    if (modeHint) setMode(modeHint);
                    if (panelOpen && activeSection === id) setPanelOpen(false);
                    else { setActiveSection(id); setPanelOpen(true); }
                  }}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                    active ? '' : 'studio-btn-hover'
                  }`}
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </aside>
        )}

        {/* Center Viewport column */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {isBlenderLayout && (
            <BlenderViewportHeader
              mode={mode}
              settings={settings}
              onModeChange={handleModeChange}
              onOpenAdd={() => { setActiveSection('create'); setRightSidebarOpen(true); }}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              onCameraPreset={(preset) => viewportRef.current?.setCameraPreset(preset)}
            />
          )}

          <main className="relative flex-1 min-h-0 overflow-hidden">
            <Viewport3D
              ref={viewportRef}
              objects={objects}
              selectedId={selectedId}
              mode={mode}
              activeTool={activeTool}
              transformMode={transformMode}
              sculptBrush={sculptBrush}
              cursorPos={cursorPos}
              settings={settings}
              onSelect={setSelectedId}
              onCursorMove={setCursorPos}
              onMeasureChange={setMeasureResult}
              onTransformCommit={handleTransformCommit}
              onGeometryCommit={handleGeometryCommit}
              onPaintCommit={handlePaintCommit}
              onStatsChange={setStats}
              onCameraQuatChange={setCameraQuat}
              onFpsChange={setFps}
            />

            {/* Top-left compact viewport readout with live FPS counter */}
            <div
              className="pointer-events-none absolute top-2.5 left-2.5 z-10 studio-hud rounded-xl px-2.5 py-1.5 shadow-sm max-w-[calc(100%-6.25rem)] flex flex-col gap-0.5 text-[10px] leading-tight"
              style={{ color: 'var(--text-secondary)' }}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  User Perspective
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const presets = [30, 60, 120, 144, 0];
                    const cur = settings.render.fpsLimit ?? 60;
                    const idx = presets.indexOf(cur);
                    const next = presets[(idx + 1) % presets.length];
                    setSettings((prev) => ({ ...prev, render: { ...prev.render, fpsLimit: next } }));
                    showToast(`FPS Limit: ${next === 0 ? 'Max' : next}`);
                  }}
                  title="Click to cycle FPS limit (30 / 60 / 120 / 144 / Max)"
                  className="pointer-events-auto font-mono font-bold tabular-nums text-[9.5px] px-1.5 py-0.5 rounded cursor-pointer transition-colors hover:brightness-110"
                  style={{
                    color: fps >= 50 ? '#22c55e' : fps >= 28 ? '#f59e0b' : '#ef4444',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  {fps} / {(settings.render.fpsLimit ?? 60) === 0 ? 'Max' : settings.render.fpsLimit ?? 60} FPS
                </button>
              </div>
              <span className="truncate font-mono text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                ({stats.objectCount}) {stats.triangleCount.toLocaleString()} tris · {selectedObject ? selectedObject.name : 'No Selection'}
              </span>
              {measureResult.distance !== null && (
                <span className="font-mono font-medium" style={{ color: '#38bdf8' }}>
                  Ruler: {measureResult.distance.toFixed(3)} m
                </span>
              )}
              {stats.overRobloxLimit && (
                <span className="font-semibold truncate" style={{ color: 'var(--danger)' }}>
                  Over Roblox 20k tri limit ({stats.maxMeshTriangles.toLocaleString()})
                </span>
              )}
            </div>

            {/* Floating website install prompt button (hidden once installed) */}
            <PWAInstallButton variant="floating" />

            {/* Top-right interactive 3D XYZ Axis Triad Gizmo */}
            {isBlenderLayout && (
              <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-center gap-1.5">
                <AxisTriad
                  quat={cameraQuat}
                  onSelectView={(preset) => viewportRef.current?.setCameraPreset(preset)}
                />
                <button
                  type="button"
                  title="Reset Camera"
                  aria-label="Reset Camera"
                  onClick={() => viewportRef.current?.setCameraPreset('reset')}
                  className="studio-hud w-7 h-7 sm:w-6 sm:h-6 rounded-full shadow-sm flex items-center justify-center cursor-pointer transition-transform active:scale-95 studio-btn-hover"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <RotateCcw className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                </button>
              </div>
            )}

            {/* Compact floating Radial Pie button for phones */}
            {settings.showRadialButton && (
              <button
                type="button"
                aria-label="Open Pie Menu"
                title="Quick Radial Menu (Tab / Q)"
                onClick={() => setPieOpen(true)}
                className="studio-hud absolute bottom-3 right-3 z-10 w-10 h-10 sm:w-9 sm:h-9 rounded-full shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95 studio-btn-hover"
                style={{ color: 'var(--accent)' }}
              >
                <Disc className="w-4 h-4" />
              </button>
            )}

            {/* Empty scene card */}
            {objects.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10 p-4">
                <div
                  className="pointer-events-auto studio-hud rounded-2xl p-5 text-center max-w-xs w-full"
                  style={{ boxShadow: 'var(--shadow-overlay)' }}
                >
                  <p className="text-xs font-semibold mb-1">Empty Scene</p>
                  <p className="text-[11px] mb-3" style={{ color: 'var(--text-muted)' }}>
                    Add a primitive from the toolbar or spawn a Default Cube.
                  </p>
                  <button
                    type="button"
                    onClick={handleSpawnDefaultCube}
                    className="h-8 px-4 rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-110 active:scale-[0.98]"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    Add Default Cube
                  </button>
                </div>
              </div>
            )}

            {/* Thumb bar collapsible bottom sheet */}
            {settings.layout === 'thumb-bar' && panelOpen && (
              <div
                className="absolute bottom-0 left-0 right-0 z-20 rounded-t-2xl border-t flex flex-col max-h-[54vh] studio-pop"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  boxShadow: 'var(--shadow-overlay)',
                }}
              >
                <div className="w-10 h-1 rounded-full mx-auto mt-2 shrink-0" style={{ backgroundColor: 'var(--border-strong)' }} />
                <div className="flex items-center justify-between px-3.5 py-1.5 border-b shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <span className="text-xs font-semibold capitalize">{activeSection}</span>
                  <button
                    type="button"
                    aria-label="Close panel"
                    onClick={() => setPanelOpen(false)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3 overflow-y-auto studio-scroll">
                  <ToolPanels {...sharedPanelProps} section={activeSection} />
                </div>
              </div>
            )}

            {/* Compact drawers floating right sheet */}
            {isDrawerLayout && panelOpen && (
              <aside
                className="absolute top-2.5 right-2.5 bottom-2.5 w-[min(300px,84vw)] z-20 rounded-2xl border flex flex-col overflow-hidden studio-pop"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-overlay)',
                }}
              >
                <div className="flex items-center justify-between px-3.5 py-2 border-b shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
                  <span className="text-xs font-semibold capitalize">{activeSection}</span>
                  <button
                    type="button"
                    aria-label="Close panel"
                    onClick={() => setPanelOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer studio-btn-hover"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3 overflow-y-auto studio-scroll flex-1">
                  <ToolPanels {...sharedPanelProps} section={activeSection} />
                </div>
              </aside>
            )}
          </main>
        </div>

        {/* Resizable Right Outliner + Properties Sidebar (overlay drawer on <md, docked split on md+) */}
        {isBlenderLayout && rightSidebarOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setRightSidebarOpen(false)}
              className="md:hidden absolute inset-0 z-30 bg-black/40 backdrop-blur-[2px]"
            />
            <div
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize right sidebar"
              onPointerDown={(e) => startResize('right', e)}
              className="hidden md:block panel-resizer w-1 shrink-0 h-full z-20"
              style={{ backgroundColor: 'transparent' }}
            />
            <div
              className="absolute md:static inset-y-0 right-0 z-40 md:z-20 shrink-0 h-full border-l w-[min(320px,88vw)] md:w-[var(--right-panel-w)] shadow-2xl md:shadow-none"
              style={{
                ['--right-panel-w' as string]: `${settings.rightPanelWidth}px`,
                borderColor: 'var(--border-hairline)',
              } as CSSProperties}
            >
              <BlenderRightSidebar
                objects={objects}
                selectedId={selectedId}
                activeSection={activeSection}
                onSectionChange={setActiveSection}
                onSelectObject={setSelectedId}
                onToggleVisibility={(id) =>
                  setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)))
                }
                onToggleLock={(id) =>
                  setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, locked: !o.locked } : o)))
                }
                onToggleSolo={(id) =>
                  setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, solo: !o.solo } : o)))
                }
                onRenameObject={(id, name) =>
                  setObjects((prev) => prev.map((o) => (o.id === id ? { ...o, name } : o)))
                }
                onDeleteObjectById={handleDeleteById}
                onAddQuickCube={() => handleAddPrimitive('box', false)}
                onAddGroup={handleAddGroup}
                onClose={() => setRightSidebarOpen(false)}
                toolPanelProps={sharedPanelProps}
              />
            </div>
          </>
        )}
      </div>

      {/* Collapsible Bottom Asset Browser Shelf (closed by default) */}
      {isBlenderLayout && (
        <AssetBrowserShelf
          expanded={assetBrowserOpen}
          onToggle={() => setAssetBrowserOpen((v) => !v)}
          onSpawnArchLid={() => handleSpawnArchLid()}
          onSpawnPlankWall={() => handleSpawnPlankWall()}
          onSpawnBand={(st) => handleSpawnBand(st)}
          onSpawnLathe={(st) => handleSpawnLathe(st)}
          onSpawnCurve={(st) => handleSpawnCurve(st)}
          onSpawnPrimitive={(pr) => handleAddPrimitive(pr, false)}
        />
      )}

      {/* Collapsible Bottom Keyframe Timeline Bar */}
      {isBlenderLayout && (
        <TimelineBar
          timeline={timeline}
          expanded={timelineExpanded}
          hasChestLid={hasChest}
          chestLidAngle={chestLidAngle}
          selectedName={selectedObject?.name ?? null}
          onToggleExpand={() => setTimelineExpanded((v) => !v)}
          onUpdateTimeline={(patch) => setTimeline((t) => ({ ...t, ...patch }))}
          onSetFrame={evaluateFrame}
          onAddKeyframe={handleAddKeyframe}
          onDeleteKeyframeAtFrame={handleDeleteKeyframeAtFrame}
          onLidAngleChange={handleChestLidAngleChange}
        />
      )}

      {/* Thumb bar bottom navigation */}
      {settings.layout === 'thumb-bar' && (
        <nav
          className="shrink-0 border-t z-30 grid grid-cols-8 px-1 py-1 gap-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))',
          }}
        >
          {DOCK_ITEMS.map(({ id, label, Icon, modeHint }) => {
            const active = panelOpen && activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (modeHint) setMode(modeHint);
                  if (panelOpen && activeSection === id) setPanelOpen(false);
                  else { setActiveSection(id); setPanelOpen(true); }
                }}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? '' : 'studio-btn-hover'
                }`}
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <PieMenu open={pieOpen} onClose={() => setPieOpen(false)} slices={pieSlices} />

      <BondaGuide
        open={bondaOpen}
        showInvite={bondaInvite}
        stepIndex={bondaStep}
        onStart={() => { setBondaInvite(false); setBondaOpen(true); setBondaStep(0); markBondaSeen(); }}
        onDismissInvite={() => { setBondaInvite(false); markBondaSeen(); }}
        onClose={() => { setBondaOpen(false); markBondaSeen(); }}
        onStepChange={setBondaStep}
        onJumpTo={(section, openAssets) => {
          if (section) {
            setActiveSection(section);
            if (isBlenderLayout) setRightSidebarOpen(true);
            else setPanelOpen(true);
          }
          if (openAssets) setAssetBrowserOpen(true);
          setBondaOpen(false);
        }}
      />

      <CommandPalette open={commandOpen} commands={commands} onClose={() => setCommandOpen(false)} />

      <ProjectsModal
        open={projectsOpen}
        activeProjectId={projectId}
        activeProjectName={projectName}
        projects={projects}
        onClose={() => setProjectsOpen(false)}
        onRenameActive={(nextName) => { setProjectName(nextName); showToast('Renamed project'); }}
        onCreateNew={handleCreateProject}
        onSelectProject={handleSelectProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
        onImportFile={handleImportFile}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-12 sm:top-11 left-1/2 -translate-x-1/2 z-50 studio-hud rounded-xl px-3.5 py-1.5 text-[11px] font-medium shadow-lg max-w-[calc(100vw-2rem)] truncate studio-pop"
          style={{ color: 'var(--text-primary)' }}
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />

      <AIStudioModal
        open={aiOpen}
        sceneContext={`${stats.objectCount} objects, ${stats.triangleCount} tris, lighting: ${settings.render.lightingPreset}, selected: ${selectedObject ? selectedObject.name : 'none'}`}
        objectNames={objects.filter((o) => o.kind !== 'group' && o.kind !== 'light').map((o) => o.name)}
        selectedObjectName={selectedObject && selectedObject.kind !== 'group' && selectedObject.kind !== 'light' ? selectedObject.name : null}
        onClose={() => setAiOpen(false)}
        onApplyBlueprint={(bp, replaceScene) => {
          const built = blueprintToSceneObjects(bp);
          setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objects)]);
          setRedoStack([]);
          if (replaceScene) {
            setObjects(built.objects);
            setProjectName(bp.title);
          } else {
            setObjects((prev) => [...prev, ...built.objects]);
          }
          setSelectedId(built.rootId);
          viewportRef.current?.setCameraPreset('reset');
          showToast(`${replaceScene ? 'Loaded' : 'Added'} "${bp.title}" (${built.objects.length - 1} parts)`);
        }}
        onShareBlueprint={(bp) => {
          setCommunityDraft(bp);
          setCommunityOpen(true);
        }}
        onApplyMaterials={(palette: AIMaterialPalette, scope) => {
          const swatches = [palette.primary, palette.secondary, palette.accent];
          let idx = 0;
          commitObjects((prev) =>
            prev.map((o) => {
              if (o.kind === 'group' || o.kind === 'light') return o;
              if (scope === 'selected' && o.id !== selectedId) return o;
              const s = swatches[idx % swatches.length];
              idx += 1;
              return {
                ...o,
                material: {
                  ...o.material,
                  color: s.color,
                  roughness: s.roughness,
                  metalness: s.metalness,
                  preset: s.preset,
                  clearcoat: s.clearcoat,
                  emissive: s.emissive,
                  emissiveIntensity: s.emissiveIntensity,
                  flatShading: s.flatShading,
                  normalMode: s.flatShading ? 'flat' : 'auto',
                },
              };
            })
          );
          showToast(`Applied "${palette.name}" materials`);
        }}
        onApplyLighting={(rig: AILightingRig) => {
          setSettings((prev) => ({
            ...prev,
            lights: { ...rig.lights },
            render: {
              ...prev.render,
              environment: rig.environment,
              backgroundHex: rig.backgroundHex,
              exposure: rig.exposure,
              envMapIntensity: rig.envMapIntensity,
              bloomEnabled: rig.bloomEnabled,
              bloomStrength: rig.bloomStrength,
            },
          }));
          showToast(`Applied "${rig.name}" lighting`);
        }}
        onApplyModifiers={(stack: AIModifierStack) => {
          if (!selectedObject || selectedObject.kind === 'group' || selectedObject.kind === 'light') return;
          const newItems: ModifierItem[] = stack.modifiers.map((m) => ({
            id: makeModifierId(m.type),
            type: m.type,
            enabled: true,
            amount: m.amount,
            count: m.count,
            axis: m.axis || 'x',
          }));
          commitObjects((prev) =>
            prev.map((o) => {
              if (o.id !== selectedObject.id) return o;
              const base = o.baseGeometry ?? o.geometry;
              const nextStack = [...(o.modifiers ?? []), ...newItems];
              const evaluated = evaluateModifierStack(base, nextStack);
              return {
                ...o,
                baseGeometry: base,
                modifiers: nextStack,
                geometry: evaluated,
              };
            })
          );
          setActiveSection('edit');
          setRightSidebarOpen(true);
          showToast(`Applied "${stack.name}" modifiers`);
        }}
      />

      <CommunityModal
        open={communityOpen}
        sceneObjects={objects}
        projectName={projectName}
        draftBlueprint={communityDraft}
        onClearDraft={() => setCommunityDraft(null)}
        onClose={() => setCommunityOpen(false)}
        onLoadAsset={(bp, replaceScene) => {
          const built = blueprintToSceneObjects(bp);
          setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneSceneObjects(objects)]);
          setRedoStack([]);
          if (replaceScene) {
            setObjects(built.objects);
            setProjectName(bp.title);
          } else {
            setObjects((prev) => [...prev, ...built.objects]);
          }
          setSelectedId(built.rootId);
          viewportRef.current?.setCameraPreset('reset');
          showToast(`Loaded "${bp.title}" from Community`);
        }}
        onToast={showToast}
      />

      <InstallSlideoutDrawer
        isOpen={installDrawerOpen}
        onClose={() => setInstallDrawerOpen(false)}
        defaultDevice={installDrawerDevice}
      />
    </div>
  );
}
