import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  applySculptBrush,
  buildWeldData,
  countGeometryTriangles,
  countGeometryVertices,
  deserializeGeometry,
  getEditableHandles,
  moveVertexGroup,
  ROBLOX_MESH_TRIANGLE_LIMIT,
  serializeGeometry,
  type WeldData,
} from '../lib/geometryOps';
import { applyNormalShading } from '../lib/modifiers';
import {
  createEnvironmentTexture,
  createPaintCanvas,
  getCustomDataUrlTexture,
  getMatcapTexture,
  getProceduralTextureSet,
  paintOnCanvas,
} from '../lib/textures';
import { recordTurntableVideo, sanitizeFileName, triggerDownload } from '../lib/io';
import type {
  ActiveTool,
  AppMode,
  CameraPreset,
  MeasureResult,
  QualityTier,
  SceneObject,
  SceneStats,
  SculptBrush,
  SerializedGeometry,
  StudioSettings,
  ThemeId,
  TransformMode,
} from '../types';

export interface Viewport3DHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  capturePNG: (projectName: string, scale?: number, transparent?: boolean) => Promise<void>;
  captureTurntableVideo: (projectName: string) => Promise<'mp4' | 'webm' | 'png'>;
}

interface Viewport3DProps {
  objects: SceneObject[];
  selectedId: string | null;
  mode: AppMode;
  activeTool: ActiveTool;
  transformMode: TransformMode;
  sculptBrush: SculptBrush;
  cursorPos: [number, number, number];
  settings: StudioSettings;
  onSelect: (id: string | null) => void;
  onCursorMove: (pos: [number, number, number]) => void;
  onMeasureChange: (res: MeasureResult) => void;
  onTransformCommit: (
    id: string,
    next: {
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    }
  ) => void;
  onGeometryCommit: (id: string, nextGeo: SerializedGeometry) => void;
  onPaintCommit: (id: string, paintedDataUrl: string) => void;
  onStatsChange: (stats: SceneStats) => void;
  onCameraQuatChange?: (q: [number, number, number, number]) => void;
  onFpsChange?: (fps: number) => void;
}

interface ThemeVisuals {
  bg: string;
  gridMajor: string;
  gridMinor: string;
  accent: number;
}

const THEME_VISUALS: Record<ThemeId, ThemeVisuals> = {
  'dark-studio': { bg: '#14171c', gridMajor: '#3e4654', gridMinor: '#232933', accent: 0xf59e0b },
  'light-clean': { bg: '#eef1f5', gridMajor: '#b0bac9', gridMinor: '#d3d9e3', accent: 0x2563eb },
  'blender-gray': { bg: '#2d2d2d', gridMajor: '#585858', gridMinor: '#3c3c3c', accent: 0xe87a2a },
};

const CAM_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  reset: { pos: new THREE.Vector3(3.45, 2.45, 3.95), target: new THREE.Vector3(0, 0.78, 0) },
  front: { pos: new THREE.Vector3(0, 1.05, 4.9), target: new THREE.Vector3(0, 0.78, 0) },
  back: { pos: new THREE.Vector3(0, 1.05, -4.9), target: new THREE.Vector3(0, 0.78, 0) },
  left: { pos: new THREE.Vector3(-4.9, 1.05, 0), target: new THREE.Vector3(0, 0.78, 0) },
  side: { pos: new THREE.Vector3(4.9, 1.05, 0), target: new THREE.Vector3(0, 0.78, 0) },
  top: { pos: new THREE.Vector3(0, 5.8, 0.12), target: new THREE.Vector3(0, 0.65, 0) },
};

const _pointer = new THREE.Vector2();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _normalMat = new THREE.Matrix3();
const _plane = new THREE.Plane();
const _intersect = new THREE.Vector3();

function getQualityPixelRatio(tier: QualityTier | undefined, isSoftwareGl: boolean): number {
  if (isSoftwareGl) return 1;
  const nativeDpr = window.devicePixelRatio || 1;
  if (tier === 'light') return 0.75;
  if (tier === 'heavy') return Math.min(nativeDpr, 2.0);
  if (tier === 'ultra') return Math.max(2.0, Math.min(nativeDpr, 2.5));
  return Math.min(nativeDpr, 1.35);
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0.48)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCursorGroup(): THREE.Group {
  const grp = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.145, 24),
    new THREE.MeshBasicMaterial({ color: 0xe64848, side: THREE.DoubleSide, depthTest: false })
  );
  ring.renderOrder = 20;
  const inner = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.11, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false })
  );
  inner.renderOrder = 19;
  const crossPts = [
    new THREE.Vector3(-0.2, 0, 0), new THREE.Vector3(0.2, 0, 0),
    new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(0, 0, -0.2), new THREE.Vector3(0, 0, 0.2),
  ];
  const cross = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(crossPts),
    new THREE.LineBasicMaterial({ color: 0x222222, depthTest: false })
  );
  cross.renderOrder = 18;
  grp.add(inner, ring, cross);
  return grp;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function applyMaskVertexColors(geo: THREE.BufferGeometry, showMask: boolean): void {
  const maskAttr = geo.attributes.mask as THREE.BufferAttribute | undefined;
  const count = geo.attributes.position.count;
  if (!showMask || !maskAttr || maskAttr.count !== count) {
    if (geo.attributes.color) geo.deleteAttribute('color');
    return;
  }
  let hasAny = false;
  for (let i = 0; i < count; i++) {
    if (maskAttr.getX(i) > 0.01) {
      hasAny = true;
      break;
    }
  }
  if (!hasAny) {
    if (geo.attributes.color) geo.deleteAttribute('color');
    return;
  }
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const m = Math.max(0, Math.min(1, maskAttr.getX(i)));
    colors[i * 3] = 1 - m * 0.58;
    colors[i * 3 + 1] = 1 - m * 0.54;
    colors[i * 3 + 2] = 1 - m * 0.22;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  {
    objects,
    selectedId,
    mode,
    activeTool,
    transformMode,
    sculptBrush,
    cursorPos,
    settings,
    onSelect,
    onCursorMove,
    onMeasureChange,
    onTransformCommit,
    onGeometryCommit,
    onPaintCommit,
    onStatsChange,
    onCameraQuatChange,
    onFpsChange,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);

  const modeRef = useRef(mode);
  const activeToolRef = useRef(activeTool);
  const brushRef = useRef(sculptBrush);
  const settingsRef = useRef(settings);
  const selectedIdRef = useRef(selectedId);
  const objectsRef = useRef(objects);
  const onSelectRef = useRef(onSelect);
  const onCursorMoveRef = useRef(onCursorMove);
  const onMeasureChangeRef = useRef(onMeasureChange);
  const onTransformCommitRef = useRef(onTransformCommit);
  const onGeometryCommitRef = useRef(onGeometryCommit);
  const onPaintCommitRef = useRef(onPaintCommit);
  const onStatsChangeRef = useRef(onStatsChange);
  const onCameraQuatChangeRef = useRef(onCameraQuatChange);
  const onFpsChangeRef = useRef(onFpsChange);
  const lastQuatRef = useRef<[number, number, number, number]>([0, 0, 0, 1]);

  modeRef.current = mode;
  activeToolRef.current = activeTool;
  brushRef.current = sculptBrush;
  settingsRef.current = settings;
  selectedIdRef.current = selectedId;
  objectsRef.current = objects;
  onSelectRef.current = onSelect;
  onCursorMoveRef.current = onCursorMove;
  onMeasureChangeRef.current = onMeasureChange;
  onTransformCommitRef.current = onTransformCommit;
  onGeometryCommitRef.current = onGeometryCommit;
  onPaintCommitRef.current = onPaintCommit;
  onStatsChangeRef.current = onStatsChange;
  onCameraQuatChangeRef.current = onCameraQuatChange;
  onFpsChangeRef.current = onFpsChange;

  const isDraggingGizmoRef = useRef(false);
  const measurePtsRef = useRef<THREE.Vector3[]>([]);
  const didMountEnvRef = useRef(false);

  const apiRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    orbitControls: OrbitControls;
    transformControls: TransformControls;
    assetGroup: THREE.Group;
    nodeMap: Map<string, THREE.Object3D>;
    meshMap: Map<string, THREE.Mesh>;
    wireMap: Map<string, THREE.LineSegments>;
    outlineMap: Map<string, THREE.LineSegments>;
    weldMap: Map<string, { revision: number; weld: WeldData }>;
    paintCanvases: Map<string, { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }>;
    collisionGroup: THREE.Group;
    selectHelper: THREE.BoxHelper;
    brushRing: THREE.Mesh;
    cursorObj: THREE.Group;
    rulerLine: THREE.Line;
    vertexPoints: THREE.Points;
    vertexHandles: Array<{ groupIndex: number; x: number; y: number; z: number }>;
    grid: THREE.GridHelper;
    axisXLine: THREE.Line;
    axisZLine: THREE.Line;
    keyLight: THREE.DirectionalLight;
    fillLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    realShadowFloor: THREE.Mesh;
    shadowSizeRef: { current: number };
    lastTierRef: { current: QualityTier };
    composer: EffectComposer | null;
    bloomPass: UnrealBloomPass | null;
    bokehPass: BokehPass | null;
    isSoftwareGl: boolean;
    maxAniso: number;
    requestRender: () => void;
    renderNow: () => void;
    applyEnvPreset: (preset: StudioSettings['render']['environment']) => void;
    startCameraTransition: (pos: THREE.Vector3, target: THREE.Vector3) => void;
    rebuildEditHandles: () => void;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    setCameraPreset(preset: CameraPreset) {
      const cfg = CAM_PRESETS[preset];
      apiRef.current?.startCameraTransition(cfg.pos, cfg.target);
    },
    async capturePNG(projectName: string, scale = 2, transparent = false) {
      const api = apiRef.current;
      if (!api) return;
      const oldW = api.renderer.domElement.clientWidth || 800;
      const oldH = api.renderer.domElement.clientHeight || 600;
      const oldBg = api.scene.background;
      const oldAlpha = api.renderer.getClearAlpha();
      const oldGrid = api.grid.visible;
      const oldCursor = api.cursorObj.visible;
      const oldSel = api.selectHelper.visible;
      const oldGizmo = api.transformControls.getHelper().visible;
      const hiddenOutlines: THREE.LineSegments[] = [];
      api.outlineMap.forEach((ln) => {
        if (ln.visible) {
          ln.visible = false;
          hiddenOutlines.push(ln);
        }
      });

      if (transparent) {
        api.scene.background = null;
        api.renderer.setClearAlpha(0);
      }
      api.grid.visible = false;
      api.cursorObj.visible = false;
      api.selectHelper.visible = false;
      api.transformControls.getHelper().visible = false;

      const targetW = Math.min(2048, Math.round(oldW * scale));
      const targetH = Math.min(2048, Math.round(oldH * scale));
      api.renderer.setSize(targetW, targetH, false);
      api.camera.aspect = targetW / targetH;
      api.camera.updateProjectionMatrix();
      api.renderer.render(api.scene, api.camera);

      const dataUrl = api.renderer.domElement.toDataURL('image/png');
      const res = await fetch(dataUrl);
      triggerDownload(await res.blob(), `${sanitizeFileName(projectName)}_render.png`);

      api.scene.background = oldBg;
      api.renderer.setClearAlpha(oldAlpha);
      api.grid.visible = oldGrid;
      api.cursorObj.visible = oldCursor;
      api.selectHelper.visible = oldSel;
      api.transformControls.getHelper().visible = oldGizmo;
      hiddenOutlines.forEach((ln) => { ln.visible = true; });
      api.renderer.setSize(oldW, oldH, false);
      api.camera.aspect = oldW / oldH;
      api.camera.updateProjectionMatrix();
      api.requestRender();
    },
    async captureTurntableVideo(projectName: string) {
      const api = apiRef.current;
      if (!api) return 'png';
      const oldGizmo = api.transformControls.getHelper().visible;
      const oldSel = api.selectHelper.visible;
      api.transformControls.getHelper().visible = false;
      api.selectHelper.visible = false;
      const format = await recordTurntableVideo(
        api.renderer.domElement,
        (deltaRad) => {
          const offset = api.camera.position.clone().sub(api.orbitControls.target);
          offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, deltaRad);
          api.camera.position.copy(api.orbitControls.target).add(offset);
          api.camera.lookAt(api.orbitControls.target);
          api.renderNow();
        },
        projectName
      );
      api.transformControls.getHelper().visible = oldGizmo;
      api.selectHelper.visible = oldSel;
      api.requestRender();
      return format;
    },
  }));

  // Mount Three.js renderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextError('WebGL is unavailable on this device.');
      return;
    }

    const initialTier = settingsRef.current.render.qualityTier ?? 'balanced';
    const initialShadowSize = initialTier === 'heavy' || initialTier === 'ultra' ? 2048 : 1024;
    const initialShadowsOn = !isSoftwareGl && initialTier !== 'light';
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = settingsRef.current.render.exposure;
    renderer.setPixelRatio(getQualityPixelRatio(initialTier, isSoftwareGl));
    renderer.shadowMap.enabled = initialShadowsOn;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.domElement.className = 'studio-viewport-canvas w-full h-full block';

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const theme = THEME_VISUALS[settingsRef.current.theme];
    const initialBg = settingsRef.current.render.backgroundHex || theme.bg;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.Fog(initialBg, 18, 48);

    let currentEnvTex: THREE.Texture | null = createEnvironmentTexture(
      renderer,
      settingsRef.current.render.environment
    );
    scene.environment = currentEnvTex;

    const applyEnvPreset = (preset: StudioSettings['render']['environment']) => {
      const next = createEnvironmentTexture(renderer, preset);
      if (currentEnvTex) currentEnvTex.dispose();
      currentEnvTex = next;
      scene.environment = next;
      const bg = settingsRef.current.render.backgroundHex || THEME_VISUALS[settingsRef.current.theme].bg;
      scene.background = new THREE.Color(bg);
      scene.fog = new THREE.Fog(bg, 18, 48);
      requestRender();
    };

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.08, 120);
    camera.position.copy(CAM_PRESETS.reset.pos);

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.09;
    orbitControls.target.copy(CAM_PRESETS.reset.target);
    orbitControls.minDistance = 0.8;
    orbitControls.maxDistance = 28;
    orbitControls.maxPolarAngle = Math.PI * 0.495;
    orbitControls.update();

    if (onCameraQuatChangeRef.current) {
      const q = camera.quaternion;
      const initQ: [number, number, number, number] = [q.x, q.y, q.z, q.w];
      lastQuatRef.current = initQ;
      onCameraQuatChangeRef.current(initQ);
    }

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.75);
    const helper = transformControls.getHelper();
    scene.add(helper);

    // Three-point studio light rig
    const fillLight = new THREE.HemisphereLight(
      settingsRef.current.lights.fillColor,
      '#2a2623',
      settingsRef.current.lights.fillIntensity
    );
    scene.add(fillLight);

    const keyLight = new THREE.DirectionalLight(
      settingsRef.current.lights.keyColor,
      settingsRef.current.lights.keyIntensity
    );
    keyLight.position.set(5.2, 8.6, 4.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = initialShadowsOn;
      keyLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -4.8;
      keyLight.shadow.camera.right = 4.8;
      keyLight.shadow.camera.top = 4.8;
      keyLight.shadow.camera.bottom = -4.8;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.022;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      settingsRef.current.lights.rimColor,
      settingsRef.current.lights.rimIntensity
    );
    rimLight.position.set(-5.8, 3.8, -5.2);
    scene.add(rimLight);

    // Real directional shadow floor + soft AO contact grounding + Blender grid
    const realShadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.34, depthWrite: false })
    );
    realShadowFloor.rotation.x = -Math.PI / 2;
    realShadowFloor.position.y = 0.0015;
    realShadowFloor.receiveShadow = !isSoftwareGl;
    scene.add(realShadowFloor);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.56 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
    scene.add(shadowPlane);

    const grid = new THREE.GridHelper(18, 18, theme.gridMajor, theme.gridMinor);
    grid.position.y = 0.001;
    scene.add(grid);

    const axisXLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-9, 0.004, 0),
        new THREE.Vector3(9, 0.004, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0xd94848, transparent: true, opacity: 0.78 })
    );
    scene.add(axisXLine);

    const axisZLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.004, -9),
        new THREE.Vector3(0, 0.004, 9),
      ]),
      new THREE.LineBasicMaterial({ color: 0x67b33a, transparent: true, opacity: 0.78 })
    );
    scene.add(axisZLine);

    // Post-processing (guarded cleanly against software WebGL!)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let bokehPass: BokehPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        settingsRef.current.render.bloomStrength,
        0.38,
        settingsRef.current.render.bloomThreshold
      );
      bloomPass.enabled = settingsRef.current.render.bloomEnabled;
      composer.addPass(bloomPass);
      bokehPass = new BokehPass(scene, camera, {
        focus: settingsRef.current.render.dofFocus,
        aperture: settingsRef.current.render.dofAperture,
        maxblur: 0.008,
      });
      bokehPass.enabled = settingsRef.current.render.dofEnabled;
      composer.addPass(bokehPass);
      composer.addPass(new OutputPass());
    }

    const assetGroup = new THREE.Group();
    scene.add(assetGroup);

    const collisionGroup = new THREE.Group();
    scene.add(collisionGroup);

    const selectHelper = new THREE.BoxHelper(new THREE.Mesh(), theme.accent);
    selectHelper.visible = false;
    scene.add(selectHelper);

    const cursorObj = createCursorGroup();
    cursorObj.position.set(...cursorPos);
    scene.add(cursorObj);

    const rulerLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false })
    );
    rulerLine.renderOrder = 25;
    rulerLine.visible = false;
    scene.add(rulerLine);

    const brushRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color: theme.accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      })
    );
    brushRing.visible = false;
    brushRing.renderOrder = 12;
    scene.add(brushRing);

    const vertexPoints = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({
        color: theme.accent,
        size: 8,
        sizeAttenuation: false,
        depthTest: false,
      })
    );
    vertexPoints.visible = false;
    vertexPoints.renderOrder = 15;
    scene.add(vertexPoints);

    const nodeMap = new Map<string, THREE.Object3D>();
    const meshMap = new Map<string, THREE.Mesh>();
    const wireMap = new Map<string, THREE.LineSegments>();
    const outlineMap = new Map<string, THREE.LineSegments>();
    const weldMap = new Map<string, { revision: number; weld: WeldData }>();
    const paintCanvases = new Map<string, { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }>();
    let vertexHandles: Array<{ groupIndex: number; x: number; y: number; z: number }> = [];

    // On-demand 60-FPS-capped render loop with auto-sleep when idle (0% idle GPU/CPU)
    let rafId = 0;
    let softTimer = 0;
    let disposed = false;
    let camTransition: { pos: THREE.Vector3; target: THREE.Vector3; alpha: number } | null = null;
    let lastFrameTime = performance.now();
    let lastRenderedAt = 0;
    let activeUntil = performance.now() + 450;
    let fpsAccumStart = performance.now();
    let fpsFrames = 0;
    let lastReportedFps = -1;

    const renderNow = () => {
      const tier = settingsRef.current.render.qualityTier ?? 'balanced';
      if (
        tier !== 'light' &&
        composer &&
        (settingsRef.current.render.bloomEnabled || settingsRef.current.render.dofEnabled)
      ) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    const scheduleLoop = () => {
      if (disposed || rafId || softTimer) return;
      if (document.visibilityState !== 'visible') return;
      if (isSoftwareGl) {
        softTimer = window.setTimeout(() => {
          softTimer = 0;
          if (!disposed) rafId = requestAnimationFrame(loop);
        }, 100);
      } else {
        rafId = requestAnimationFrame(loop);
      }
    };

    const requestRender = (keepAliveMs = 380) => {
      if (disposed) return;
      activeUntil = Math.max(activeUntil, performance.now() + keepAliveMs);
      scheduleLoop();
    };

    const loop = () => {
      rafId = 0;
      if (disposed || document.visibilityState !== 'visible') return;

      const now = performance.now();
      const fpsLimit = settingsRef.current.render.fpsLimit ?? 60;
      if (!isSoftwareGl && fpsLimit > 0 && lastRenderedAt > 0) {
        const minFrameMs = 1000 / fpsLimit - 0.6;
        if (now - lastRenderedAt < minFrameMs) {
          rafId = requestAnimationFrame(loop);
          return;
        }
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      lastRenderedAt = now;

      const orbitMoved = orbitControls.update();

      if (settingsRef.current.render.turntable && !isDraggingGizmoRef.current) {
        const offset = camera.position.clone().sub(orbitControls.target);
        offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * settingsRef.current.render.turntableSpeed);
        camera.position.copy(orbitControls.target).add(offset);
        camera.lookAt(orbitControls.target);
      }

      if (camTransition) {
        camTransition.alpha += 0.14;
        camera.position.lerp(camTransition.pos, 0.22);
        orbitControls.target.lerp(camTransition.target, 0.22);
        if (camTransition.alpha >= 1 || camera.position.distanceTo(camTransition.pos) < 0.03) {
          camera.position.copy(camTransition.pos);
          orbitControls.target.copy(camTransition.target);
          camTransition = null;
        }
      }

      if (selectHelper.visible) selectHelper.update();
      cursorObj.lookAt(camera.position);

      if (onCameraQuatChangeRef.current) {
        const q = camera.quaternion;
        const prev = lastQuatRef.current;
        const delta =
          Math.abs(q.x - prev[0]) +
          Math.abs(q.y - prev[1]) +
          Math.abs(q.z - prev[2]) +
          Math.abs(q.w - prev[3]);
        if (delta > 0.006) {
          const nextQ: [number, number, number, number] = [q.x, q.y, q.z, q.w];
          lastQuatRef.current = nextQ;
          onCameraQuatChangeRef.current(nextQ);
        }
      }

      renderNow();

      fpsFrames += 1;
      const elapsed = now - fpsAccumStart;
      if (elapsed >= 500) {
        const rawFps = Math.max(1, Math.round((fpsFrames * 1000) / elapsed));
        const fps = fpsLimit > 0 ? Math.min(fpsLimit, rawFps) : rawFps;
        if (fps !== lastReportedFps) {
          lastReportedFps = fps;
          onFpsChangeRef.current?.(fps);
        }
        fpsFrames = 0;
        fpsAccumStart = now;
      }

      const needsKeepAlive =
        orbitMoved ||
        settingsRef.current.render.turntable ||
        camTransition !== null ||
        isDraggingGizmoRef.current ||
        isSculpting ||
        isPainting ||
        activeVertexGroup !== -1 ||
        now < activeUntil;

      if (needsKeepAlive) {
        scheduleLoop();
      } else {
        fpsFrames = 0;
        fpsAccumStart = now;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fpsAccumStart = performance.now();
        fpsFrames = 0;
        lastRenderedAt = 0;
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const startCameraTransition = (pos: THREE.Vector3, target: THREE.Vector3) => {
      camTransition = { pos: pos.clone(), target: target.clone(), alpha: 0 };
      requestRender(650);
    };

    const getWeldForMesh = (id: string, geo: THREE.BufferGeometry): WeldData => {
      const rev = (geo.userData?.revision as number) || 0;
      const cached = weldMap.get(id);
      if (cached && cached.revision === rev) return cached.weld;
      const pos = (geo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const idx = geo.index ? (geo.index.array as Uint32Array) : null;
      const weld = buildWeldData(pos, idx);
      weldMap.set(id, { revision: rev, weld });
      return weld;
    };

    const rebuildEditHandles = () => {
      const selId = selectedIdRef.current;
      const mesh = selId ? meshMap.get(selId) : undefined;
      if (modeRef.current !== 'edit' || !mesh || !mesh.visible) {
        vertexPoints.visible = false;
        vertexHandles = [];
        return;
      }
      const weld = getWeldForMesh(selId!, mesh.geometry);
      vertexHandles = getEditableHandles(mesh.geometry, weld, 700);
      const pts = new Float32Array(vertexHandles.length * 3);
      mesh.updateMatrixWorld(true);
      vertexHandles.forEach((h, i) => {
        _vecA.set(h.x, h.y, h.z).applyMatrix4(mesh.matrixWorld);
        pts[i * 3] = _vecA.x;
        pts[i * 3 + 1] = _vecA.y;
        pts[i * 3 + 2] = _vecA.z;
      });
      vertexPoints.geometry.dispose();
      vertexPoints.geometry = new THREE.BufferGeometry();
      vertexPoints.geometry.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      vertexPoints.visible = true;
    };

    const wakeRender = () => requestRender();
    orbitControls.addEventListener('start', wakeRender);
    orbitControls.addEventListener('change', wakeRender);

    transformControls.addEventListener('dragging-changed', (ev) => {
      isDraggingGizmoRef.current = Boolean(ev.value);
      orbitControls.enabled = !ev.value;
      if (!ev.value) {
        const obj = transformControls.object;
        const id = obj?.userData?.objectId as string | undefined;
        if (obj && id) {
          if (settingsRef.current.snapToGrid && transformControls.getMode() === 'translate') {
            const step = settingsRef.current.gridSnapStep || 0.25;
            obj.position.set(
              Math.round(obj.position.x / step) * step,
              Math.round(obj.position.y / step) * step,
              Math.round(obj.position.z / step) * step
            );
          }
          onTransformCommitRef.current(id, {
            position: [round3(obj.position.x), round3(obj.position.y), round3(obj.position.z)],
            rotation: [
              round1(THREE.MathUtils.radToDeg(obj.rotation.x)),
              round1(THREE.MathUtils.radToDeg(obj.rotation.y)),
              round1(THREE.MathUtils.radToDeg(obj.rotation.z)),
            ],
            scale: [round3(obj.scale.x), round3(obj.scale.y), round3(obj.scale.z)],
          });
        }
      }
      renderer.shadowMap.needsUpdate = true;
      requestRender();
    });

    transformControls.addEventListener('objectChange', () => {
      if (selectHelper.visible) selectHelper.update();
      renderer.shadowMap.needsUpdate = true;
      requestRender();
    });

    // Pointer interaction for select, 3D cursor, ruler, sculpt, live texture paint, and vertex drag
    const raycaster = new THREE.Raycaster();
    let downPos = { x: 0, y: 0 };
    let isSculpting = false;
    let isPainting = false;
    let sculptChanged = false;
    let paintChanged = false;
    let sculptTargetId: string | null = null;
    let grabStartHit: THREE.Vector3 | null = null;
    let grabPrevPos: Float32Array | null = null;
    let activeVertexGroup = -1;
    let vertexDragObjId: string | null = null;

    const getPointerNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getRaycastMeshes = () => Array.from(meshMap.values()).filter((m) => m.visible && !m.userData.locked);

    const hitSurface = (ev: PointerEvent, preferredId?: string | null) => {
      getPointerNDC(ev);
      raycaster.setFromCamera(_pointer, camera);
      const prefMesh = preferredId ? meshMap.get(preferredId) : undefined;
      if (prefMesh && prefMesh.visible && !prefMesh.userData.locked) {
        const hits = raycaster.intersectObject(prefMesh, false);
        if (hits.length > 0) return { id: preferredId!, hit: hits[0], mesh: prefMesh };
      }
      const list = getRaycastMeshes();
      const hits = raycaster.intersectObjects(list, false);
      if (hits.length > 0) {
        const m = hits[0].object as THREE.Mesh;
        return { id: m.userData.objectId as string, hit: hits[0], mesh: m };
      }
      return null;
    };

    const runSculptStep = (ev: PointerEvent, initial: boolean): boolean => {
      const res = hitSurface(ev, sculptTargetId || selectedIdRef.current);
      if (!res) return false;
      const face = res.hit.face;
      if (!face) return false;
      const { id, hit, mesh } = res;
      sculptTargetId = id;
      mesh.updateMatrixWorld(true);
      const invMat = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
      const localHit = hit.point.clone().applyMatrix4(invMat);
      _normalMat.getNormalMatrix(mesh.matrixWorld);
      const worldNormal = face.normal.clone().applyMatrix3(_normalMat).normalize();
      const localNormal = face.normal.clone().normalize();

      brushRing.visible = true;
      brushRing.position.copy(hit.point).addScaledVector(worldNormal, 0.015);
      brushRing.lookAt(hit.point.clone().add(worldNormal));
      const r = settingsRef.current.brushRadius;
      brushRing.scale.set(r, r, r);

      const weld = getWeldForMesh(id, mesh.geometry);
      const brush = brushRef.current;

      if (brush === 'grab' || brush === 'snakeHook') {
        if (initial) {
          grabStartHit = hit.point.clone();
          grabPrevPos = new Float32Array((mesh.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array);
          _plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(_vecA).negate(), hit.point);
          return true;
        }
        if (grabStartHit && grabPrevPos) {
          getPointerNDC(ev);
          raycaster.setFromCamera(_pointer, camera);
          if (raycaster.ray.intersectPlane(_plane, _intersect)) {
            const worldDelta = _intersect.clone().sub(grabStartHit);
            const localDelta = worldDelta.clone().transformDirection(invMat).multiplyScalar(worldDelta.length() / Math.max(mesh.scale.length() / Math.sqrt(3), 0.001));
            const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
            (posAttr.array as Float32Array).set(grabPrevPos);
            applySculptBrush(mesh.geometry, weld, brush, localHit, localNormal, {
              radius: r,
              strength: settingsRef.current.brushStrength,
              hardness: settingsRef.current.brushHardness,
              stampAlpha: settingsRef.current.stampAlpha,
              noiseAmount: settingsRef.current.sculptNoise,
              symmetryX: settingsRef.current.symmetryX,
              symmetryY: settingsRef.current.symmetryY,
              symmetryZ: settingsRef.current.symmetryZ,
              grabDeltaLocal: localDelta,
            });
            sculptChanged = true;
          }
        }
        return true;
      }

      const changed = applySculptBrush(mesh.geometry, weld, brush, localHit, localNormal, {
        radius: r,
        strength: settingsRef.current.brushStrength,
        hardness: settingsRef.current.brushHardness,
        stampAlpha: settingsRef.current.stampAlpha,
        noiseAmount: settingsRef.current.sculptNoise,
        symmetryX: settingsRef.current.symmetryX,
        symmetryY: settingsRef.current.symmetryY,
        symmetryZ: settingsRef.current.symmetryZ,
        maskErase: settingsRef.current.paintErase,
      });
      if (changed) {
        if (brush === 'mask') applyMaskVertexColors(mesh.geometry, true);
        sculptChanged = true;
      }
      return true;
    };

    const runPaintStep = (ev: PointerEvent): boolean => {
      const res = hitSurface(ev, selectedIdRef.current);
      if (!res) return false;
      const uv = res.hit.uv;
      if (!uv) return false;
      const { id, hit, mesh } = res;
      const objData = objectsRef.current.find((o) => o.id === id);
      if (!objData) return false;

      let entry = paintCanvases.get(id);
      if (!entry) {
        const canvas = createPaintCanvas(objData.material, 512);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = true;
        entry = { canvas, texture };
        paintCanvases.set(id, entry);
      }

      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      if (mat.map !== entry.texture) {
        mat.map = entry.texture;
        mat.color.set('#ffffff');
        mat.needsUpdate = true;
      }

      const color = settingsRef.current.paintErase ? objData.material.color : settingsRef.current.paintColor;
      const px = Math.max(4, settingsRef.current.brushRadius * 72);
      paintOnCanvas(entry.canvas, uv, color, px, settingsRef.current.brushHardness, Math.min(1, settingsRef.current.brushStrength));
      entry.texture.needsUpdate = true;
      sculptTargetId = id;
      paintChanged = true;

      if (hit.face) {
        _normalMat.getNormalMatrix(mesh.matrixWorld);
        const wn = hit.face.normal.clone().applyMatrix3(_normalMat).normalize();
        brushRing.visible = true;
        brushRing.position.copy(hit.point).addScaledVector(wn, 0.015);
        brushRing.lookAt(hit.point.clone().add(wn));
        brushRing.scale.setScalar(settingsRef.current.brushRadius * 0.65);
      }
      return true;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      if (isDraggingGizmoRef.current || ev.button === 2 || ev.button === 1) return;

      // 3D Cursor placement tool
      if (activeToolRef.current === 'cursor') {
        const res = hitSurface(ev);
        if (res) {
          onCursorMoveRef.current([round3(res.hit.point.x), round3(res.hit.point.y), round3(res.hit.point.z)]);
        } else {
          getPointerNDC(ev);
          raycaster.setFromCamera(_pointer, camera);
          _plane.set(new THREE.Vector3(0, 1, 0), 0);
          if (raycaster.ray.intersectPlane(_plane, _intersect)) {
            onCursorMoveRef.current([round3(_intersect.x), round3(_intersect.y), round3(_intersect.z)]);
          }
        }
        return;
      }

      // Two-point Measure Ruler tool
      if (activeToolRef.current === 'measure') {
        const res = hitSurface(ev);
        if (!res) return;
        const p = res.hit.point.clone();
        if (measurePtsRef.current.length >= 2) measurePtsRef.current = [p];
        else measurePtsRef.current.push(p);
        const pts = measurePtsRef.current;
        if (pts.length === 2) {
          rulerLine.geometry.dispose();
          rulerLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
          rulerLine.visible = true;
          onMeasureChangeRef.current({
            a: [round3(pts[0].x), round3(pts[0].y), round3(pts[0].z)],
            b: [round3(pts[1].x), round3(pts[1].y), round3(pts[1].z)],
            distance: round3(pts[0].distanceTo(pts[1])),
          });
        } else {
          rulerLine.visible = false;
          onMeasureChangeRef.current({
            a: [round3(pts[0].x), round3(pts[0].y), round3(pts[0].z)],
            b: null,
            distance: null,
          });
        }
        requestRender();
        return;
      }

      if (modeRef.current === 'sculpt') {
        if (runSculptStep(ev, true)) {
          isSculpting = true;
          orbitControls.enabled = false;
          renderer.domElement.setPointerCapture(ev.pointerId);
          requestRender();
        }
        return;
      }

      if (modeRef.current === 'paint') {
        if (runPaintStep(ev)) {
          isPainting = true;
          orbitControls.enabled = false;
          renderer.domElement.setPointerCapture(ev.pointerId);
          requestRender();
        }
        return;
      }

      if (modeRef.current === 'edit' && selectedIdRef.current && vertexPoints.visible) {
        getPointerNDC(ev);
        raycaster.setFromCamera(_pointer, camera);
        raycaster.params.Points.threshold = 0.2;
        const pHits = raycaster.intersectObject(vertexPoints, false);
        if (pHits.length > 0 && typeof pHits[0].index === 'number') {
          const h = vertexHandles[pHits[0].index];
          const mesh = meshMap.get(selectedIdRef.current);
          if (h && mesh) {
            activeVertexGroup = h.groupIndex;
            vertexDragObjId = selectedIdRef.current;
            _plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(_vecA).negate(), pHits[0].point);
            orbitControls.enabled = false;
            renderer.domElement.setPointerCapture(ev.pointerId);
          }
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isSculpting) {
        runSculptStep(ev, false);
        renderer.shadowMap.needsUpdate = true;
        requestRender();
        return;
      }
      if (isPainting) {
        runPaintStep(ev);
        requestRender();
        return;
      }
      if (activeVertexGroup !== -1 && vertexDragObjId) {
        const mesh = meshMap.get(vertexDragObjId);
        if (!mesh) return;
        getPointerNDC(ev);
        raycaster.setFromCamera(_pointer, camera);
        if (raycaster.ray.intersectPlane(_plane, _intersect)) {
          const invMat = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
          const localTarget = _intersect.clone().applyMatrix4(invMat);
          const weld = getWeldForMesh(vertexDragObjId, mesh.geometry);
          moveVertexGroup(
            mesh.geometry,
            weld,
            activeVertexGroup,
            localTarget,
            settingsRef.current.symmetryX,
            settingsRef.current.proportionalEdit,
            settingsRef.current.proportionalRadius
          );
          rebuildEditHandles();
          renderer.shadowMap.needsUpdate = true;
          requestRender();
        }
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (isSculpting) {
        isSculpting = false;
        orbitControls.enabled = true;
        brushRing.visible = false;
        grabStartHit = null;
        grabPrevPos = null;
        try {
          renderer.domElement.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        if (sculptChanged && sculptTargetId) {
          const mesh = meshMap.get(sculptTargetId);
          if (mesh) {
            const nextRev = ((mesh.geometry.userData?.revision as number) || 1) + 1;
            mesh.geometry.userData.revision = nextRev;
            onGeometryCommitRef.current(sculptTargetId, serializeGeometry(mesh.geometry, nextRev));
          }
        }
        sculptChanged = false;
        sculptTargetId = null;
        requestRender();
        return;
      }

      if (isPainting) {
        isPainting = false;
        orbitControls.enabled = true;
        brushRing.visible = false;
        try {
          renderer.domElement.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        if (paintChanged && sculptTargetId) {
          const entry = paintCanvases.get(sculptTargetId);
          if (entry) {
            onPaintCommitRef.current(sculptTargetId, entry.canvas.toDataURL('image/png'));
          }
        }
        paintChanged = false;
        sculptTargetId = null;
        requestRender();
        return;
      }

      if (activeVertexGroup !== -1 && vertexDragObjId) {
        const mesh = meshMap.get(vertexDragObjId);
        if (mesh) {
          const nextRev = ((mesh.geometry.userData?.revision as number) || 1) + 1;
          mesh.geometry.userData.revision = nextRev;
          onGeometryCommitRef.current(vertexDragObjId, serializeGeometry(mesh.geometry, nextRev));
        }
        activeVertexGroup = -1;
        vertexDragObjId = null;
        orbitControls.enabled = true;
        try {
          renderer.domElement.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (dist < 8 && !isDraggingGizmoRef.current && modeRef.current === 'object') {
        const res = hitSurface(ev);
        onSelectRef.current(res ? res.id : null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextError('3D viewport paused (graphics context reset).');
    };
    const onContextRestored = () => {
      setContextError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth || 1;
      const nh = container.clientHeight || 1;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (composer) composer.setSize(nw, nh);
      requestRender();
    });
    ro.observe(container);

    apiRef.current = {
      renderer,
      scene,
      camera,
      orbitControls,
      transformControls,
      assetGroup,
      nodeMap,
      meshMap,
      wireMap,
      outlineMap,
      weldMap,
      paintCanvases,
      collisionGroup,
      selectHelper,
      brushRing,
      cursorObj,
      rulerLine,
      vertexPoints,
      vertexHandles,
      grid,
      axisXLine,
      axisZLine,
      keyLight,
      fillLight,
      rimLight,
      realShadowFloor,
      shadowSizeRef: { current: initialShadowSize },
      lastTierRef: { current: initialTier },
      composer,
      bloomPass,
      bokehPass,
      isSoftwareGl,
      maxAniso,
      requestRender,
      renderNow,
      applyEnvPreset,
      startCameraTransition,
      rebuildEditHandles,
    };

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (softTimer) window.clearTimeout(softTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      orbitControls.removeEventListener('start', wakeRender);
      orbitControls.removeEventListener('change', wakeRender);
      orbitControls.dispose();
      transformControls.dispose();
      if (currentEnvTex) currentEnvTex.dispose();
      realShadowFloor.geometry.dispose();
      (realShadowFloor.material as THREE.Material).dispose();
      shadowTex.dispose();
      composer?.dispose();
      paintCanvases.forEach((p) => p.texture.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      apiRef.current = null;
    };
  }, []);

  // Sync theme, lighting, post-processing, environment, grid, cursor & ruler
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const t = THEME_VISUALS[settings.theme];
    const bgHex = settings.render.backgroundHex || t.bg;
    api.scene.background = new THREE.Color(bgHex);
    api.scene.fog = new THREE.Fog(bgHex, 18, 48);
    api.grid.visible = settings.showGrid;
    api.axisXLine.visible = settings.showGrid;
    api.axisZLine.visible = settings.showGrid;
    const gm = api.grid.material;
    if (Array.isArray(gm)) {
      (gm[0] as THREE.LineBasicMaterial).color.set(t.gridMajor);
      (gm[1] as THREE.LineBasicMaterial).color.set(t.gridMinor);
    }

    api.keyLight.color.set(settings.lights.keyColor);
    api.keyLight.intensity = settings.lights.keyIntensity;
    api.fillLight.color.set(settings.lights.fillColor);
    api.fillLight.intensity = settings.lights.fillIntensity;
    api.rimLight.color.set(settings.lights.rimColor);
    api.rimLight.intensity = settings.lights.rimIntensity;

    api.renderer.toneMappingExposure = settings.render.exposure;

    const tier = settings.render.qualityTier ?? 'balanced';
    if (tier !== api.lastTierRef.current) {
      api.lastTierRef.current = tier;
      const nextDpr = getQualityPixelRatio(tier, api.isSoftwareGl);
      api.renderer.setPixelRatio(nextDpr);
      const cw = api.renderer.domElement.clientWidth || 800;
      const ch = api.renderer.domElement.clientHeight || 600;
      api.renderer.setSize(cw, ch, false);
      if (api.composer) {
        api.composer.setPixelRatio(nextDpr);
        api.composer.setSize(cw, ch);
      }

      const shadowsOn = !api.isSoftwareGl && tier !== 'light';
      api.renderer.shadowMap.enabled = shadowsOn;
      api.keyLight.castShadow = shadowsOn;
      api.realShadowFloor.visible = shadowsOn;
      const nextShadowSize = tier === 'heavy' || tier === 'ultra' ? 2048 : 1024;
      if (nextShadowSize !== api.shadowSizeRef.current) {
        api.shadowSizeRef.current = nextShadowSize;
        api.keyLight.shadow.mapSize.set(nextShadowSize, nextShadowSize);
        if (api.keyLight.shadow.map) {
          api.keyLight.shadow.map.dispose();
          api.keyLight.shadow.map = null;
        }
      }
    }

    if (api.bloomPass) {
      api.bloomPass.enabled = tier !== 'light' && settings.render.bloomEnabled;
      api.bloomPass.strength = settings.render.bloomStrength;
      api.bloomPass.threshold = settings.render.bloomThreshold;
    }
    if (api.bokehPass) {
      api.bokehPass.enabled = tier !== 'light' && settings.render.dofEnabled;
      const uniforms = api.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) uniforms.focus.value = settings.render.dofFocus;
      if (uniforms.aperture) uniforms.aperture.value = settings.render.dofAperture;
    }

    api.cursorObj.position.set(...cursorPos);
    api.rulerLine.visible = settings.showRuler && measurePtsRef.current.length === 2;
    api.renderer.shadowMap.needsUpdate = true;
    api.requestRender();
  }, [settings, cursorPos]);

  useEffect(() => {
    if (!didMountEnvRef.current) {
      didMountEnvRef.current = true;
      return;
    }
    apiRef.current?.applyEnvPreset(settings.render.environment);
  }, [settings.render.environment, settings.theme]);

  // Reconcile hierarchical scene graph (groups, lights, meshes, materials, collisions)
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    const soloIds = new Set(objects.filter((o) => o.solo).map((o) => o.id));
    const hasSolo = soloIds.size > 0;
    const isEffectivelyVisible = (o: SceneObject) => o.visible && (!hasSolo || soloIds.has(o.id) || Boolean(o.parentId && soloIds.has(o.parentId)));

    const presentIds = new Set(objects.map((o) => o.id));

    for (const [id, node] of Array.from(api.nodeMap.entries())) {
      if (!presentIds.has(id)) {
        node.parent?.remove(node);
        const m = api.meshMap.get(id);
        if (m) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
          api.meshMap.delete(id);
        }
        const w = api.wireMap.get(id);
        if (w) {
          w.geometry.dispose();
          (w.material as THREE.Material).dispose();
          api.wireMap.delete(id);
        }
        const ol = api.outlineMap.get(id);
        if (ol) {
          ol.geometry.dispose();
          (ol.material as THREE.Material).dispose();
          api.outlineMap.delete(id);
        }
        const pc = api.paintCanvases.get(id);
        if (pc) {
          pc.texture.dispose();
          api.paintCanvases.delete(id);
        }
        api.weldMap.delete(id);
        api.nodeMap.delete(id);
      }
    }

    let totalTris = 0;
    let totalVerts = 0;
    let maxMeshTris = 0;
    let selectedTris = 0;
    let meshCount = 0;

    for (const obj of objects) {
      let node = api.nodeMap.get(obj.id);
      const isMesh = obj.kind !== 'group' && obj.kind !== 'light';

      if (!node) {
        if (obj.kind === 'group') {
          node = new THREE.Group();
        } else if (obj.kind === 'light' && obj.light) {
          const grp = new THREE.Group();
          let lgt: THREE.Light;
          if (obj.light.type === 'sun') {
            lgt = new THREE.DirectionalLight(obj.light.color, obj.light.intensity);
          } else if (obj.light.type === 'spot') {
            lgt = new THREE.SpotLight(obj.light.color, obj.light.intensity, obj.light.distance, THREE.MathUtils.degToRad(obj.light.angle), 0.35);
          } else {
            lgt = new THREE.PointLight(obj.light.color, obj.light.intensity, obj.light.distance);
          }
          lgt.name = 'actualLight';
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 10, 8),
            new THREE.MeshBasicMaterial({ color: obj.light.color })
          );
          bulb.name = 'lightBulb';
          grp.add(lgt, bulb);
          node = grp;
        } else {
          const geo = deserializeGeometry(obj.geometry);
          geo.userData.revision = obj.geometry.revision;
          const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial());
          mesh.castShadow = !api.isSoftwareGl;
          mesh.receiveShadow = !api.isSoftwareGl;
          node = mesh;
          api.meshMap.set(obj.id, mesh);
        }
        node.userData.objectId = obj.id;
        api.nodeMap.set(obj.id, node);
        api.assetGroup.add(node);
      }

      // Sync transform & visibility
      node.visible = isEffectivelyVisible(obj);
      node.userData.locked = Boolean(obj.locked);
      if (!isDraggingGizmoRef.current || node !== api.transformControls.object) {
        node.position.set(obj.position[0], obj.position[1], obj.position[2]);
        node.rotation.set(
          THREE.MathUtils.degToRad(obj.rotation[0]),
          THREE.MathUtils.degToRad(obj.rotation[1]),
          THREE.MathUtils.degToRad(obj.rotation[2])
        );
        node.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
      }

      if (obj.kind === 'light' && obj.light) {
        const lgt = node.getObjectByName('actualLight') as THREE.Light | undefined;
        if (lgt) {
          lgt.color.set(obj.light.color);
          lgt.intensity = obj.light.intensity;
          if (lgt instanceof THREE.SpotLight) {
            lgt.distance = obj.light.distance;
            lgt.angle = THREE.MathUtils.degToRad(obj.light.angle);
          } else if (lgt instanceof THREE.PointLight) {
            lgt.distance = obj.light.distance;
          }
        }
        const bulb = node.getObjectByName('lightBulb') as THREE.Mesh | undefined;
        if (bulb) (bulb.material as THREE.MeshBasicMaterial).color.set(obj.light.color);
      }

      if (isMesh) {
        meshCount += 1;
        const tris = countGeometryTriangles(obj.geometry);
        totalTris += tris;
        totalVerts += countGeometryVertices(obj.geometry);
        if (tris > maxMeshTris) maxMeshTris = tris;
        if (obj.id === selectedId) selectedTris = tris;

        const mesh = api.meshMap.get(obj.id)!;
        const geomChanged = mesh.geometry.userData.revision !== obj.geometry.revision;
        if (geomChanged) {
          mesh.geometry.dispose();
          mesh.geometry = deserializeGeometry(obj.geometry);
          mesh.geometry.userData.revision = obj.geometry.revision;
          api.weldMap.delete(obj.id);
        }

        // Apply Smooth / Flat / Auto-Smooth angle normals
        const nMode = obj.material.normalMode || 'auto';
        const nDeg = obj.material.autoSmoothAngle ?? 42;
        const normalKey = `${obj.geometry.revision}|${nMode}|${nDeg}`;
        if (mesh.geometry.userData.normalKey !== normalKey) {
          applyNormalShading(mesh.geometry, nMode, nDeg);
          mesh.geometry.userData.normalKey = normalKey;
        }

        // Apply mask visual colors during Sculpt mode
        applyMaskVertexColors(mesh.geometry, mode === 'sculpt');

        // Reconcile Material for current shading mode
        const matcapId = settings.shading === 'matcap'
          ? (settings.globalMatcap !== 'none' ? settings.globalMatcap : obj.material.matcap && obj.material.matcap !== 'none' ? obj.material.matcap : 'clay')
          : obj.material.matcap && obj.material.matcap !== 'none'
            ? obj.material.matcap
            : 'none';

        const disposeMeshMat = () => {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        };

        const isFlat = obj.material.normalMode ? obj.material.normalMode === 'flat' : obj.material.flatShading;
        if (settings.shading === 'normals') {
          if (!(mesh.material instanceof THREE.MeshNormalMaterial)) {
            disposeMeshMat();
            mesh.material = new THREE.MeshNormalMaterial({ flatShading: isFlat });
          } else {
            mesh.material.flatShading = isFlat;
            mesh.material.needsUpdate = true;
          }
        } else if (matcapId !== 'none' && settings.shading !== 'wireframe' && settings.shading !== 'clay') {
          const mcTex = getMatcapTexture(matcapId);
          if (!(mesh.material instanceof THREE.MeshMatcapMaterial)) {
            disposeMeshMat();
            mesh.material = new THREE.MeshMatcapMaterial({ matcap: mcTex, vertexColors: Boolean(mesh.geometry.attributes.color) });
          } else {
            mesh.material.matcap = mcTex;
            mesh.material.vertexColors = Boolean(mesh.geometry.attributes.color);
            mesh.material.needsUpdate = true;
          }
        } else {
          if (!(mesh.material instanceof THREE.MeshPhysicalMaterial)) {
            disposeMeshMat();
            mesh.material = new THREE.MeshPhysicalMaterial();
          }
          const mat = mesh.material as THREE.MeshPhysicalMaterial;
          const hasVC = Boolean(mesh.geometry.attributes.color);
          mat.vertexColors = hasVC;
          mat.wireframe = settings.shading === 'wireframe';

          if (settings.shading === 'clay') {
            mat.map = null;
            mat.bumpMap = null;
            mat.roughnessMap = null;
            mat.normalMap = null;
            mat.color.set('#b89f8d');
            mat.roughness = 0.78;
            mat.metalness = 0.04;
            mat.emissiveIntensity = 0;
            mat.transmission = 0;
            mat.clearcoat = 0;
          } else {
            if (!obj.material.paintedAlbedoUrl && api.paintCanvases.has(obj.id)) {
              const stale = api.paintCanvases.get(obj.id);
              stale?.texture.dispose();
              api.paintCanvases.delete(obj.id);
            }
            const paintEntry = api.paintCanvases.get(obj.id);
            const proc = getProceduralTextureSet(obj.material, api.maxAniso);

            if (obj.material.paintedAlbedoUrl) {
              mat.map = paintEntry
                ? paintEntry.texture
                : getCustomDataUrlTexture(obj.material.paintedAlbedoUrl, true, api.requestRender);
              mat.color.set('#ffffff');
            } else if (obj.material.customAlbedoUrl) {
              mat.map = getCustomDataUrlTexture(obj.material.customAlbedoUrl, true, api.requestRender);
              mat.color.set('#ffffff');
            } else if (proc) {
              mat.map = proc.map;
              mat.color.set('#ffffff');
            } else {
              mat.map = null;
              mat.color.set(obj.material.color);
            }

            if (obj.material.customNormalUrl) {
              mat.normalMap = getCustomDataUrlTexture(obj.material.customNormalUrl, false, api.requestRender);
              mat.bumpMap = null;
            } else if (proc) {
              mat.normalMap = null;
              mat.bumpMap = proc.bumpMap;
              mat.bumpScale = 0.032;
            } else {
              mat.normalMap = null;
              mat.bumpMap = null;
            }

            if (obj.material.customRoughnessUrl) {
              mat.roughnessMap = getCustomDataUrlTexture(obj.material.customRoughnessUrl, false, api.requestRender);
            } else if (proc) {
              mat.roughnessMap = proc.roughnessMap;
            } else {
              mat.roughnessMap = null;
            }

            mat.roughness = obj.material.roughness;
            mat.metalness = obj.material.metalness;
            mat.flatShading = isFlat;
            mat.envMapIntensity = obj.material.envIntensity ?? settings.render.envMapIntensity;
            mat.clearcoat = obj.material.clearcoat || 0;
            mat.clearcoatRoughness = 0.16;
            mat.transmission = obj.material.transmission || 0;
            mat.ior = 1.48;
            mat.emissive.set(obj.material.emissive || '#000000');
            mat.emissiveIntensity = obj.material.emissiveIntensity || 0;
          }
          mat.needsUpdate = true;
        }

        // Edit mode subtle wireframe overlay
        let wire = api.wireMap.get(obj.id);
        if (mode === 'edit' && obj.id === selectedId) {
          if (!wire) {
            wire = new THREE.LineSegments(
              new THREE.WireframeGeometry(mesh.geometry),
              new THREE.LineBasicMaterial({ color: 0xe87a2a, transparent: true, opacity: 0.48 })
            );
            api.wireMap.set(obj.id, wire);
            mesh.add(wire);
          } else {
            wire.geometry.dispose();
            wire.geometry = new THREE.WireframeGeometry(mesh.geometry);
            wire.visible = true;
          }
        } else if (wire) {
          wire.visible = false;
        }
      }
    }

    // Reconcile parent/child hierarchy cleanly
    for (const obj of objects) {
      const node = api.nodeMap.get(obj.id);
      if (!node) continue;
      const desiredParent = obj.parentId && api.nodeMap.has(obj.parentId) ? api.nodeMap.get(obj.parentId)! : api.assetGroup;
      if (node.parent !== desiredParent) desiredParent.add(node);
    }

    // Rebuild Roblox collision preview wireframes
    while (api.collisionGroup.children.length > 0) {
      const ch = api.collisionGroup.children.pop()!;
      if (ch instanceof THREE.LineSegments) {
        ch.geometry.dispose();
        (ch.material as THREE.Material).dispose();
      }
    }
    if (settings.collisionPreview !== 'off' && objects.length > 0) {
      api.assetGroup.updateMatrixWorld(true);
      if (settings.collisionPreview === 'box') {
        const b = new THREE.Box3().setFromObject(api.assetGroup);
        if (!b.isEmpty()) {
          const helper = new THREE.Box3Helper(b, new THREE.Color('#22c55e'));
          api.collisionGroup.add(helper);
        }
      } else {
        for (const obj of objects) {
          if (obj.kind === 'group' || obj.kind === 'light' || !obj.visible) continue;
          const m = api.meshMap.get(obj.id);
          if (!m) continue;
          const b = new THREE.Box3().setFromObject(m);
          if (!b.isEmpty()) {
            const helper = new THREE.Box3Helper(b, new THREE.Color('#38bdf8'));
            api.collisionGroup.add(helper);
          }
        }
      }
    }

    // Collect selected mesh ids (direct or children when a group is selected)
    const selectedMeshIds = new Set<string>();
    if (selectedId && (mode === 'object' || mode === 'edit')) {
      const target = objects.find((o) => o.id === selectedId);
      if (target) {
        if (target.kind === 'group') {
          const stack = [target.id];
          while (stack.length > 0) {
            const pid = stack.pop()!;
            for (const o of objects) {
              if (o.parentId === pid) {
                if (o.kind === 'group') stack.push(o.id);
                else if (o.kind !== 'light') selectedMeshIds.add(o.id);
              }
            }
          }
        } else if (target.kind !== 'light') {
          selectedMeshIds.add(target.id);
        }
      }
    }

    // Crisp Blender-style edge outline on selected meshes (no distracting giant cube cage!)
    api.meshMap.forEach((mesh, id) => {
      const shouldOutline = selectedMeshIds.has(id) && mesh.visible;
      let ol = api.outlineMap.get(id);
      if (shouldOutline) {
        const rev = (mesh.geometry.userData.revision as number) || 0;
        if (!ol) {
          ol = new THREE.LineSegments(
            new THREE.EdgesGeometry(mesh.geometry, 28),
            new THREE.LineBasicMaterial({
              color: 0xe87a2a,
              transparent: true,
              opacity: mode === 'edit' ? 0.35 : 0.72,
            })
          );
          ol.userData.rev = rev;
          ol.renderOrder = 8;
          api.outlineMap.set(id, ol);
          mesh.add(ol);
        } else {
          if (ol.userData.rev !== rev) {
            ol.geometry.dispose();
            ol.geometry = new THREE.EdgesGeometry(mesh.geometry, 28);
            ol.userData.rev = rev;
          }
          (ol.material as THREE.LineBasicMaterial).opacity = mode === 'edit' ? 0.35 : 0.72;
          ol.visible = true;
        }
      } else if (ol) {
        ol.visible = false;
      }
    });

    // Update gizmo attachment & optional bounding box cage (off by default!)
    const selNode = selectedId ? api.nodeMap.get(selectedId) : null;
    if (selNode && selNode.visible) {
      api.selectHelper.setFromObject(selNode);
      api.selectHelper.visible = settings.showBoundingBox && (mode === 'object' || mode === 'edit');
      const showGizmo =
        mode === 'object' &&
        (activeTool === 'translate' || activeTool === 'rotate' || activeTool === 'scale') &&
        !selNode.userData.locked;
      if (showGizmo) {
        api.transformControls.setMode(transformMode);
        api.transformControls.attach(selNode);
        api.transformControls.getHelper().visible = true;
      } else {
        api.transformControls.detach();
        api.transformControls.getHelper().visible = false;
      }
    } else {
      api.selectHelper.visible = false;
      api.transformControls.detach();
      api.transformControls.getHelper().visible = false;
    }

    api.rebuildEditHandles();

    // Compute world bounds & push stats
    api.assetGroup.updateMatrixWorld(true);
    _box.setFromObject(api.assetGroup);
    if (_box.isEmpty()) _size.set(0, 0, 0);
    else _box.getSize(_size);

    onStatsChangeRef.current({
      objectCount: meshCount,
      triangleCount: totalTris,
      vertexCount: totalVerts,
      size: [round3(_size.x), round3(_size.y), round3(_size.z)],
      selectedTriangles: selectedTris,
      maxMeshTriangles: maxMeshTris,
      overRobloxLimit: maxMeshTris > ROBLOX_MESH_TRIANGLE_LIMIT,
    });

    api.renderer.shadowMap.needsUpdate = true;
    api.requestRender();
  }, [
    objects,
    selectedId,
    mode,
    activeTool,
    transformMode,
    settings.shading,
    settings.collisionPreview,
    settings.globalMatcap,
    settings.showBoundingBox,
    settings.render.envMapIntensity,
  ]);

  return (
    <div ref={mountRef} className="relative w-full h-full overflow-hidden">
      {contextError && (
        <div
          className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
        >
          {contextError}
        </div>
      )}
    </div>
  );
});
