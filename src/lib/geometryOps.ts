import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  MeshModifier,
  OriginTarget,
  PrimitiveType,
  SculptBrush,
  SerializedGeometry,
  StampAlpha,
} from '../types';

export const MAX_TRIANGLES_PER_MESH = 36000;
export const ROBLOX_MESH_TRIANGLE_LIMIT = 20000;

let idCounter = 1;
export function makeObjectId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

function createWedgeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5);
  shape.lineTo(0.5, -0.5);
  shape.lineTo(-0.5, 0.5);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  geo.computeVertexNormals();
  return geo;
}

export function ensureBoxUVs(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = nrm ? Math.abs(nrm.getX(i)) : 0;
    const ny = nrm ? Math.abs(nrm.getY(i)) : 1;
    const nz = nrm ? Math.abs(nrm.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x + 0.5;
      uvs[i * 2 + 1] = z + 0.5;
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z + 0.5;
      uvs[i * 2 + 1] = y + 0.5;
    } else {
      uvs[i * 2] = x + 0.5;
      uvs[i * 2 + 1] = y + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export function createPrimitiveBufferGeometry(
  type: PrimitiveType,
  sculptReady = false
): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  switch (type) {
    case 'box':
      geo = sculptReady
        ? new THREE.BoxGeometry(1, 1, 1, 8, 8, 8)
        : new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
      break;
    case 'cylinder':
      geo = sculptReady
        ? new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 10)
        : new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 2);
      break;
    case 'sphere':
      geo = sculptReady
        ? new THREE.SphereGeometry(0.65, 36, 28)
        : new THREE.SphereGeometry(0.5, 22, 16);
      break;
    case 'cone':
      geo = sculptReady
        ? new THREE.ConeGeometry(0.5, 1, 24, 8)
        : new THREE.ConeGeometry(0.5, 1, 18, 2);
      break;
    case 'torus':
      geo = sculptReady
        ? new THREE.TorusGeometry(0.38, 0.14, 18, 36)
        : new THREE.TorusGeometry(0.38, 0.12, 12, 24);
      break;
    case 'capsule':
      geo = sculptReady
        ? new THREE.CapsuleGeometry(0.4, 0.55, 12, 24)
        : new THREE.CapsuleGeometry(0.38, 0.55, 6, 16);
      break;
    case 'icosahedron':
      geo = new THREE.IcosahedronGeometry(0.55, sculptReady ? 3 : 1);
      break;
    case 'wedge':
      geo = createWedgeGeometry();
      break;
    case 'slab':
      geo = new THREE.BoxGeometry(1, 0.08, 1, 2, 1, 2);
      break;
    default:
      geo = new THREE.BoxGeometry(1, 1, 1);
  }
  geo.computeVertexNormals();
  if (!geo.attributes.uv) ensureBoxUVs(geo);
  return geo;
}

export function serializeGeometry(geo: THREE.BufferGeometry, revision = 1): SerializedGeometry {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (!geo.attributes.uv) {
    ensureBoxUVs(geo);
  }
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  const maskAttr = geo.attributes.mask;
  const positions = new Float32Array(posAttr.array as Float32Array);
  const normals = new Float32Array(normAttr.array as Float32Array);
  const uvs = uvAttr ? new Float32Array(uvAttr.array as Float32Array) : null;
  const mask = maskAttr ? new Float32Array(maskAttr.array as Float32Array) : null;
  let indices: Uint32Array | null = null;
  if (geo.index) {
    indices = new Uint32Array(geo.index.array);
  }
  return { positions, normals, uvs, indices, mask, revision };
}

export function deserializeGeometry(data: SerializedGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vCount = Math.floor(data.positions.length / 3);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.positions), 3));
  if (data.normals && data.normals.length === data.positions.length) {
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(data.normals), 3));
  } else {
    geo.computeVertexNormals();
  }
  if (data.uvs && data.uvs.length === vCount * 2) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(data.uvs), 2));
  } else {
    ensureBoxUVs(geo);
  }
  if (data.mask && data.mask.length === vCount) {
    geo.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(data.mask), 1));
  }
  if (data.indices && data.indices.length > 0) {
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(data.indices), 1));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function countGeometryTriangles(data: SerializedGeometry): number {
  return data.indices
    ? Math.floor(data.indices.length / 3)
    : Math.floor(data.positions.length / 9);
}

export function countGeometryVertices(data: SerializedGeometry): number {
  return Math.floor(data.positions.length / 3);
}

export interface WeldData {
  vertexToGroup: Int32Array;
  groups: number[][];
  mirrorGroup: Int32Array;
  adjacency: number[][];
}

function posKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
}

export function buildWeldData(positions: Float32Array, indices: Uint32Array | null): WeldData {
  const vCount = Math.floor(positions.length / 3);
  const keyMap = new Map<string, number>();
  const vertexToGroup = new Int32Array(vCount);
  const groups: number[][] = [];
  const groupPos: Array<[number, number, number]> = [];

  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const key = posKey(x, y, z);
    let g = keyMap.get(key);
    if (g === undefined) {
      g = groups.length;
      keyMap.set(key, g);
      groups.push([i]);
      groupPos.push([x, y, z]);
    } else {
      groups[g].push(i);
    }
    vertexToGroup[i] = g;
  }

  const mirrorGroup = new Int32Array(groups.length);
  mirrorGroup.fill(-1);
  for (let g = 0; g < groups.length; g++) {
    const [x, y, z] = groupPos[g];
    if (Math.abs(x) < 0.002) {
      mirrorGroup[g] = g;
      continue;
    }
    const m = keyMap.get(posKey(-x, y, z));
    if (m !== undefined) mirrorGroup[g] = m;
  }

  const adjSets: Array<Set<number>> = Array.from({ length: groups.length }, () => new Set());
  const triCount = indices ? Math.floor(indices.length / 3) : Math.floor(vCount / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices ? indices[t * 3] : t * 3;
    const b = indices ? indices[t * 3 + 1] : t * 3 + 1;
    const c = indices ? indices[t * 3 + 2] : t * 3 + 2;
    const ga = vertexToGroup[a];
    const gb = vertexToGroup[b];
    const gc = vertexToGroup[c];
    if (ga !== gb) {
      adjSets[ga].add(gb);
      adjSets[gb].add(ga);
    }
    if (gb !== gc) {
      adjSets[gb].add(gc);
      adjSets[gc].add(gb);
    }
    if (gc !== ga) {
      adjSets[gc].add(ga);
      adjSets[ga].add(gc);
    }
  }

  return {
    vertexToGroup,
    groups,
    mirrorGroup,
    adjacency: adjSets.map((s) => Array.from(s)),
  };
}

export function getEditableHandles(
  geo: THREE.BufferGeometry,
  weld: WeldData,
  maxHandles = 700
): Array<{ groupIndex: number; x: number; y: number; z: number }> {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const total = weld.groups.length;
  const step = total > maxHandles ? Math.ceil(total / maxHandles) : 1;
  const result: Array<{ groupIndex: number; x: number; y: number; z: number }> = [];
  for (let g = 0; g < total; g += step) {
    const vi = weld.groups[g][0];
    result.push({
      groupIndex: g,
      x: pos.getX(vi),
      y: pos.getY(vi),
      z: pos.getZ(vi),
    });
  }
  return result;
}

/**
 * Translates a welded vertex group with optional X-symmetry and soft proportional falloff.
 */
export function moveVertexGroup(
  geo: THREE.BufferGeometry,
  weld: WeldData,
  groupIndex: number,
  targetLocal: THREE.Vector3,
  symmetryX: boolean,
  proportional = false,
  proportionalRadius = 0.6
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const members = weld.groups[groupIndex];
  if (!members) return;

  const rep = members[0];
  const oldX = pos.getX(rep);
  const oldY = pos.getY(rep);
  const oldZ = pos.getZ(rep);
  const isCenter = Math.abs(targetLocal.x) < 0.008 && weld.mirrorGroup[groupIndex] === groupIndex;
  const tx = isCenter && symmetryX ? 0 : targetLocal.x;
  const deltaX = tx - oldX;
  const deltaY = targetLocal.y - oldY;
  const deltaZ = targetLocal.z - oldZ;

  if (proportional && proportionalRadius > 0.02) {
    const rSq = proportionalRadius * proportionalRadius;
    for (let g = 0; g < weld.groups.length; g++) {
      const m = weld.groups[g];
      const v0 = m[0];
      const vx = pos.getX(v0);
      const vy = pos.getY(v0);
      const vz = pos.getZ(v0);
      const dx = vx - oldX;
      const dy = vy - oldY;
      const dz = vz - oldZ;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > rSq) continue;
      const t = Math.sqrt(dSq) / proportionalRadius;
      const w = (1 - t * t) * (1 - t * t);
      for (const vi of m) {
        pos.setXYZ(vi, vx + deltaX * w, vy + deltaY * w, vz + deltaZ * w);
      }
      if (symmetryX) {
        const mg = weld.mirrorGroup[g];
        if (mg !== -1 && mg !== g) {
          for (const vi of weld.groups[mg]) {
            pos.setXYZ(vi, pos.getX(vi) - deltaX * w, pos.getY(vi) + deltaY * w, pos.getZ(vi) + deltaZ * w);
          }
        }
      }
    }
  } else {
    for (const vi of members) {
      pos.setXYZ(vi, tx, targetLocal.y, targetLocal.z);
    }
    if (symmetryX) {
      const mGroup = weld.mirrorGroup[groupIndex];
      if (mGroup !== -1 && mGroup !== groupIndex) {
        for (const vi of weld.groups[mGroup]) {
          pos.setXYZ(vi, -targetLocal.x, targetLocal.y, targetLocal.z);
        }
      }
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

function sampleAlpha(
  alpha: StampAlpha,
  dx: number,
  dy: number,
  dz: number,
  radius: number,
  hardness: number
): number {
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const t = Math.min(1, dist / Math.max(radius, 0.001));
  const soft = Math.pow(Math.max(0, 1 - t * t), 2.2 - Math.min(1.8, hardness * 1.6));
  if (alpha === 'none' || alpha === 'radial') return soft;
  if (alpha === 'ridge') {
    const wave = Math.cos(t * Math.PI * 3.0) * 0.5 + 0.5;
    return soft * (0.3 + 0.7 * wave);
  }
  if (alpha === 'square') {
    const box = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / Math.max(radius, 0.001);
    return box <= 0.9 ? Math.max(0, 1 - Math.pow(box, 3)) : 0;
  }
  if (alpha === 'cracked') {
    const crack = Math.abs(Math.sin((dx * 22 + dy * 13) / Math.max(radius, 0.05)));
    return soft * (crack < 0.25 ? -0.9 : 0.35);
  }
  // pore
  const pore = Math.sin((dx * 31) / Math.max(radius, 0.05)) * Math.sin((dz * 31) / Math.max(radius, 0.05));
  return soft * (pore > 0.35 ? 1.1 : 0.12);
}

function pseudoNoise3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 19.31 + y * 37.73 + z * 51.17) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export interface SculptOptions {
  radius: number;
  strength: number;
  hardness?: number;
  stampAlpha?: StampAlpha;
  noiseAmount?: number;
  symmetryX: boolean;
  symmetryY?: boolean;
  symmetryZ?: boolean;
  grabDeltaLocal?: THREE.Vector3 | null;
  maskErase?: boolean;
}

function ensureMaskAttr(geo: THREE.BufferGeometry): THREE.BufferAttribute {
  const count = geo.attributes.position.count;
  let mask = geo.attributes.mask as THREE.BufferAttribute | undefined;
  if (!mask || mask.count !== count) {
    mask = new THREE.BufferAttribute(new Float32Array(count), 1);
    geo.setAttribute('mask', mask);
  }
  return mask;
}

function applyBrushAtCenter(
  pos: Float32Array,
  mask: Float32Array,
  weld: WeldData,
  brush: SculptBrush,
  center: THREE.Vector3,
  normal: THREE.Vector3,
  radius: number,
  strength: number,
  hardness: number,
  stampAlpha: StampAlpha,
  noiseAmount: number,
  grabDelta: THREE.Vector3 | null,
  maskErase: boolean
): boolean {
  const rSq = radius * radius;
  let touched = false;
  const gCount = weld.groups.length;
  const snapshot = brush === 'smooth' ? new Float32Array(pos) : null;

  for (let g = 0; g < gCount; g++) {
    const rep = weld.groups[g][0];
    const x = pos[rep * 3];
    const y = pos[rep * 3 + 1];
    const z = pos[rep * 3 + 2];

    const dx = x - center.x;
    const dy = y - center.y;
    const dz = z - center.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq > rSq) continue;

    const falloff = sampleAlpha(stampAlpha, dx, dy, dz, radius, hardness);
    if (Math.abs(falloff) <= 0.0001) continue;

    if (brush === 'mask') {
      const mVal = mask[rep];
      const delta = Math.abs(falloff) * strength * 0.45 * (maskErase ? -1 : 1);
      const next = Math.max(0, Math.min(1, mVal + delta));
      for (const vi of weld.groups[g]) mask[vi] = next;
      touched = true;
      continue;
    }

    const maskAllow = 1 - Math.max(0, Math.min(1, mask[rep]));
    if (maskAllow <= 0.01) continue;

    const noiseFactor = noiseAmount > 0 ? 1 + pseudoNoise3(x * 4, y * 4, z * 4) * noiseAmount * 1.4 : 1;
    const f = falloff * maskAllow * noiseFactor;

    let nx = x;
    let ny = y;
    let nz = z;

    if (brush === 'draw') {
      const amt = f * strength * 0.068;
      nx += normal.x * amt;
      ny += normal.y * amt;
      nz += normal.z * amt;
    } else if (brush === 'carve') {
      const amt = f * strength * 0.068;
      nx -= normal.x * amt;
      ny -= normal.y * amt;
      nz -= normal.z * amt;
    } else if (brush === 'inflate') {
      const len = Math.max(Math.hypot(x, y, z), 0.001);
      const amt = f * strength * 0.06;
      nx += (x / len) * amt;
      ny += (y / len) * amt;
      nz += (z / len) * amt;
    } else if (brush === 'crease') {
      const amt = f * strength * 0.08;
      nx += (center.x - x) * amt * 0.65 - normal.x * amt * 0.55;
      ny += (center.y - y) * amt * 0.65 - normal.y * amt * 0.55;
      nz += (center.z - z) * amt * 0.65 - normal.z * amt * 0.55;
    } else if (brush === 'clayStrips') {
      const planeDist = dx * normal.x + dy * normal.y + dz * normal.z;
      const strip = Math.max(-0.5, 0.045 - planeDist) * f * strength * 0.85;
      nx += normal.x * strip;
      ny += normal.y * strip;
      nz += normal.z * strip;
    } else if (brush === 'flatten') {
      const signedDist = dx * normal.x + dy * normal.y + dz * normal.z;
      const amt = f * strength * 0.35;
      nx -= normal.x * signedDist * amt;
      ny -= normal.y * signedDist * amt;
      nz -= normal.z * signedDist * amt;
    } else if (brush === 'pinch') {
      const amt = f * strength * 0.13;
      nx += (center.x - x) * amt;
      ny += (center.y - y) * amt;
      nz += (center.z - z) * amt;
    } else if ((brush === 'grab' || brush === 'snakeHook') && grabDelta) {
      const gain = brush === 'snakeHook' ? 1.55 : 1.0;
      const amt = f * strength * gain;
      nx += grabDelta.x * amt;
      ny += grabDelta.y * amt;
      nz += grabDelta.z * amt;
    } else if (brush === 'smooth' && snapshot) {
      const neighbors = weld.adjacency[g];
      if (neighbors.length === 0) continue;
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (const ng of neighbors) {
        const nr = weld.groups[ng][0];
        ax += snapshot[nr * 3];
        ay += snapshot[nr * 3 + 1];
        az += snapshot[nr * 3 + 2];
      }
      ax /= neighbors.length;
      ay /= neighbors.length;
      az /= neighbors.length;
      const amt = f * strength * 0.45;
      nx += (ax - x) * amt;
      ny += (ay - y) * amt;
      nz += (az - z) * amt;
    }

    for (const vi of weld.groups[g]) {
      pos[vi * 3] = nx;
      pos[vi * 3 + 1] = ny;
      pos[vi * 3 + 2] = nz;
    }
    touched = true;
  }
  return touched;
}

export function applySculptBrush(
  geo: THREE.BufferGeometry,
  weld: WeldData,
  brush: SculptBrush,
  hitLocal: THREE.Vector3,
  normalLocal: THREE.Vector3,
  opts: SculptOptions
): boolean {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const maskAttr = ensureMaskAttr(geo);
  const mask = maskAttr.array as Float32Array;

  const mirrors: Array<[number, number, number]> = [[1, 1, 1]];
  if (opts.symmetryX) {
    for (const [sx, sy, sz] of [...mirrors]) mirrors.push([-sx, sy, sz]);
  }
  if (opts.symmetryY) {
    for (const [sx, sy, sz] of [...mirrors]) mirrors.push([sx, -sy, sz]);
  }
  if (opts.symmetryZ) {
    for (const [sx, sy, sz] of [...mirrors]) mirrors.push([sx, sy, -sz]);
  }

  let anyChanged = false;
  for (const [sx, sy, sz] of mirrors) {
    const h = new THREE.Vector3(hitLocal.x * sx, hitLocal.y * sy, hitLocal.z * sz);
    const n = new THREE.Vector3(normalLocal.x * sx, normalLocal.y * sy, normalLocal.z * sz);
    const g = opts.grabDeltaLocal
      ? new THREE.Vector3(opts.grabDeltaLocal.x * sx, opts.grabDeltaLocal.y * sy, opts.grabDeltaLocal.z * sz)
      : null;
    if (
      applyBrushAtCenter(
        pos,
        mask,
        weld,
        brush,
        h,
        n,
        opts.radius,
        opts.strength,
        opts.hardness ?? 0.5,
        opts.stampAlpha ?? 'radial',
        opts.noiseAmount ?? 0,
        g,
        Boolean(opts.maskErase)
      )
    ) {
      anyChanged = true;
    }
  }

  if (anyChanged) {
    if (brush === 'mask') {
      maskAttr.needsUpdate = true;
    } else {
      posAttr.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
  }
  return anyChanged;
}

export function invertGeometryMask(data: SerializedGeometry): SerializedGeometry {
  const vCount = Math.floor(data.positions.length / 3);
  const mask = new Float32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const cur = data.mask ? data.mask[i] : 0;
    mask[i] = 1 - Math.max(0, Math.min(1, cur));
  }
  return { ...data, mask, revision: data.revision + 1 };
}

export function clearGeometryMask(data: SerializedGeometry): SerializedGeometry {
  const vCount = Math.floor(data.positions.length / 3);
  return { ...data, mask: new Float32Array(vCount), revision: data.revision + 1 };
}

export function subdivideGeometry(data: SerializedGeometry): SerializedGeometry | null {
  const currentTris = countGeometryTriangles(data);
  if (currentTris * 4 > MAX_TRIANGLES_PER_MESH) return null;

  const oldPos = data.positions;
  const oldUv = data.uvs;
  const oldMask = data.mask;
  const hasMask = Boolean(oldMask && oldMask.length === oldPos.length / 3);
  const oldIdx = data.indices;

  const newPositions: number[] = Array.from(oldPos);
  const newUvs: number[] = oldUv ? Array.from(oldUv) : [];
  const newMask: number[] = hasMask && oldMask ? Array.from(oldMask) : [];
  const newIndices: number[] = [];
  const midpointCache = new Map<string, number>();

  const getIndex = (i: number) => (oldIdx ? oldIdx[i] : i);
  const getMidpoint = (a: number, b: number): number => {
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const key = `${min}_${max}`;
    const existing = midpointCache.get(key);
    if (existing !== undefined) return existing;

    const idx = newPositions.length / 3;
    newPositions.push(
      (oldPos[a * 3] + oldPos[b * 3]) * 0.5,
      (oldPos[a * 3 + 1] + oldPos[b * 3 + 1]) * 0.5,
      (oldPos[a * 3 + 2] + oldPos[b * 3 + 2]) * 0.5
    );
    if (oldUv) {
      newUvs.push(
        (oldUv[a * 2] + oldUv[b * 2]) * 0.5,
        (oldUv[a * 2 + 1] + oldUv[b * 2 + 1]) * 0.5
      );
    }
    if (hasMask && oldMask) {
      newMask.push((oldMask[a] + oldMask[b]) * 0.5);
    }
    midpointCache.set(key, idx);
    return idx;
  };

  for (let t = 0; t < currentTris; t++) {
    const a = getIndex(t * 3);
    const b = getIndex(t * 3 + 1);
    const c = getIndex(t * 3 + 2);
    const ab = getMidpoint(a, b);
    const bc = getMidpoint(b, c);
    const ca = getMidpoint(c, a);
    newIndices.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
  }

  const temp = new THREE.BufferGeometry();
  temp.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
  if (oldUv) temp.setAttribute('uv', new THREE.Float32BufferAttribute(newUvs, 2));
  if (hasMask) temp.setAttribute('mask', new THREE.Float32BufferAttribute(newMask, 1));
  temp.setIndex(newIndices);
  temp.computeVertexNormals();
  const out = serializeGeometry(temp, data.revision + 1);
  temp.dispose();
  return out;
}

/**
 * Spatial vertex-grid simplification (fast cluster decimate) or midpoint subdivide
 * to approximate the user's Auto-Remesh target triangle budget.
 */
export function remeshGeometryToTarget(
  data: SerializedGeometry,
  targetTris: number
): SerializedGeometry | null {
  let current = data;
  const clamped = Math.max(120, Math.min(MAX_TRIANGLES_PER_MESH, Math.round(targetTris)));
  let tris = countGeometryTriangles(current);

  if (tris * 2.2 < clamped) {
    while (countGeometryTriangles(current) * 4 <= Math.min(MAX_TRIANGLES_PER_MESH, clamped * 1.4)) {
      const next = subdivideGeometry(current);
      if (!next) break;
      current = next;
    }
    return current;
  }

  if (tris > clamped * 1.25) {
    const geo = deserializeGeometry(current);
    geo.computeBoundingBox();
    const box = geo.boundingBox || new THREE.Box3();
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const ratio = Math.sqrt(clamped / Math.max(tris, 1));
    const gridSteps = Math.max(6, Math.round(28 * ratio));
    const cell = maxDim / gridSteps;

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const idx = geo.index;
    const bucketMap = new Map<string, { sx: number; sy: number; sz: number; count: number; id: number }>();
    const mapOldToNew = new Int32Array(pos.count);
    const buckets: Array<{ sx: number; sy: number; sz: number; count: number }> = [];

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const kx = Math.round((x - box.min.x) / cell);
      const ky = Math.round((y - box.min.y) / cell);
      const kz = Math.round((z - box.min.z) / cell);
      const key = `${kx},${ky},${kz}`;
      let entry = bucketMap.get(key);
      if (!entry) {
        entry = { sx: 0, sy: 0, sz: 0, count: 0, id: buckets.length };
        bucketMap.set(key, entry);
        buckets.push(entry);
      }
      entry.sx += x;
      entry.sy += y;
      entry.sz += z;
      entry.count += 1;
      mapOldToNew[i] = entry.id;
    }

    const newPos = new Float32Array(buckets.length * 3);
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      newPos[i * 3] = b.sx / b.count;
      newPos[i * 3 + 1] = b.sy / b.count;
      newPos[i * 3 + 2] = b.sz / b.count;
    }

    const newIndices: number[] = [];
    const oldTris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let t = 0; t < oldTris; t++) {
      const a = mapOldToNew[idx ? idx.getX(t * 3) : t * 3];
      const b = mapOldToNew[idx ? idx.getX(t * 3 + 1) : t * 3 + 1];
      const c = mapOldToNew[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
      if (a !== b && b !== c && c !== a) {
        newIndices.push(a, b, c);
      }
    }

    geo.dispose();
    if (newIndices.length < 3) return null;
    const outGeo = new THREE.BufferGeometry();
    outGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
    outGeo.setIndex(newIndices);
    outGeo.computeVertexNormals();
    ensureBoxUVs(outGeo);
    const out = serializeGeometry(outGeo, data.revision + 1);
    outGeo.dispose();
    return out;
  }

  return applyMeshModifier(current, 'smooth');
}

function extrudeTopFaces(geo: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3();
  const threshold = box.max.y - (box.max.y - box.min.y) * 0.25;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) >= threshold) {
      pos.setY(i, pos.getY(i) + amount);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function insetTopFaces(geo: THREE.BufferGeometry, factor = 0.78): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3();
  const center = new THREE.Vector3();
  box.getCenter(center);
  const threshold = box.max.y - (box.max.y - box.min.y) * 0.22;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) >= threshold) {
      pos.setX(i, center.x + (pos.getX(i) - center.x) * factor);
      pos.setZ(i, center.z + (pos.getZ(i) - center.z) * factor);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function bevelGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const data = serializeGeometry(geo, 1);
  const sub = subdivideGeometry(data);
  if (!sub) return geo;
  const subGeo = deserializeGeometry(sub);
  const pos = subGeo.attributes.position as THREE.BufferAttribute;
  const weld = buildWeldData(pos.array as Float32Array, subGeo.index ? (subGeo.index.array as Uint32Array) : null);
  const snap = new Float32Array(pos.array as Float32Array);
  for (let g = 0; g < weld.groups.length; g++) {
    const nb = weld.adjacency[g];
    if (nb.length === 0) continue;
    const rep = weld.groups[g][0];
    let ax = 0, ay = 0, az = 0;
    for (const ng of nb) {
      const nr = weld.groups[ng][0];
      ax += snap[nr * 3];
      ay += snap[nr * 3 + 1];
      az += snap[nr * 3 + 2];
    }
    ax /= nb.length; ay /= nb.length; az /= nb.length;
    const nx = snap[rep * 3] + (ax - snap[rep * 3]) * 0.28;
    const ny = snap[rep * 3 + 1] + (ay - snap[rep * 3 + 1]) * 0.28;
    const nz = snap[rep * 3 + 2] + (az - snap[rep * 3 + 2]) * 0.28;
    for (const vi of weld.groups[g]) pos.setXYZ(vi, nx, ny, nz);
  }
  pos.needsUpdate = true;
  subGeo.computeVertexNormals();
  return subGeo;
}

function knifeSlicePlane(geo: THREE.BufferGeometry, axis: 'x' | 'y' | 'z', offset = 0): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const outPos: number[] = [];

  const getCoord = (v: THREE.Vector3) => (axis === 'x' ? v.x : axis === 'y' ? v.y : v.z) - offset;
  const lerpV = (a: THREE.Vector3, b: THREE.Vector3) => {
    const da = getCoord(a);
    const db = getCoord(b);
    const t = Math.abs(db - da) > 1e-6 ? -da / (db - da) : 0.5;
    return a.clone().lerp(b, Math.max(0, Math.min(1, t)));
  };
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    outPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < pos.count; i += 3) {
    const tri = [
      new THREE.Vector3().fromBufferAttribute(pos, i),
      new THREE.Vector3().fromBufferAttribute(pos, i + 1),
      new THREE.Vector3().fromBufferAttribute(pos, i + 2),
    ];
    const d = tri.map(getCoord);
    const posIdx: number[] = [];
    const negIdx: number[] = [];
    d.forEach((val, idx) => (val >= 0 ? posIdx.push(idx) : negIdx.push(idx)));

    if (posIdx.length === 0 || negIdx.length === 0) {
      pushTri(tri[0], tri[1], tri[2]);
    } else if (posIdx.length === 1) {
      const a = tri[posIdx[0]];
      const b = tri[negIdx[0]];
      const c = tri[negIdx[1]];
      const ab = lerpV(a, b);
      const ac = lerpV(a, c);
      pushTri(a, ab, ac);
      pushTri(ab, b, c);
      pushTri(ab, c, ac);
    } else {
      const a = tri[negIdx[0]];
      const b = tri[posIdx[0]];
      const c = tri[posIdx[1]];
      const ab = lerpV(a, b);
      const ac = lerpV(a, c);
      pushTri(a, ab, ac);
      pushTri(ab, b, c);
      pushTri(ab, c, ac);
    }
  }

  nonIdx.dispose();
  const res = new THREE.BufferGeometry();
  res.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  res.computeVertexNormals();
  ensureBoxUVs(res);
  return res;
}

export function applyMeshModifier(
  data: SerializedGeometry,
  modifier: MeshModifier,
  remeshTargetTris = 4000
): SerializedGeometry | null {
  if (modifier === 'subdivide') return subdivideGeometry(data);
  if (modifier === 'remesh') return remeshGeometryToTarget(data, remeshTargetTris);

  let geo = deserializeGeometry(data);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3();
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(size.y, 0.001);

  if (modifier === 'taper') {
    for (let i = 0; i < posAttr.count; i++) {
      const y = pos[i * 3 + 1];
      const t = (y - box.min.y) / height;
      const factor = 1 - t * 0.34;
      pos[i * 3] *= factor;
      pos[i * 3 + 2] *= factor;
    }
    posAttr.needsUpdate = true;
  } else if (modifier === 'twist') {
    for (let i = 0; i < posAttr.count; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const t = (y - box.min.y) / height - 0.5;
      const angle = t * (Math.PI * 0.5);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      pos[i * 3] = x * cos - z * sin;
      pos[i * 3 + 2] = x * sin + z * cos;
    }
    posAttr.needsUpdate = true;
  } else if (modifier === 'bend') {
    const bendStrength = 0.65;
    for (let i = 0; i < posAttr.count; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const t = (y - box.min.y) / height - 0.5;
      const angle = t * bendStrength;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      pos[i * 3] = x * cos - (y - box.min.y) * sin * 0.4;
      pos[i * 3 + 1] = box.min.y + (y - box.min.y) * cos + Math.abs(x) * sin * 0.35;
    }
    posAttr.needsUpdate = true;
  } else if (modifier === 'extrude') {
    geo = extrudeTopFaces(geo, Math.max(0.18, height * 0.25));
  } else if (modifier === 'inset') {
    geo = insetTopFaces(geo, 0.72);
  } else if (modifier === 'bevel') {
    const next = bevelGeometry(geo);
    if (next !== geo) {
      geo.dispose();
      geo = next;
    }
  } else if (modifier === 'array') {
    const count = countGeometryTriangles(data);
    if (count * 3 > MAX_TRIANGLES_PER_MESH) {
      geo.dispose();
      return null;
    }
    const step = Math.max(0.6, size.x * 1.18);
    const copies = [geo.toNonIndexed(), geo.toNonIndexed().translate(step, 0, 0), geo.toNonIndexed().translate(-step, 0, 0)];
    const merged = mergeGeometries(copies, false);
    copies.forEach((c) => c.dispose());
    geo.dispose();
    if (!merged) return null;
    geo = merged;
    geo.computeVertexNormals();
  } else if (modifier === 'mirror') {
    const count = countGeometryTriangles(data);
    if (count * 2 > MAX_TRIANGLES_PER_MESH) {
      geo.dispose();
      return null;
    }
    const a = geo.toNonIndexed();
    const b = geo.toNonIndexed();
    const bPos = b.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i += 3) {
      const x0 = -bPos.getX(i), y0 = bPos.getY(i), z0 = bPos.getZ(i);
      const x1 = -bPos.getX(i + 1), y1 = bPos.getY(i + 1), z1 = bPos.getZ(i + 1);
      const x2 = -bPos.getX(i + 2), y2 = bPos.getY(i + 2), z2 = bPos.getZ(i + 2);
      // Reverse winding to preserve outward normals
      bPos.setXYZ(i, x0, y0, z0);
      bPos.setXYZ(i + 1, x2, y2, z2);
      bPos.setXYZ(i + 2, x1, y1, z1);
    }
    bPos.needsUpdate = true;
    const offset = Math.max(0.1, size.x * 0.55);
    a.translate(offset, 0, 0);
    b.translate(-offset, 0, 0);
    const merged = mergeGeometries([a, b], false);
    a.dispose();
    b.dispose();
    geo.dispose();
    if (!merged) return null;
    geo = merged;
    geo.computeVertexNormals();
  } else if (modifier === 'solidify') {
    const count = countGeometryTriangles(data);
    if (count * 2 > MAX_TRIANGLES_PER_MESH) {
      geo.dispose();
      return null;
    }
    const outer = geo.toNonIndexed();
    outer.computeVertexNormals();
    const inner = outer.clone();
    const inPos = inner.attributes.position as THREE.BufferAttribute;
    const inNrm = inner.attributes.normal as THREE.BufferAttribute;
    const thick = Math.max(0.04, Math.min(size.x, size.y, size.z) * 0.08);
    for (let i = 0; i < inPos.count; i += 3) {
      const pts: Array<[number, number, number]> = [];
      for (let k = 0; k < 3; k++) {
        pts.push([
          inPos.getX(i + k) - inNrm.getX(i + k) * thick,
          inPos.getY(i + k) - inNrm.getY(i + k) * thick,
          inPos.getZ(i + k) - inNrm.getZ(i + k) * thick,
        ]);
      }
      inPos.setXYZ(i, ...pts[0]);
      inPos.setXYZ(i + 1, ...pts[2]);
      inPos.setXYZ(i + 2, ...pts[1]);
    }
    inPos.needsUpdate = true;
    const merged = mergeGeometries([outer, inner], false);
    outer.dispose();
    inner.dispose();
    geo.dispose();
    if (!merged) return null;
    geo = merged;
    geo.computeVertexNormals();
  } else if (modifier === 'weld') {
    const weld = buildWeldData(pos, data.indices);
    const snap = new Float32Array(pos);
    for (let g = 0; g < weld.groups.length; g++) {
      const rep = weld.groups[g][0];
      const wx = snap[rep * 3];
      const wy = snap[rep * 3 + 1];
      const wz = snap[rep * 3 + 2];
      for (const vi of weld.groups[g]) {
        pos[vi * 3] = wx;
        pos[vi * 3 + 1] = wy;
        pos[vi * 3 + 2] = wz;
      }
    }
    posAttr.needsUpdate = true;
  } else if (modifier === 'knifeSlice') {
    const next = knifeSlicePlane(geo, 'y', (box.min.y + box.max.y) * 0.5);
    geo.dispose();
    geo = next;
  } else if (modifier === 'loopCut') {
    const step1 = knifeSlicePlane(geo, 'x', (box.min.x + box.max.x) * 0.5);
    const step2 = knifeSlicePlane(step1, 'y', (box.min.y + box.max.y) * 0.5);
    step1.dispose();
    geo.dispose();
    geo = step2;
  } else if (modifier === 'smooth') {
    const weld = buildWeldData(pos, data.indices);
    const snapshot = new Float32Array(pos);
    for (let g = 0; g < weld.groups.length; g++) {
      const neighbors = weld.adjacency[g];
      if (neighbors.length === 0) continue;
      const rep = weld.groups[g][0];
      const cx = snapshot[rep * 3];
      const cy = snapshot[rep * 3 + 1];
      const cz = snapshot[rep * 3 + 2];
      let ax = 0, ay = 0, az = 0;
      for (const ng of neighbors) {
        const nr = weld.groups[ng][0];
        ax += snapshot[nr * 3];
        ay += snapshot[nr * 3 + 1];
        az += snapshot[nr * 3 + 2];
      }
      ax /= neighbors.length; ay /= neighbors.length; az /= neighbors.length;
      const nx = cx + (ax - cx) * 0.4;
      const ny = cy + (ay - cy) * 0.4;
      const nz = cz + (az - cz) * 0.4;
      for (const vi of weld.groups[g]) {
        pos[vi * 3] = nx;
        pos[vi * 3 + 1] = ny;
        pos[vi * 3 + 2] = nz;
      }
    }
    posAttr.needsUpdate = true;
  }

  geo.computeVertexNormals();
  const out = serializeGeometry(geo, data.revision + 1);
  geo.dispose();
  return out;
}

/**
 * Repositions an object's pivot/origin without visually jumping the mesh in world space.
 */
export function shiftGeometryOrigin(
  data: SerializedGeometry,
  position: [number, number, number],
  scale: [number, number, number],
  target: OriginTarget,
  cursor: [number, number, number]
): { geometry: SerializedGeometry; position: [number, number, number] } {
  const geo = deserializeGeometry(data);
  geo.computeBoundingBox();
  const box = geo.boundingBox || new THREE.Box3();
  const center = new THREE.Vector3();
  box.getCenter(center);

  const localShift = new THREE.Vector3(0, 0, 0);
  if (target === 'center') {
    localShift.copy(center);
  } else if (target === 'bottom') {
    localShift.set(center.x, box.min.y, center.z);
  } else if (target === 'cursor') {
    localShift.set(
      (cursor[0] - position[0]) / (scale[0] || 1),
      (cursor[1] - position[1]) / (scale[1] || 1),
      (cursor[2] - position[2]) / (scale[2] || 1)
    );
  } else {
    localShift.set(
      -position[0] / (scale[0] || 1),
      -position[1] / (scale[1] || 1),
      -position[2] / (scale[2] || 1)
    );
  }

  geo.translate(-localShift.x, -localShift.y, -localShift.z);
  geo.computeVertexNormals();
  const newPos: [number, number, number] = [
    Number((position[0] + localShift.x * scale[0]).toFixed(3)),
    Number((position[1] + localShift.y * scale[1]).toFixed(3)),
    Number((position[2] + localShift.z * scale[2]).toFixed(3)),
  ];
  const out = serializeGeometry(geo, data.revision + 1);
  geo.dispose();
  return { geometry: out, position: newPos };
}
