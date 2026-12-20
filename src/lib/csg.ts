import * as THREE from 'three';
import { serializeGeometry } from './geometryOps';
import type { BooleanOp, SceneObject, SerializedGeometry } from '../types';

const EPS = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;
const MAX_CSG_TRIS = 6000;

class CSGVertex {
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  uv: THREE.Vector2;

  constructor(pos: THREE.Vector3, normal: THREE.Vector3, uv: THREE.Vector2) {
    this.pos = pos.clone();
    this.normal = normal.clone();
    this.uv = uv.clone();
  }

  clone(): CSGVertex {
    return new CSGVertex(this.pos, this.normal, this.uv);
  }

  flip(): void {
    this.normal.negate();
  }

  interpolate(other: CSGVertex, t: number): CSGVertex {
    return new CSGVertex(
      this.pos.clone().lerp(other.pos, t),
      this.normal.clone().lerp(other.normal, t).normalize(),
      this.uv.clone().lerp(other.uv, t)
    );
  }
}

class CSGPlane {
  normal: THREE.Vector3;
  w: number;

  constructor(normal: THREE.Vector3, w: number) {
    this.normal = normal.clone();
    this.w = w;
  }

  static fromPoints(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): CSGPlane | null {
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const n = ab.cross(ac);
    const len = n.length();
    if (len < 1e-7) return null;
    n.divideScalar(len);
    return new CSGPlane(n, n.dot(a));
  }

  clone(): CSGPlane {
    return new CSGPlane(this.normal, this.w);
  }

  flip(): void {
    this.normal.negate();
    this.w = -this.w;
  }

  splitPolygon(
    polygon: CSGPolygon,
    coplanarFront: CSGPolygon[],
    coplanarBack: CSGPolygon[],
    front: CSGPolygon[],
    back: CSGPolygon[]
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const t = this.normal.dot(polygon.vertices[i].pos) - this.w;
      const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case COPLANAR:
        (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
        break;
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      case SPANNING: {
        const f: CSGVertex[] = [];
        const b: CSGVertex[] = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = polygon.vertices[i];
          const vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const denom = this.normal.dot(vj.pos.clone().sub(vi.pos));
            const t = Math.abs(denom) > 1e-8 ? (this.w - this.normal.dot(vi.pos)) / denom : 0.5;
            const v = vi.interpolate(vj, Math.max(0, Math.min(1, t)));
            f.push(v);
            b.push(v.clone());
          }
        }
        if (f.length >= 3) front.push(new CSGPolygon(f, polygon.plane));
        if (b.length >= 3) back.push(new CSGPolygon(b, polygon.plane));
        break;
      }
    }
  }
}

class CSGPolygon {
  vertices: CSGVertex[];
  plane: CSGPlane;

  constructor(vertices: CSGVertex[], plane?: CSGPlane) {
    this.vertices = vertices;
    this.plane =
      plane?.clone() ||
      CSGPlane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos) ||
      new CSGPlane(new THREE.Vector3(0, 1, 0), 0);
  }

  clone(): CSGPolygon {
    return new CSGPolygon(
      this.vertices.map((v) => v.clone()),
      this.plane
    );
  }

  flip(): void {
    this.vertices.reverse().forEach((v) => v.flip());
    this.plane.flip();
  }
}

class BSPNode {
  plane: CSGPlane | null = null;
  front: BSPNode | null = null;
  back: BSPNode | null = null;
  polygons: CSGPolygon[] = [];

  constructor(polygons?: CSGPolygon[], depth = 0) {
    if (polygons && polygons.length > 0) this.build(polygons, depth);
  }

  invert(): void {
    for (const p of this.polygons) p.flip();
    if (this.plane) this.plane.flip();
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons: CSGPolygon[], depth = 0): CSGPolygon[] {
    if (!this.plane || depth > 48) return polygons.slice();
    let front: CSGPolygon[] = [];
    let back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front, depth + 1);
    back = this.back ? this.back.clipPolygons(back, depth + 1) : [];
    return front.concat(back);
  }

  clipTo(bsp: BSPNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(bsp);
    if (this.back) this.back.clipTo(bsp);
  }

  allPolygons(): CSGPolygon[] {
    let list = this.polygons.slice();
    if (this.front) list = list.concat(this.front.allPolygons());
    if (this.back) list = list.concat(this.back.allPolygons());
    return list;
  }

  build(polygons: CSGPolygon[], depth = 0): void {
    if (polygons.length === 0 || depth > 48) {
      this.polygons.push(...polygons);
      return;
    }
    if (!this.plane) {
      // Pick middle polygon to keep tree balanced
      const pick = polygons[Math.floor(polygons.length / 2)];
      this.plane = pick.plane.clone();
    }
    const front: CSGPolygon[] = [];
    const back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    }
    if (front.length > 0) {
      if (!this.front) this.front = new BSPNode();
      this.front.build(front, depth + 1);
    }
    if (back.length > 0) {
      if (!this.back) this.back = new BSPNode();
      this.back.build(back, depth + 1);
    }
  }
}

function objectToPolygons(obj: SceneObject): CSGPolygon[] {
  const mat4 = new THREE.Matrix4().compose(
    new THREE.Vector3(...obj.position),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(obj.rotation[0]),
        THREE.MathUtils.degToRad(obj.rotation[1]),
        THREE.MathUtils.degToRad(obj.rotation[2])
      )
    ),
    new THREE.Vector3(...obj.scale)
  );
  const normalMat = new THREE.Matrix3().getNormalMatrix(mat4);
  const pos = obj.geometry.positions;
  const nrm = obj.geometry.normals;
  const uvs = obj.geometry.uvs;
  const idx = obj.geometry.indices;

  const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
  const step = triCount > MAX_CSG_TRIS ? Math.ceil(triCount / MAX_CSG_TRIS) : 1;
  const polygons: CSGPolygon[] = [];

  for (let t = 0; t < triCount; t += step) {
    const verts: CSGVertex[] = [];
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t * 3 + k] : t * 3 + k;
      const p = new THREE.Vector3(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]).applyMatrix4(mat4);
      const n =
        nrm && nrm.length > vi * 3 + 2
          ? new THREE.Vector3(nrm[vi * 3], nrm[vi * 3 + 1], nrm[vi * 3 + 2])
              .applyMatrix3(normalMat)
              .normalize()
          : new THREE.Vector3(0, 1, 0);
      const uv =
        uvs && uvs.length > vi * 2 + 1
          ? new THREE.Vector2(uvs[vi * 2], uvs[vi * 2 + 1])
          : new THREE.Vector2(0, 0);
      verts.push(new CSGVertex(p, n, uv));
    }
    const plane = CSGPlane.fromPoints(verts[0].pos, verts[1].pos, verts[2].pos);
    if (plane) {
      polygons.push(new CSGPolygon(verts, plane));
    }
  }
  return polygons;
}

function polygonsToSerialized(polygons: CSGPolygon[], targetObj: SceneObject): SerializedGeometry {
  const invMat = new THREE.Matrix4()
    .compose(
      new THREE.Vector3(...targetObj.position),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          THREE.MathUtils.degToRad(targetObj.rotation[0]),
          THREE.MathUtils.degToRad(targetObj.rotation[1]),
          THREE.MathUtils.degToRad(targetObj.rotation[2])
        )
      ),
      new THREE.Vector3(...targetObj.scale)
    )
    .invert();

  const positions: number[] = [];
  const uvs: number[] = [];

  for (const p of polygons) {
    if (p.vertices.length < 3) continue;
    for (let i = 2; i < p.vertices.length; i++) {
      const tri = [p.vertices[0], p.vertices[i - 1], p.vertices[i]];
      for (const v of tri) {
        const local = v.pos.clone().applyMatrix4(invMat);
        positions.push(local.x, local.y, local.z);
        uvs.push(v.uv.x, v.uv.y);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const out = serializeGeometry(geo, targetObj.geometry.revision + 1);
  geo.dispose();
  return out;
}

export function performBooleanOp(
  target: SceneObject,
  cutter: SceneObject,
  op: BooleanOp
): SerializedGeometry | null {
  const polyA = objectToPolygons(target);
  const polyB = objectToPolygons(cutter);
  if (polyA.length === 0 || polyB.length === 0) return null;

  const a = new BSPNode(polyA);
  const b = new BSPNode(polyB);

  if (op === 'union') {
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    const result = a.allPolygons();
    return result.length > 0 ? polygonsToSerialized(result, target) : null;
  }

  if (op === 'subtract') {
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
    const result = a.allPolygons();
    return result.length > 0 ? polygonsToSerialized(result, target) : null;
  }

  // intersect
  a.invert();
  b.clipTo(a);
  b.invert();
  a.clipTo(b);
  b.clipTo(a);
  a.build(b.allPolygons());
  a.invert();
  const result = a.allPolygons();
  return result.length > 0 ? polygonsToSerialized(result, target) : null;
}
