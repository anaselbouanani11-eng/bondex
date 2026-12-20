import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  countGeometryTriangles,
  createPrimitiveBufferGeometry,
  makeObjectId,
  serializeGeometry,
} from './geometryOps';
import type { ObjectMaterial, PrimitiveType, ProceduralMaterialPreset, SceneObject } from '../types';

export type BlueprintPartShape = PrimitiveType | 'roundedBox';

export interface BlueprintPart {
  name: string;
  shape: BlueprintPartShape;
  position: [number, number, number];
  rotation: [number, number, number]; // degrees
  scale: [number, number, number];
  color: string;
  roughness: number;
  metalness: number;
  preset: ProceduralMaterialPreset;
  flatShading: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  clearcoat?: number;
}

export type AssetCategory = 'props' | 'characters' | 'architecture' | 'vehicles' | 'nature' | 'other';

export interface AssetBlueprint {
  title: string;
  description: string;
  category: AssetCategory;
  tags: string[];
  accentColor: string;
  parts: BlueprintPart[];
  source: 'manual' | 'ai';
  tips?: string[];
}

export const ALLOWED_SHAPES: readonly BlueprintPartShape[] = [
  'box',
  'roundedBox',
  'cylinder',
  'sphere',
  'cone',
  'torus',
  'capsule',
  'wedge',
  'icosahedron',
  'slab',
];

export const ALLOWED_PRESETS: readonly ProceduralMaterialPreset[] = [
  'none',
  'wood',
  'iron',
  'brass',
  'leather',
  'stone',
  'gold',
];

export const ALLOWED_CATEGORIES: readonly AssetCategory[] = [
  'props',
  'characters',
  'architecture',
  'vehicles',
  'nature',
  'other',
];

export const MAX_BLUEPRINT_PARTS = 32;

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeHex(val: unknown, fallback = '#9aa3b2'): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

export function sanitizeBlueprintPart(raw: unknown, idx: number): BlueprintPart | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const rawShape = typeof p.shape === 'string' ? p.shape : 'box';
  const shape: BlueprintPartShape = (ALLOWED_SHAPES as readonly string[]).includes(rawShape)
    ? (rawShape as BlueprintPartShape)
    : 'box';
  const rawPreset = typeof p.preset === 'string' ? p.preset : 'none';
  const preset: ProceduralMaterialPreset = (ALLOWED_PRESETS as readonly string[]).includes(rawPreset)
    ? (rawPreset as ProceduralMaterialPreset)
    : 'none';

  const posArr = Array.isArray(p.position) ? p.position : [0, 0.5, 0];
  const rotArr = Array.isArray(p.rotation) ? p.rotation : [0, 0, 0];
  const sclArr = Array.isArray(p.scale) ? p.scale : [1, 1, 1];

  const name = (typeof p.name === 'string' ? p.name.trim() : `Part ${idx + 1}`).slice(0, 48) || `Part ${idx + 1}`;
  const emissiveIntensity = clamp(p.emissiveIntensity, 0, 1.5, 0);

  return {
    name,
    shape,
    position: [
      Number(clamp(posArr[0], -12, 12, 0).toFixed(3)),
      Number(clamp(posArr[1], -6, 16, 0.5).toFixed(3)),
      Number(clamp(posArr[2], -12, 12, 0).toFixed(3)),
    ],
    rotation: [
      Number(clamp(rotArr[0], -360, 360, 0).toFixed(2)),
      Number(clamp(rotArr[1], -360, 360, 0).toFixed(2)),
      Number(clamp(rotArr[2], -360, 360, 0).toFixed(2)),
    ],
    scale: [
      Number(clamp(sclArr[0], 0.04, 12, 1).toFixed(3)),
      Number(clamp(sclArr[1], 0.04, 12, 1).toFixed(3)),
      Number(clamp(sclArr[2], 0.04, 12, 1).toFixed(3)),
    ],
    color: sanitizeHex(p.color, '#9aa3b2'),
    roughness: Number(clamp(p.roughness, 0.12, 1, 0.58).toFixed(2)),
    metalness: Number(clamp(p.metalness, 0, 1, 0.1).toFixed(2)),
    preset,
    flatShading: Boolean(p.flatShading),
    emissive: emissiveIntensity > 0 ? sanitizeHex(p.emissive, '#000000') : '#000000',
    emissiveIntensity: Number(emissiveIntensity.toFixed(2)),
    clearcoat: Number(clamp(p.clearcoat, 0, 1, 0).toFixed(2)),
  };
}

function createShapeGeo(shape: BlueprintPartShape): THREE.BufferGeometry {
  if (shape === 'roundedBox') {
    return new RoundedBoxGeometry(1, 1, 1, 4, 0.1);
  }
  return createPrimitiveBufferGeometry(shape, false);
}

/**
 * Converts a structured 3D blueprint into real, editable, sculptable Three.js SceneObjects
 * wrapped under a named root group so the entire assembly moves or exports cleanly.
 */
export function blueprintToSceneObjects(bp: AssetBlueprint): { objects: SceneObject[]; rootId: string; totalTris: number } {
  const safeParts = bp.parts
    .slice(0, MAX_BLUEPRINT_PARTS)
    .map((part, idx) => sanitizeBlueprintPart(part, idx))
    .filter((p): p is BlueprintPart => p !== null);

  const rootDummy = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const rootId = makeObjectId('grp');
  const root: SceneObject = {
    id: rootId,
    name: bp.title.slice(0, 48) || 'Creation',
    kind: 'group',
    parentId: null,
    sourceType: 'group',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    material: {
      color: '#9aa3b2',
      roughness: 0.6,
      metalness: 0.1,
      flatShading: false,
      preset: 'none',
    },
    geometry: serializeGeometry(rootDummy, 1),
  };
  rootDummy.dispose();

  let totalTris = 0;
  const meshes: SceneObject[] = safeParts.map((part) => {
    const geo = createShapeGeo(part.shape);
    const mat: ObjectMaterial = {
      color: part.color,
      roughness: part.roughness,
      metalness: part.metalness,
      flatShading: part.flatShading,
      normalMode: part.flatShading ? 'flat' : 'auto',
      autoSmoothAngle: 44,
      preset: part.preset,
      emissive: part.emissive || '#000000',
      emissiveIntensity: part.emissiveIntensity || 0,
      clearcoat: part.clearcoat || 0,
      envIntensity: 0.68,
      matcap: 'none',
    };
    const serialized = serializeGeometry(geo, 1);
    totalTris += countGeometryTriangles(serialized);
    geo.dispose();

    const sourceType: PrimitiveType | 'procedural' =
      part.shape === 'roundedBox' ? 'procedural' : part.shape;

    return {
      id: makeObjectId('obj'),
      name: part.name,
      kind: 'mesh',
      parentId: rootId,
      sourceType,
      position: [...part.position],
      rotation: [...part.rotation],
      scale: [...part.scale],
      visible: true,
      locked: false,
      material: mat,
      geometry: serialized,
    };
  });

  return { objects: [root, ...meshes], rootId, totalTris };
}

/**
 * Extracts a compact, Firestore-friendly procedural blueprint from current scene meshes
 * so any creator can share their builds with the community (stays far below 1MB!).
 */
export function sceneObjectsToBlueprintParts(objects: SceneObject[]): {
  parts: BlueprintPart[];
  triangleEstimate: number;
  accentColor: string;
} {
  const byId = new Map<string, SceneObject>();
  for (const o of objects) byId.set(o.id, o);

  const worldPos = (o: SceneObject): [number, number, number] => {
    let [x, y, z] = o.position;
    let cur = o.parentId ? byId.get(o.parentId) : undefined;
    let guard = 0;
    while (cur && guard < 8) {
      x += cur.position[0];
      y += cur.position[1];
      z += cur.position[2];
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      guard++;
    }
    return [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))];
  };

  const meshObjs = objects
    .filter((o) => o.kind !== 'group' && o.kind !== 'light' && o.visible)
    .slice(0, MAX_BLUEPRINT_PARTS);

  let triangleEstimate = 0;
  const parts: BlueprintPart[] = meshObjs.map((o) => {
    triangleEstimate += countGeometryTriangles(o.geometry);
    let shape: BlueprintPartShape = 'roundedBox';
    if ((ALLOWED_SHAPES as readonly string[]).includes(o.sourceType)) {
      shape = o.sourceType as BlueprintPartShape;
    } else if (o.name.toLowerCase().includes('cube')) {
      shape = 'roundedBox';
    } else {
      shape = 'box';
    }

    // Approximate bounding scale if geometry is custom-sized (e.g. Default Cube 1.6x1.6x1.6)
    const pos = o.geometry.positions;
    let sx = o.scale[0];
    let sy = o.scale[1];
    let sz = o.scale[2];
    if (pos.length >= 3 && (o.sourceType === 'procedural' || o.sourceType === 'imported')) {
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        if (pos[i] < minX) minX = pos[i];
        if (pos[i] > maxX) maxX = pos[i];
        if (pos[i + 1] < minY) minY = pos[i + 1];
        if (pos[i + 1] > maxY) maxY = pos[i + 1];
        if (pos[i + 2] < minZ) minZ = pos[i + 2];
        if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
      }
      const dx = Math.max(0.08, maxX - minX);
      const dy = Math.max(0.08, maxY - minY);
      const dz = Math.max(0.08, maxZ - minZ);
      sx = Number(clamp(dx * Math.abs(o.scale[0]), 0.06, 12, 1).toFixed(3));
      sy = Number(clamp(dy * Math.abs(o.scale[1]), 0.06, 12, 1).toFixed(3));
      sz = Number(clamp(dz * Math.abs(o.scale[2]), 0.06, 12, 1).toFixed(3));
    }

    return {
      name: o.name.slice(0, 48) || 'Part',
      shape,
      position: worldPos(o),
      rotation: [
        Number(clamp(o.rotation[0], -360, 360, 0).toFixed(1)),
        Number(clamp(o.rotation[1], -360, 360, 0).toFixed(1)),
        Number(clamp(o.rotation[2], -360, 360, 0).toFixed(1)),
      ],
      scale: [sx, sy, sz],
      color: sanitizeHex(o.material.color, '#9aa3b2'),
      roughness: Number(clamp(o.material.roughness, 0.12, 1, 0.58).toFixed(2)),
      metalness: Number(clamp(o.material.metalness, 0, 1, 0.1).toFixed(2)),
      preset: (ALLOWED_PRESETS as readonly string[]).includes(o.material.preset || 'none')
        ? (o.material.preset || 'none')
        : 'none',
      flatShading: Boolean(o.material.flatShading),
      emissive: sanitizeHex(o.material.emissive, '#000000'),
      emissiveIntensity: Number(clamp(o.material.emissiveIntensity, 0, 1.5, 0).toFixed(2)),
      clearcoat: Number(clamp(o.material.clearcoat, 0, 1, 0).toFixed(2)),
    };
  });

  const accentColor = parts[0]?.color || '#e87a2a';
  return { parts, triangleEstimate, accentColor };
}

export function estimateBlueprintTriangles(parts: BlueprintPart[]): number {
  const map: Record<BlueprintPartShape, number> = {
    box: 12,
    roundedBox: 192,
    slab: 12,
    wedge: 8,
    cylinder: 64,
    sphere: 224,
    cone: 32,
    torus: 288,
    capsule: 160,
    icosahedron: 20,
  };
  return parts.reduce((sum, p) => sum + (map[p.shape] ?? 24), 0);
}
