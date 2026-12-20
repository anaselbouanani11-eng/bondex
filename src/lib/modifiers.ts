import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  buildWeldData,
  countGeometryTriangles,
  deserializeGeometry,
  ensureBoxUVs,
  MAX_TRIANGLES_PER_MESH,
  serializeGeometry,
  subdivideGeometry,
} from './geometryOps';
import type { ModifierItem, NormalShadingMode, SerializedGeometry } from '../types';

let modId = 1;
let stackEvalSeq = 100;
export function makeModifierId(type: ModifierItem['type']): string {
  modId += 1;
  return `mod_${type}_${Date.now().toString(36)}_${modId}`;
}

/**
 * Evaluates a non-destructive ordered modifier stack on top of a mesh's baseGeometry.
 */
export function evaluateModifierStack(
  base: SerializedGeometry,
  stack: ModifierItem[]
): SerializedGeometry {
  const active = stack.filter((m) => m.enabled);
  if (active.length === 0) return base;

  let current: SerializedGeometry = base;
  for (const mod of active) {
    let geo = deserializeGeometry(current);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    geo.computeBoundingBox();
    const box = geo.boundingBox || new THREE.Box3();
    const size = new THREE.Vector3();
    box.getSize(size);
    const height = Math.max(size.y, 0.001);

    if (mod.type === 'subdivide') {
      const sub = subdivideGeometry(current);
      geo.dispose();
      if (sub) current = sub;
      continue;
    }

    if (mod.type === 'bevel') {
      const sub = subdivideGeometry(current);
      geo.dispose();
      if (!sub) continue;
      geo = deserializeGeometry(sub);
      const sp = geo.attributes.position as THREE.BufferAttribute;
      const weld = buildWeldData(sp.array as Float32Array, geo.index ? (geo.index.array as Uint32Array) : null);
      const snap = new Float32Array(sp.array as Float32Array);
      const k = Math.max(0.05, Math.min(0.65, mod.amount || 0.25));
      for (let g = 0; g < weld.groups.length; g++) {
        const nb = weld.adjacency[g];
        if (!nb.length) continue;
        const rep = weld.groups[g][0];
        let ax = 0, ay = 0, az = 0;
        for (const ng of nb) {
          const nr = weld.groups[ng][0];
          ax += snap[nr * 3]; ay += snap[nr * 3 + 1]; az += snap[nr * 3 + 2];
        }
        ax /= nb.length; ay /= nb.length; az /= nb.length;
        const nx = snap[rep * 3] + (ax - snap[rep * 3]) * k;
        const ny = snap[rep * 3 + 1] + (ay - snap[rep * 3 + 1]) * k;
        const nz = snap[rep * 3 + 2] + (az - snap[rep * 3 + 2]) * k;
        for (const vi of weld.groups[g]) sp.setXYZ(vi, nx, ny, nz);
      }
      sp.needsUpdate = true;
    } else if (mod.type === 'smooth') {
      const weld = buildWeldData(pos.array as Float32Array, geo.index ? (geo.index.array as Uint32Array) : null);
      const snap = new Float32Array(pos.array as Float32Array);
      const k = Math.max(0.05, Math.min(0.85, mod.amount || 0.38));
      for (let g = 0; g < weld.groups.length; g++) {
        const nb = weld.adjacency[g];
        if (!nb.length) continue;
        const rep = weld.groups[g][0];
        let ax = 0, ay = 0, az = 0;
        for (const ng of nb) {
          const nr = weld.groups[ng][0];
          ax += snap[nr * 3]; ay += snap[nr * 3 + 1]; az += snap[nr * 3 + 2];
        }
        ax /= nb.length; ay /= nb.length; az /= nb.length;
        const nx = snap[rep * 3] + (ax - snap[rep * 3]) * k;
        const ny = snap[rep * 3 + 1] + (ay - snap[rep * 3 + 1]) * k;
        const nz = snap[rep * 3 + 2] + (az - snap[rep * 3 + 2]) * k;
        for (const vi of weld.groups[g]) pos.setXYZ(vi, nx, ny, nz);
      }
      pos.needsUpdate = true;
    } else if (mod.type === 'taper') {
      const amt = Math.max(-0.85, Math.min(0.85, mod.amount || 0.35));
      for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - box.min.y) / height;
        const f = Math.max(0.15, 1 - t * amt);
        pos.setX(i, pos.getX(i) * f);
        pos.setZ(i, pos.getZ(i) * f);
      }
      pos.needsUpdate = true;
    } else if (mod.type === 'twist') {
      const rad = THREE.MathUtils.degToRad((mod.amount || 45) * 2);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const t = (y - box.min.y) / height - 0.5;
        const ang = t * rad;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        pos.setX(i, x * c - z * s);
        pos.setZ(i, x * s + z * c);
      }
      pos.needsUpdate = true;
    } else if (mod.type === 'bend') {
      const k = (mod.amount || 0.5) * 0.9;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const t = (y - box.min.y) / height - 0.5;
        const ang = t * k;
        pos.setX(i, x * Math.cos(ang) - (y - box.min.y) * Math.sin(ang) * 0.35);
        pos.setY(i, box.min.y + (y - box.min.y) * Math.cos(ang) + Math.abs(x) * Math.sin(ang) * 0.25);
      }
      pos.needsUpdate = true;
    } else if (mod.type === 'solidify') {
      if (countGeometryTriangles(current) * 2 <= MAX_TRIANGLES_PER_MESH) {
        const outer = geo.toNonIndexed();
        outer.computeVertexNormals();
        const inner = outer.clone();
        const ip = inner.attributes.position as THREE.BufferAttribute;
        const inr = inner.attributes.normal as THREE.BufferAttribute;
        const thick = Math.max(0.015, mod.amount || 0.06);
        for (let i = 0; i < ip.count; i += 3) {
          const pts: Array<[number, number, number]> = [];
          for (let k = 0; k < 3; k++) {
            pts.push([
              ip.getX(i + k) - inr.getX(i + k) * thick,
              ip.getY(i + k) - inr.getY(i + k) * thick,
              ip.getZ(i + k) - inr.getZ(i + k) * thick,
            ]);
          }
          ip.setXYZ(i, ...pts[0]);
          ip.setXYZ(i + 1, ...pts[2]);
          ip.setXYZ(i + 2, ...pts[1]);
        }
        ip.needsUpdate = true;
        const merged = mergeGeometries([outer, inner], false);
        outer.dispose(); inner.dispose(); geo.dispose();
        if (!merged) continue;
        geo = merged;
      }
    } else if (mod.type === 'mirror') {
      if (countGeometryTriangles(current) * 2 <= MAX_TRIANGLES_PER_MESH) {
        const axis = mod.axis || 'x';
        const offset = mod.amount || 0.5;
        const a = geo.toNonIndexed();
        const b = geo.toNonIndexed();
        const bp = b.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < bp.count; i += 3) {
          const v = [0, 1, 2].map((k) => [
            bp.getX(i + k) * (axis === 'x' ? -1 : 1),
            bp.getY(i + k) * (axis === 'y' ? -1 : 1),
            bp.getZ(i + k) * (axis === 'z' ? -1 : 1),
          ] as [number, number, number]);
          bp.setXYZ(i, ...v[0]);
          bp.setXYZ(i + 1, ...v[2]);
          bp.setXYZ(i + 2, ...v[1]);
        }
        bp.needsUpdate = true;
        if (axis === 'x') { a.translate(offset, 0, 0); b.translate(-offset, 0, 0); }
        else if (axis === 'y') { a.translate(0, offset, 0); b.translate(0, -offset, 0); }
        else { a.translate(0, 0, offset); b.translate(0, 0, -offset); }
        const merged = mergeGeometries([a, b], false);
        a.dispose(); b.dispose(); geo.dispose();
        if (!merged) continue;
        geo = merged;
      }
    } else if (mod.type === 'array') {
      const count = Math.max(2, Math.min(8, Math.round(mod.count || 3)));
      if (countGeometryTriangles(current) * count <= MAX_TRIANGLES_PER_MESH) {
        const axis = mod.axis || 'x';
        const step = mod.amount || Math.max(0.4, (axis === 'x' ? size.x : axis === 'y' ? size.y : size.z) * 1.15);
        const list: THREE.BufferGeometry[] = [];
        for (let c = 0; c < count; c++) {
          const g = geo.toNonIndexed();
          const off = (c - (count - 1) * 0.5) * step;
          if (axis === 'x') g.translate(off, 0, 0);
          else if (axis === 'y') g.translate(0, off, 0);
          else g.translate(0, 0, off);
          list.push(g);
        }
        const merged = mergeGeometries(list, false);
        list.forEach((l) => l.dispose());
        geo.dispose();
        if (!merged) continue;
        geo = merged;
      }
    }

    geo.computeVertexNormals();
    if (!geo.attributes.uv) ensureBoxUVs(geo);
    stackEvalSeq = Math.max(stackEvalSeq + 1, current.revision + 1, base.revision + 1);
    current = serializeGeometry(geo, stackEvalSeq);
    geo.dispose();
  }

  return current;
}

/**
 * Computes crease-aware normals supporting Blender's Smooth, Flat, and Auto-Smooth (angle threshold).
 */
export function applyNormalShading(
  geo: THREE.BufferGeometry,
  mode: NormalShadingMode,
  autoSmoothDeg = 42
): void {
  if (mode === 'smooth') {
    geo.computeVertexNormals();
    return;
  }
  if (mode === 'flat') {
    // Three.js handles flatShading via material.flatShading, but computing clean normals avoids artifacts
    geo.computeVertexNormals();
    return;
  }
  // Auto-Smooth: average adjacent face normals only when angle <= autoSmoothDeg
  if (geo.index) {
    // Indexed fallback uses smooth normals for speed without allocating a non-indexed copy
    geo.computeVertexNormals();
    return;
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  const cosLimit = Math.cos(THREE.MathUtils.degToRad(Math.max(10, Math.min(89, autoSmoothDeg))));
  const faceNormals: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceNormals.push(new THREE.Vector3().crossVectors(ab, ac).normalize());
  }

  // Group vertices spatially and average normals within crease threshold
  const keyMap = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    const arr = keyMap.get(k);
    if (arr) arr.push(i);
    else keyMap.set(k, [i]);
  }

  const outNormals = new Float32Array(pos.count * 3);
  const sum = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    const fn = faceNormals[t];
    for (let v = 0; v < 3; v++) {
      const vi = t * 3 + v;
      const k = `${Math.round(pos.getX(vi) * 500)},${Math.round(pos.getY(vi) * 500)},${Math.round(pos.getZ(vi) * 500)}`;
      const peers = keyMap.get(k) || [vi];
      sum.set(0, 0, 0);
      for (const pi of peers) {
        const pn = faceNormals[Math.floor(pi / 3)];
        if (fn.dot(pn) >= cosLimit) sum.add(pn);
      }
      if (sum.lengthSq() < 1e-6) sum.copy(fn);
      else sum.normalize();
      outNormals[vi * 3] = sum.x;
      outNormals[vi * 3 + 1] = sum.y;
      outNormals[vi * 3 + 2] = sum.z;
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
}
