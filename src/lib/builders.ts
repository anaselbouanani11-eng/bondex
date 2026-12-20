import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ensureBoxUVs, makeObjectId, serializeGeometry } from './geometryOps';
import type { EmblemId, ObjectMaterial, SceneObject } from '../types';

function normPart(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.computeVertexNormals();
  if (!g.attributes.uv) ensureBoxUVs(g);
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  }
  return g;
}

export function mergeBuilderParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normed = parts.map(normPart);
  parts.forEach((p) => p.dispose());
  const merged = mergeGeometries(normed, false);
  normed.forEach((n) => n.dispose());
  if (!merged) {
    const fb = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    ensureBoxUVs(fb);
    return fb;
  }
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function makeMat(over: Partial<ObjectMaterial>): ObjectMaterial {
  return {
    color: '#9aa3b2',
    roughness: 0.62,
    metalness: 0.1,
    flatShading: false,
    normalMode: 'auto',
    autoSmoothAngle: 42,
    preset: 'none',
    rust: 0,
    patina: 0,
    edgeWear: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    transmission: 0,
    clearcoat: 0,
    envIntensity: 0.65,
    matcap: 'none',
    ...over,
  };
}

function wrapMesh(name: string, geo: THREE.BufferGeometry, mat: Partial<ObjectMaterial>, pos: [number, number, number] = [0, 0, 0]): SceneObject {
  const obj: SceneObject = {
    id: makeObjectId('bld'),
    name,
    kind: 'mesh',
    sourceType: 'procedural',
    position: pos,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    material: makeMat(mat),
    geometry: serializeGeometry(geo, 1),
  };
  geo.dispose();
  return obj;
}

/**
 * 1. Smooth curved barrel-vault Arch Strip / Lid builder (XY arc rotated to YZ plane correctly).
 */
export function buildCurvedArchGeo(
  width: number,
  innerR: number,
  thickness: number,
  segments = 28,
  angleStart = 0,
  angleEnd = Math.PI
): THREE.BufferGeometry {
  const outerR = innerR + thickness;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = angleStart + (i / segments) * (angleEnd - angleStart);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = angleStart + (i / segments) * (angleEnd - angleStart);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: Math.min(0.014, thickness * 0.2),
    bevelSize: Math.min(0.012, thickness * 0.16),
    bevelSegments: 2,
    curveSegments: segments,
  });
  // Center extrusion width, rotate so width runs along X and arch curves UP in YZ plane
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  ensureBoxUVs(geo);
  return geo;
}

export function generateArchLidObject(
  width = 2.0,
  depth = 1.4,
  thickness = 0.09
): SceneObject {
  const R = depth * 0.5;
  const geo = buildCurvedArchGeo(width, R - thickness, thickness, 28);
  geo.translate(0, 0, R);
  return wrapMesh('Curved Arch Lid', geo, { color: '#6b3e24', roughness: 0.72, preset: 'wood', edgeWear: 0.22 }, [0, 0.2, -R]);
}

/**
 * 2. Beveled Plank Wall / Panel builder.
 */
export function generatePlankWallObject(
  width = 2.1,
  height = 1.0,
  rows = 4,
  depth = 0.12
): SceneObject {
  const parts: THREE.BufferGeometry[] = [];
  const rh = height / Math.max(1, rows);
  for (let r = 0; r < rows; r++) {
    const p = new THREE.BoxGeometry(width, rh * 0.92, depth);
    p.translate(0, rh * (r + 0.5), 0);
    parts.push(p);
  }
  return wrapMesh('Beveled Plank Wall', mergeBuilderParts(parts), { color: '#6b3e24', roughness: 0.74, preset: 'wood', edgeWear: 0.25 }, [0, 0, 0]);
}

/**
 * 3. Lathe Goblet / Vase / Bottle generator.
 */
export function generateLatheObject(style: 'goblet' | 'vase' | 'bottle' = 'goblet'): SceneObject {
  let pts: THREE.Vector2[];
  let color = '#d9ac41';
  let metalness = 0.86;
  let roughness = 0.34;
  let preset: ObjectMaterial['preset'] = 'gold';
  let label = 'Gold Goblet';

  if (style === 'vase') {
    label = 'Clay Vase';
    color = '#a66242';
    metalness = 0.05;
    roughness = 0.74;
    preset = 'stone';
    pts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.26, 0.16),
      new THREE.Vector2(0.28, 0.36), new THREE.Vector2(0.14, 0.58), new THREE.Vector2(0.18, 0.72),
      new THREE.Vector2(0.15, 0.72), new THREE.Vector2(0.11, 0.56), new THREE.Vector2(0.22, 0.34),
      new THREE.Vector2(0, 0.08),
    ];
  } else if (style === 'bottle') {
    label = 'Glass Bottle';
    color = '#58a88b';
    metalness = 0.05;
    roughness = 0.14;
    preset = 'none';
    pts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(0.17, 0), new THREE.Vector2(0.18, 0.34),
      new THREE.Vector2(0.12, 0.48), new THREE.Vector2(0.06, 0.58), new THREE.Vector2(0.06, 0.78),
      new THREE.Vector2(0.075, 0.82), new THREE.Vector2(0.045, 0.82), new THREE.Vector2(0, 0.1),
    ];
  } else {
    pts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0), new THREE.Vector2(0.11, 0.024),
      new THREE.Vector2(0.042, 0.045), new THREE.Vector2(0.032, 0.11), new THREE.Vector2(0.058, 0.145),
      new THREE.Vector2(0.032, 0.18), new THREE.Vector2(0.045, 0.22), new THREE.Vector2(0.128, 0.29),
      new THREE.Vector2(0.138, 0.39), new THREE.Vector2(0.148, 0.415), new THREE.Vector2(0.125, 0.415),
      new THREE.Vector2(0.11, 0.3), new THREE.Vector2(0.03, 0.22), new THREE.Vector2(0, 0.22),
    ];
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return wrapMesh(
    label,
    geo,
    { color, roughness, metalness, preset, transmission: style === 'bottle' ? 0.55 : 0 },
    [0, 0, 0]
  );
}

/**
 * 4. Curved Strap / Iron Band with flush normal-aligned rivets along arc.
 */
export function generateRivetedBandObject(
  style: 'iron' | 'leather' | 'brass' = 'iron',
  radius = 0.72,
  width = 0.16,
  rivetCount = 9
): SceneObject {
  const parts: THREE.BufferGeometry[] = [];
  const thick = style === 'leather' ? 0.032 : 0.048;
  const band = buildCurvedArchGeo(width, radius, thick, 24);
  parts.push(band);

  for (let i = 0; i < rivetCount; i++) {
    const a = (i / Math.max(1, rivetCount - 1)) * Math.PI * 0.92 + Math.PI * 0.04;
    const stud = new THREE.SphereGeometry(style === 'leather' ? 0.022 : 0.027, 8, 6);
    const rr = radius + thick + 0.004;
    stud.translate(0, Math.sin(a) * rr, -Math.cos(a) * rr);
    parts.push(stud);
  }

  const mat: Partial<ObjectMaterial> =
    style === 'leather'
      ? { color: '#9c4e36', roughness: 0.74, metalness: 0.05, preset: 'leather' }
      : style === 'brass'
        ? { color: '#c99b44', roughness: 0.36, metalness: 0.85, preset: 'brass' }
        : { color: '#454a54', roughness: 0.48, metalness: 0.82, preset: 'iron', edgeWear: 0.38 };

  return wrapMesh(`${style[0].toUpperCase()}${style.slice(1)} Curved Band`, mergeBuilderParts(parts), mat, [0, 0.2, 0]);
}

/**
 * 5. Sculpted Emblem Generator (Octopus, Skull, Anchor, Crown) oriented to face forward (+Z).
 */
export function buildEmblemGeometry(emblem: EmblemId, R = 0.74, D = 1.4): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const zCenter = D * 0.5;
  // Mount point on the FRONT-facing curve of the lid (angle ~62° from horizontal front lip!)
  const mountAngle = THREE.MathUtils.degToRad(58);
  const my = Math.sin(mountAngle) * (R + 0.052);
  const mz = zCenter + Math.cos(mountAngle) * (R + 0.052);

  if (emblem === 'octopus') {
    // Mantle dome facing forward-up proudly toward the camera
    const head = new THREE.SphereGeometry(0.21, 18, 14);
    head.scale(0.95, 1.18, 0.92);
    head.rotateX(THREE.MathUtils.degToRad(32));
    head.translate(0, my + 0.14, mz + 0.01);
    parts.push(head);

    [-0.088, 0.088].forEach((ex) => {
      const eye = new THREE.SphereGeometry(0.036, 10, 8);
      eye.translate(ex, my + 0.08, mz + 0.17);
      parts.push(eye);
    });

    // 8 graceful tentacles curling forward down the chest lid curve & out to the sides!
    const spreadAngles = [-1.32, -0.94, -0.56, -0.22, 0.22, 0.56, 0.94, 1.32];
    spreadAngles.forEach((sa, idx) => {
      const pts: THREE.Vector3[] = [];
      const steps = 11;
      const sideSign = idx < 4 ? -1 : 1;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        // Sweep downward toward front lip (angle decreasing from mountAngle -> 8°)
        const ang = THREE.MathUtils.degToRad(52 - t * 44);
        const swirl = Math.sin(t * Math.PI * 1.65) * 0.075 * sideSign;
        const lx = Math.sin(sa) * (0.09 + t * 0.52) + swirl;
        const rr = R + 0.066;
        const ly = Math.sin(ang) * rr;
        const lz = zCenter + Math.cos(ang) * rr;
        pts.push(new THREE.Vector3(lx, ly, lz));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.TubeGeometry(curve, 14, idx === 3 || idx === 4 ? 0.046 : 0.038, 7, false);
      const tp = tube.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) {
        const ring = Math.floor(i / 8);
        const u = Math.min(1, ring / 14);
        const c = curve.getPoint(u);
        const sc = 1 - u * 0.7;
        tp.setXYZ(i, c.x + (tp.getX(i) - c.x) * sc, c.y + (tp.getY(i) - c.y) * sc, c.z + (tp.getZ(i) - c.z) * sc);
      }
      tp.needsUpdate = true;
      parts.push(tube);
    });
  } else if (emblem === 'skull') {
    const cranium = new THREE.SphereGeometry(0.21, 18, 14);
    cranium.scale(0.95, 1.05, 0.92);
    cranium.translate(0, my + 0.06, mz + 0.06);
    parts.push(cranium);
    [-0.11, 0.11].forEach((sx) => {
      const cheek = new THREE.BoxGeometry(0.11, 0.1, 0.1);
      cheek.translate(sx, my - 0.05, mz + 0.14);
      parts.push(cheek);
    });
    const jaw = new THREE.BoxGeometry(0.22, 0.12, 0.14);
    jaw.translate(0, my - 0.14, mz + 0.14);
    parts.push(jaw);
    [-0.65, 0.65].forEach((rot) => {
      const bone = new THREE.CylinderGeometry(0.03, 0.03, 0.82, 8);
      bone.rotateZ(Math.PI * 0.5);
      bone.rotateY(rot);
      bone.translate(0, my - 0.02, mz - 0.02);
      parts.push(bone);
    });
  } else if (emblem === 'anchor') {
    const shaft = new THREE.CylinderGeometry(0.04, 0.04, 0.58, 10);
    shaft.rotateX(THREE.MathUtils.degToRad(32));
    shaft.translate(0, my - 0.02, mz + 0.05);
    parts.push(shaft);
    const bar = new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10);
    bar.rotateZ(Math.PI * 0.5);
    bar.translate(0, my + 0.14, mz - 0.04);
    parts.push(bar);
    const fluke = new THREE.TorusGeometry(0.22, 0.038, 8, 18, Math.PI);
    fluke.rotateX(Math.PI + THREE.MathUtils.degToRad(32));
    fluke.translate(0, my - 0.18, mz + 0.16);
    parts.push(fluke);
    const ring = new THREE.TorusGeometry(0.08, 0.022, 8, 16);
    ring.translate(0, my + 0.25, mz - 0.1);
    parts.push(ring);
  } else {
    // Crown
    const band = new THREE.CylinderGeometry(0.22, 0.19, 0.14, 18);
    band.rotateX(THREE.MathUtils.degToRad(32));
    band.translate(0, my + 0.02, mz + 0.06);
    parts.push(band);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const tip = new THREE.ConeGeometry(0.055, 0.18, 6);
      tip.translate(Math.sin(ang) * 0.18, my + 0.16, mz + Math.cos(ang) * 0.14 + 0.02);
      parts.push(tip);
    }
  }

  return mergeBuilderParts(parts);
}

export function generateEmblemObject(emblem: EmblemId): SceneObject {
  const geo = buildEmblemGeometry(emblem, 0.72, 1.4);
  geo.translate(0, -0.45, -0.75);
  return wrapMesh(
    `${emblem[0].toUpperCase()}${emblem.slice(1)} Emblem`,
    geo,
    { color: '#c99b44', roughness: 0.34, metalness: 0.88, preset: 'brass', patina: 0.18 },
    [0, 0.4, 0]
  );
}

/**
 * 6. Live Curve / Path Tube Builder (curved handles, ropes, tentacles).
 */
export function generateCurveTubeObject(
  style: 'handle' | 'rope' | 'tentacle' = 'rope',
  radius = 0.045,
  curl = 1.0
): SceneObject {
  let pts: THREE.Vector3[];
  if (style === 'handle') {
    pts = [
      new THREE.Vector3(-0.35, 0.35, 0),
      new THREE.Vector3(-0.28, 0.06, 0.12 * curl),
      new THREE.Vector3(0, -0.02, 0.18 * curl),
      new THREE.Vector3(0.28, 0.06, 0.12 * curl),
      new THREE.Vector3(0.35, 0.35, 0),
    ];
  } else if (style === 'tentacle') {
    pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.18 * curl, 0.25, 0.15),
      new THREE.Vector3(-0.15 * curl, 0.55, 0.25),
      new THREE.Vector3(0.22 * curl, 0.82, 0.05),
      new THREE.Vector3(0.08 * curl, 1.05, -0.15),
    ];
  } else {
    pts = [
      new THREE.Vector3(-0.6, 0.15, 0),
      new THREE.Vector3(-0.2, 0.45 * curl, 0.28),
      new THREE.Vector3(0.25, 0.18, -0.22 * curl),
      new THREE.Vector3(0.6, 0.42 * curl, 0.15),
    ];
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
  geo.computeVertexNormals();
  return wrapMesh(
    `Curve ${style[0].toUpperCase()}${style.slice(1)}`,
    geo,
    style === 'handle'
      ? { color: '#474d57', roughness: 0.44, metalness: 0.84, preset: 'iron' }
      : { color: '#9c6e46', roughness: 0.78, metalness: 0.04, preset: 'leather' },
    [0, 0.35, 0]
  );
}
