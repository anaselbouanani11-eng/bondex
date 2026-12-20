export type PrimitiveType =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'wedge'
  | 'icosahedron'
  | 'slab';

export type PresetId =
  | 'cube'
  | 'chest'
  | 'bust'
  | 'crate'
  | 'sword'
  | 'pillar'
  | 'tree';

export type EmblemId = 'octopus' | 'skull' | 'anchor' | 'crown';

export type AppMode = 'object' | 'sculpt' | 'edit' | 'paint';
export type TransformMode = 'translate' | 'rotate' | 'scale';
export type ActiveTool =
  | 'select'
  | 'cursor'
  | 'translate'
  | 'rotate'
  | 'scale'
  | 'measure'
  | 'knife';

export type SculptBrush =
  | 'draw'
  | 'carve'
  | 'smooth'
  | 'grab'
  | 'flatten'
  | 'pinch'
  | 'crease'
  | 'inflate'
  | 'clayStrips'
  | 'snakeHook'
  | 'mask';

export type StampAlpha = 'none' | 'radial' | 'ridge' | 'square' | 'cracked' | 'pore';

export type MeshModifier =
  | 'subdivide'
  | 'smooth'
  | 'taper'
  | 'twist'
  | 'bend'
  | 'extrude'
  | 'inset'
  | 'bevel'
  | 'array'
  | 'mirror'
  | 'solidify'
  | 'weld'
  | 'recalcNormals'
  | 'knifeSlice'
  | 'loopCut'
  | 'remesh';

export type StackModifierType =
  | 'bevel'
  | 'solidify'
  | 'mirror'
  | 'array'
  | 'subdivide'
  | 'taper'
  | 'twist'
  | 'bend'
  | 'smooth';

export interface ModifierItem {
  id: string;
  type: StackModifierType;
  enabled: boolean;
  amount: number; // general strength/thickness/angle
  count?: number; // array count
  axis?: 'x' | 'y' | 'z';
}

export type BooleanOp = 'union' | 'subtract' | 'intersect';
export type OriginTarget = 'center' | 'bottom' | 'cursor' | 'world';
export type NormalShadingMode = 'smooth' | 'flat' | 'auto';

export type ProceduralMaterialPreset =
  | 'none'
  | 'wood'
  | 'iron'
  | 'brass'
  | 'leather'
  | 'stone'
  | 'gold';

export type MatcapId =
  | 'none'
  | 'gold'
  | 'clay'
  | 'steel'
  | 'chrome'
  | 'terracotta'
  | 'emerald';

export type EnvironmentPreset = 'studio' | 'vault' | 'dusk' | 'cyclorama';
export type LightingPresetId =
  | 'soft-warm'
  | 'neutral-daylight'
  | 'moody-vault'
  | 'golden-sunset'
  | 'cool-rim'
  | 'dark-turntable';

export type LightType = 'point' | 'spot' | 'sun' | 'area';
export type CollisionPreviewMode = 'off' | 'box' | 'hull';

export type ThemeId = 'dark-studio' | 'light-clean' | 'blender-gray';
export type LayoutId = 'blender-split' | 'thumb-bar' | 'compact-drawers';
export type ShadingMode = 'pbr' | 'clay' | 'matcap' | 'normals' | 'wireframe';

export type DockSection =
  | 'create'
  | 'builders'
  | 'transform'
  | 'sculpt'
  | 'edit'
  | 'material'
  | 'lighting'
  | 'scene'
  | 'export'
  | 'settings';

export type CameraPreset = 'front' | 'back' | 'left' | 'side' | 'top' | 'reset';

export interface SerializedGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs?: Float32Array | null;
  indices: Uint32Array | null;
  mask?: Float32Array | null;
  revision: number;
}

export interface ObjectMaterial {
  color: string;
  roughness: number;
  metalness: number;
  flatShading: boolean;
  normalMode?: NormalShadingMode;
  autoSmoothAngle?: number; // degrees 15..90
  preset?: ProceduralMaterialPreset;
  rust?: number;
  patina?: number;
  edgeWear?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transmission?: number;
  clearcoat?: number;
  envIntensity?: number;
  matcap?: MatcapId;
  customAlbedoUrl?: string | null;
  customNormalUrl?: string | null;
  customRoughnessUrl?: string | null;
  paintedAlbedoUrl?: string | null;
}

export interface LightProps {
  type: LightType;
  color: string;
  intensity: number;
  distance: number;
  angle: number;
}

export interface SceneObjectMeta {
  role?: 'chestRoot' | 'chestLid' | 'chestEmblem' | 'coinScatter' | 'goblet';
  emblem?: EmblemId;
  chestVersion?: number;
}

export interface SceneObject {
  id: string;
  name: string;
  kind?: 'mesh' | 'group' | 'light';
  parentId?: string | null;
  linkedGeometryId?: string | null;
  sourceType: PrimitiveType | 'imported' | 'group' | 'light' | 'procedural';
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
  locked?: boolean;
  solo?: boolean;
  material: ObjectMaterial;
  geometry: SerializedGeometry;
  baseGeometry?: SerializedGeometry;
  modifiers?: ModifierItem[];
  light?: LightProps;
  meta?: SceneObjectMeta;
}

export interface Keyframe {
  frame: number;
  objectId: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  lidAngle?: number;
}

export interface TimelineState {
  currentFrame: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  playing: boolean;
  loop: boolean;
  keyframes: Keyframe[];
}

export interface ThreePointLightRig {
  keyColor: string;
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
}

export type QualityTier = 'light' | 'balanced' | 'heavy' | 'ultra';

export interface RenderSettings {
  lightingPreset: LightingPresetId;
  environment: EnvironmentPreset;
  backgroundHex: string;
  exposure: number;
  envMapIntensity: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  dofEnabled: boolean;
  dofFocus: number;
  dofAperture: number;
  turntable: boolean;
  turntableSpeed: number;
  transparentCapture: boolean;
  fpsLimit?: number; // 0 = unlimited, or e.g. 30, 60, 120, 144
  qualityTier?: QualityTier;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  objectCount: number;
  triangleCount: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  objects: SceneObject[];
  keyframes?: Keyframe[];
  chestLidAngle?: number;
  chestEmblem?: EmblemId;
}

export interface StudioSettings {
  theme: ThemeId;
  layout: LayoutId;
  shading: ShadingMode;
  showGrid: boolean;
  showBoundingBox: boolean;
  snapToGrid: boolean;
  gridSnapStep: number;
  proportionalEdit: boolean;
  proportionalRadius: number;
  symmetryX: boolean;
  symmetryY: boolean;
  symmetryZ: boolean;
  brushRadius: number;
  brushStrength: number;
  brushHardness: number;
  stampAlpha: StampAlpha;
  sculptNoise: number;
  remeshTargetTris: number;
  paintColor: string;
  paintErase: boolean;
  collisionPreview: CollisionPreviewMode;
  showRuler: boolean;
  showRadialButton: boolean;
  leftPanelWidth: number;
  rightPanelWidth: number;
  globalMatcap: MatcapId;
  lights: ThreePointLightRig;
  render: RenderSettings;
}

export interface SceneStats {
  objectCount: number;
  triangleCount: number;
  vertexCount: number;
  size: [number, number, number];
  selectedTriangles: number;
  maxMeshTriangles: number;
  overRobloxLimit: boolean;
}

export interface MeasureResult {
  a: [number, number, number] | null;
  b: [number, number, number] | null;
  distance: number | null;
}

export interface CommandItem {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  run: () => void;
}
