import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  buildCurvedArchGeo,
  buildEmblemGeometry,
  generateLatheObject,
  mergeBuilderParts,
} from './builders';
import {
  createPrimitiveBufferGeometry,
  makeObjectId,
  serializeGeometry,
} from './geometryOps';
import type {
  EmblemId,
  LightType,
  ObjectMaterial,
  PresetId,
  PrimitiveType,
  SceneObject,
} from '../types';

export interface PresetMeta {
  id: PresetId;
  label: string;
  subtitle: string;
}

export const PRESET_LIST: PresetMeta[] = [
  { id: 'cube', label: 'Default Cube', subtitle: 'Beveled studio cube' },
  { id: 'bust', label: 'Sculpt Bust', subtitle: 'High-detail clay bust' },
  { id: 'crate', label: 'Iron Crate', subtitle: 'Beveled planks & straps' },
  { id: 'sword', label: 'Hero Sword', subtitle: 'Steel blade & gold guard' },
  { id: 'pillar', label: 'Ruined Pillar', subtitle: 'Fluted carved stone' },
  { id: 'tree', label: 'Stylized Tree', subtitle: 'Bark trunk & layered crown' },
];

const DEFAULT_MAT = (override: Partial<ObjectMaterial>): ObjectMaterial => ({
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
  envIntensity: 0.62,
  matcap: 'none',
  ...override,
});

function makeMesh(
  name: string,
  geo: THREE.BufferGeometry,
  material: Partial<ObjectMaterial>,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  parentId: string | null = null,
  meta?: SceneObject['meta']
): SceneObject {
  const obj: SceneObject = {
    id: makeObjectId('obj'),
    name,
    kind: 'mesh',
    parentId,
    sourceType: 'procedural',
    position,
    rotation,
    scale,
    visible: true,
    locked: false,
    material: DEFAULT_MAT(material),
    geometry: serializeGeometry(geo, 1),
    meta,
  };
  geo.dispose();
  return obj;
}

export function createGroupObject(name = 'Collection Group', parentId: string | null = null): SceneObject {
  const dummy = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const obj: SceneObject = {
    id: makeObjectId('grp'),
    name,
    kind: 'group',
    parentId,
    sourceType: 'group',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    material: DEFAULT_MAT({}),
    geometry: serializeGeometry(dummy, 1),
  };
  dummy.dispose();
  return obj;
}

export function createLightObject(type: LightType, count: number): SceneObject {
  const colors: Record<LightType, string> = {
    point: '#ffdfa0',
    spot: '#ffffff',
    sun: '#fff4d6',
    area: '#bfe0ff',
  };
  const intensities: Record<LightType, number> = {
    point: 1.5,
    spot: 2.2,
    sun: 1.4,
    area: 1.8,
  };
  const dummy = new THREE.SphereGeometry(0.08, 8, 6);
  const obj: SceneObject = {
    id: makeObjectId('lgt'),
    name: `${type[0].toUpperCase()}${type.slice(1)} Light ${count + 1}`,
    kind: 'light',
    parentId: null,
    sourceType: 'light',
    position: [type === 'sun' ? 3 : 1.8, 3.2, 1.8],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    material: DEFAULT_MAT({ color: colors[type], emissive: colors[type], emissiveIntensity: 0.9 }),
    geometry: serializeGeometry(dummy, 1),
    light: { type, color: colors[type], intensity: intensities[type], distance: 14, angle: 38 },
  };
  dummy.dispose();
  return obj;
}

export function createPrimitiveObject(
  type: PrimitiveType,
  existingCount: number,
  sculptReady = false
): SceneObject {
  const geo = createPrimitiveBufferGeometry(type, sculptReady);
  geo.computeBoundingBox();
  const minY = geo.boundingBox ? geo.boundingBox.min.y : -0.5;
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const spread = ((existingCount % 5) - 2) * 0.35;
  const palette = sculptReady
    ? { color: '#c4835f', roughness: 0.74, metalness: 0.04, normalMode: 'smooth' as const }
    : { color: '#7b8798', roughness: 0.58, metalness: 0.1, preset: 'stone' as const };
  return makeMesh(
    sculptReady ? `${label} Clay` : `${label} ${existingCount + 1}`,
    geo,
    palette,
    [existingCount === 0 ? 0 : spread, Number((-minY).toFixed(3)), 0]
  );
}

/* ---------- Smooth Pirate Treasure Chest v3 (fixed arch orientation & zero glare gold) ---------- */

function buildSmoothArchedLidWood(W: number, D: number, R: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const innerR = R - 0.1;
  const outerR = R;

  // 1. Continuous smooth barrel vault arch curving UP from rear hinge (z=0) to front lip (z=+D)
  const mainVault = buildCurvedArchGeo(W - 0.04, innerR, outerR - innerR, 30, 0, Math.PI);
  mainVault.translate(0, 0, D * 0.5);
  parts.push(mainVault);

  // 2. Smooth dark recessed oak semicircular end-caps flush inside the arch edges
  const capShape = new THREE.Shape();
  capShape.absarc(0, 0, R - 0.015, 0, Math.PI, false);
  capShape.closePath();

  const leftCap = new THREE.ExtrudeGeometry(capShape, { depth: 0.09, bevelEnabled: false, curveSegments: 26 });
  leftCap.rotateY(Math.PI * 0.5);
  leftCap.translate(-W / 2 + 0.015, 0, D * 0.5);
  parts.push(leftCap);

  const rightCap = new THREE.ExtrudeGeometry(capShape, { depth: 0.09, bevelEnabled: false, curveSegments: 26 });
  rightCap.rotateY(Math.PI * 0.5);
  rightCap.translate(W / 2 - 0.105, 0, D * 0.5);
  parts.push(rightCap);

  return mergeBuilderParts(parts);
}

function buildSmoothLidIronAndRivets(W: number, D: number, R: number): {
  iron: THREE.BufferGeometry;
  rivets: THREE.BufferGeometry;
} {
  const ironParts: THREE.BufferGeometry[] = [];
  const rivetParts: THREE.BufferGeometry[] = [];
  const zMid = D * 0.5;
  const bandXs = [-W / 2 + 0.065, 0, W / 2 - 0.065];
  const bandWs = [0.15, 0.13, 0.15];

  bandXs.forEach((bx, bi) => {
    const band = buildCurvedArchGeo(bandWs[bi], R + 0.008, 0.046, 26, 0, Math.PI);
    band.translate(bx, 0, zMid);
    ironParts.push(band);

    // Flush rivets seated cleanly along outer arch normal!
    const rivetCount = bi === 1 ? 7 : 9;
    for (let i = 0; i < rivetCount; i++) {
      const a = THREE.MathUtils.degToRad(12 + (i / (rivetCount - 1)) * 156);
      const stud = new THREE.SphereGeometry(0.025, 8, 6);
      const rr = R + 0.058;
      stud.translate(bx, Math.sin(a) * rr, zMid + Math.cos(a) * rr);
      rivetParts.push(stud);
    }
  });

  // Lower lid perimeter collar (front + rear)
  const frontLip = new THREE.BoxGeometry(W + 0.05, 0.085, 0.09);
  frontLip.translate(0, 0.025, D + 0.015);
  ironParts.push(frontLip);
  const backLip = new THREE.BoxGeometry(W + 0.05, 0.085, 0.09);
  backLip.translate(0, 0.025, -0.015);
  ironParts.push(backLip);

  // Rear brass/iron hinge barrels sitting right at z = 0
  [-0.58, 0.58].forEach((hx) => {
    const barrel = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12);
    barrel.rotateZ(Math.PI * 0.5);
    barrel.translate(hx, 0, 0);
    ironParts.push(barrel);
  });

  // Front hasp plate extending down over front lip
  const hasp = new THREE.BoxGeometry(0.16, 0.24, 0.042);
  hasp.translate(0, -0.08, D + 0.058);
  ironParts.push(hasp);

  return { iron: mergeBuilderParts(ironParts), rivets: mergeBuilderParts(rivetParts) };
}

function buildSmoothLeatherStraps(W: number, D: number, R: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const zMid = D * 0.5;
  [-W * 0.27, W * 0.27].forEach((sx) => {
    const strap = buildCurvedArchGeo(0.138, R + 0.012, 0.032, 26, 0, Math.PI);
    strap.translate(sx, 0, zMid);
    parts.push(strap);

    // Draped front tongue hanging slightly down below front lip
    const tongue = new THREE.BoxGeometry(0.138, 0.24, 0.032);
    tongue.rotateX(0.08);
    tongue.translate(sx, -0.1, D + 0.068);
    parts.push(tongue);
  });
  return mergeBuilderParts(parts);
}

function buildCoinMoundGeometry(W: number, D: number, hullTopY: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mound = new THREE.SphereGeometry(0.84, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  mound.scale((W - 0.24) / 1.68, 0.32, (D - 0.24) / 1.68);
  mound.translate(0, hullTopY - 0.16, 0);
  parts.push(mound);

  const seedRand = (i: number, k: number) => {
    const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < 145; i++) {
    const u = (seedRand(i, 1) * 2 - 1) * (W * 0.38);
    const v = (seedRand(i, 2) * 2 - 1) * (D * 0.36);
    const normDist = Math.hypot(u / (W * 0.42), v / (D * 0.4));
    const h = Math.max(0, 1 - normDist * normDist) * 0.26 + seedRand(i, 3) * 0.04;
    const coin = new THREE.CylinderGeometry(0.068, 0.068, 0.022, 10);
    coin.rotateX((seedRand(i, 4) - 0.5) * 1.05);
    coin.rotateZ((seedRand(i, 5) - 0.5) * 1.05);
    coin.rotateY(seedRand(i, 6) * Math.PI);
    coin.translate(u, hullTopY - 0.04 + h, v);
    parts.push(coin);
  }
  return mergeBuilderParts(parts);
}

export function buildCoinScatterObject(count = 24, radius = 1.9, parentId: string | null = null): SceneObject {
  const parts: THREE.BufferGeometry[] = [];
  const rand = (i: number, k: number) => {
    const s = Math.sin((i + 17) * 45.123 + k * 91.77) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < count; i++) {
    const ang = rand(i, 1) * Math.PI * 2;
    const dist = radius * (0.64 + rand(i, 2) * 0.5);
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const coin = new THREE.CylinderGeometry(0.068, 0.068, 0.02, 12);
    if (i % 6 === 0) {
      coin.rotateX(0.2);
      coin.translate(x + 0.04, 0.022, z + 0.03);
    } else {
      coin.translate(x, 0.011, z);
    }
    parts.push(coin);
  }
  return makeMesh(
    'Spilled Gold Coins',
    mergeBuilderParts(parts),
    { color: '#d9ac41', roughness: 0.34, metalness: 0.86, preset: 'gold', envIntensity: 0.65 },
    [0, 0, 0],
    [0, 0, 0],
    [1, 1, 1],
    parentId,
    { role: 'coinScatter' }
  );
}

function buildSmoothChestPreset(emblem: EmblemId = 'octopus', lidAngleDeg = -58): SceneObject[] {
  const W = 2.15;
  const H = 1.02;
  const D = 1.4;
  const R = D / 2;
  const wallT = 0.11;

  const root = createGroupObject('Pirate Chest', null);
  root.meta = { role: 'chestRoot', emblem, chestVersion: 3 };

  // 1. Beveled Oak Plank Hull (hollow interior for gold pile)
  const hullParts: THREE.BufferGeometry[] = [];
  const floor = new THREE.BoxGeometry(W - 0.04, 0.14, D - 0.04);
  floor.translate(0, 0.16, 0);
  hullParts.push(floor);

  const plankRows = 4;
  const rowH = (H - 0.16) / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const py = 0.16 + rowH * (r + 0.5);
    const bulge = r === plankRows - 1 ? 0.03 : 0;
    const fWall = new THREE.BoxGeometry(W + bulge, rowH * 0.93, wallT);
    fWall.translate(0, py, D / 2 - wallT / 2 + bulge * 0.2);
    hullParts.push(fWall);
    const bWall = new THREE.BoxGeometry(W + bulge, rowH * 0.93, wallT);
    bWall.translate(0, py, -D / 2 + wallT / 2 - bulge * 0.2);
    hullParts.push(bWall);
    const lWall = new THREE.BoxGeometry(wallT, rowH * 0.93, D - wallT * 1.4);
    lWall.translate(-W / 2 + wallT / 2 - bulge * 0.2, py, 0);
    hullParts.push(lWall);
    const rWall = new THREE.BoxGeometry(wallT, rowH * 0.93, D - wallT * 1.4);
    rWall.translate(W / 2 - wallT / 2 + bulge * 0.2, py, 0);
    hullParts.push(rWall);
  }
  const hullWood = makeMesh(
    'Chest Wood Hull',
    mergeBuilderParts(hullParts),
    { color: '#6b3e24', roughness: 0.74, metalness: 0.04, preset: 'wood', edgeWear: 0.22, envIntensity: 0.5 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], root.id
  );

  // 2. Hammered Iron Frame, Handles, Feet & Padlock (balanced roughness = zero white blowout!)
  const ironParts: THREE.BufferGeometry[] = [];
  const rivetParts: THREE.BufferGeometry[] = [];

  const bFront = new THREE.BoxGeometry(W + 0.12, 0.12, 0.11);
  bFront.translate(0, 0.14, D / 2 + 0.01);
  ironParts.push(bFront);
  const bBack = bFront.clone(); bBack.translate(0, 0, -D - 0.02); ironParts.push(bBack);
  const bLeft = new THREE.BoxGeometry(0.11, 0.12, D + 0.13); bLeft.translate(-W / 2 - 0.01, 0.14, 0); ironParts.push(bLeft);
  const bRight = bLeft.clone(); bRight.translate(W + 0.02, 0, 0); ironParts.push(bRight);

  const tFront = new THREE.BoxGeometry(W + 0.14, 0.09, 0.12);
  tFront.translate(0, H - 0.02, D / 2 + 0.012);
  ironParts.push(tFront);
  const tBack = tFront.clone(); tBack.translate(0, 0, -D - 0.024); ironParts.push(tBack);
  const tLeft = new THREE.BoxGeometry(0.12, 0.09, D + 0.15); tLeft.translate(-W / 2 - 0.012, H - 0.02, 0); ironParts.push(tLeft);
  const tRight = tLeft.clone(); tRight.translate(W + 0.024, 0, 0); ironParts.push(tRight);

  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const cx = sx * (W / 2 + 0.015);
      const cz = sz * (D / 2 + 0.015);
      const post = new THREE.BoxGeometry(0.135, H - 0.02, 0.135);
      post.translate(cx, H / 2 + 0.02, cz);
      ironParts.push(post);
      const foot = new THREE.CylinderGeometry(0.115, 0.15, 0.11, 6);
      foot.translate(cx + sx * 0.01, 0.055, cz + sz * 0.01);
      ironParts.push(foot);
      for (let ry = 0.28; ry <= H - 0.1; ry += 0.22) {
        const s1 = new THREE.SphereGeometry(0.025, 7, 5);
        s1.translate(cx, ry, cz + sz * 0.074);
        rivetParts.push(s1);
        const s2 = new THREE.SphereGeometry(0.025, 7, 5);
        s2.translate(cx + sx * 0.074, ry, cz);
        rivetParts.push(s2);
      }
    });
  });

  [-1, 1].forEach((sz) => {
    const strap = new THREE.BoxGeometry(0.125, H - 0.12, 0.065);
    strap.translate(0, H * 0.52, sz * (D / 2 + 0.022));
    ironParts.push(strap);
    for (let ry = 0.28; ry < H - 0.15; ry += 0.22) {
      const rv = new THREE.SphereGeometry(0.024, 7, 5);
      rv.translate(0, ry, sz * (D / 2 + 0.06));
      rivetParts.push(rv);
    }
  });

  [-1, 1].forEach((sx) => {
    const hx = sx * (W / 2 + 0.05);
    const rosette = new THREE.CylinderGeometry(0.145, 0.165, 0.055, 14);
    rosette.rotateZ(Math.PI * 0.5);
    rosette.translate(hx, H * 0.58, 0);
    ironParts.push(rosette);
    const ring = new THREE.TorusGeometry(0.185, 0.034, 10, 20);
    ring.rotateY(Math.PI * 0.5);
    ring.translate(hx + sx * 0.06, H * 0.44, 0);
    ironParts.push(ring);
  });

  const lockPlate = new THREE.BoxGeometry(0.25, 0.26, 0.058);
  lockPlate.translate(0, H * 0.72, D / 2 + 0.052);
  ironParts.push(lockPlate);
  const lockBody = new THREE.BoxGeometry(0.23, 0.26, 0.1);
  lockBody.translate(0, H * 0.56, D / 2 + 0.115);
  ironParts.push(lockBody);
  const shackle = new THREE.TorusGeometry(0.082, 0.022, 8, 16, Math.PI);
  shackle.translate(0, H * 0.68, D / 2 + 0.115);
  ironParts.push(shackle);

  const hullIron = makeMesh(
    'Iron Straps & Handles',
    mergeBuilderParts(ironParts),
    { color: '#424750', roughness: 0.52, metalness: 0.78, preset: 'iron', patina: 0.22, rust: 0.16, edgeWear: 0.35, envIntensity: 0.58 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], root.id
  );

  const hullRivets = makeMesh(
    'Hull Rivets',
    mergeBuilderParts(rivetParts),
    { color: '#c49742', roughness: 0.38, metalness: 0.86, preset: 'brass', patina: 0.12, envIntensity: 0.62 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], root.id
  );

  // 3. Lower front leather straps
  const lowerStrapParts: THREE.BufferGeometry[] = [];
  [-W * 0.27, W * 0.27].forEach((sx) => {
    const strap = new THREE.BoxGeometry(0.138, 0.72, 0.04);
    strap.translate(sx, 0.58, D / 2 + 0.052);
    lowerStrapParts.push(strap);
    const buckle = new THREE.TorusGeometry(0.052, 0.014, 6, 4);
    buckle.rotateZ(Math.PI * 0.25);
    buckle.translate(sx, 0.82, D / 2 + 0.082);
    lowerStrapParts.push(buckle);
  });
  const lowerStraps = makeMesh(
    'Front Leather Straps',
    mergeBuilderParts(lowerStrapParts),
    { color: '#9c4e36', roughness: 0.76, metalness: 0.04, preset: 'leather', edgeWear: 0.2, envIntensity: 0.48 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], root.id
  );

  // 4. Calibrated satin gold mound (NO glare blowout!)
  const goldCoins = makeMesh(
    'Gold Coin Mound',
    buildCoinMoundGeometry(W, D, H),
    { color: '#d9ac41', roughness: 0.35, metalness: 0.86, preset: 'gold', edgeWear: 0.14, envIntensity: 0.6 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], root.id
  );

  // 5. Ornate Gold Goblets (using clean lathe builder)
  const gProto = generateLatheObject('goblet').geometry;
  const makeGoblet = (name: string, pos: [number, number, number], rot: [number, number, number], sc: number): SceneObject => ({
    id: makeObjectId('gbl'),
    name,
    kind: 'mesh',
    parentId: root.id,
    sourceType: 'procedural',
    position: pos,
    rotation: rot,
    scale: [sc, sc, sc],
    visible: true,
    material: DEFAULT_MAT({ color: '#d6a63b', roughness: 0.32, metalness: 0.88, preset: 'gold', envIntensity: 0.64 }),
    geometry: {
      positions: new Float32Array(gProto.positions),
      normals: new Float32Array(gProto.normals),
      uvs: gProto.uvs ? new Float32Array(gProto.uvs) : null,
      indices: gProto.indices ? new Uint32Array(gProto.indices) : null,
      revision: 1,
    },
    meta: { role: 'goblet' },
  });
  const gobletIn1 = makeGoblet('Gold Goblet A', [-0.46, H - 0.01, 0.08], [32, 16, -26], 0.94);
  const gobletIn2 = makeGoblet('Gold Goblet B', [0.5, H + 0.04, -0.05], [-42, -22, 34], 0.88);
  const gobletFloor = makeGoblet('Floor Goblet', [0.76, 0.13, 1.05], [82, -32, 10], 0.9);
  const spilledCoins = buildCoinScatterObject(26, 1.62, root.id);

  // 6. FIXED Smooth Articulated Arched Lid Pivot (opens smoothly UP & BACK from rear hinge!)
  const lidGroup = createGroupObject('Chest Lid (Hinge)', root.id);
  lidGroup.position = [0, H, -D / 2];
  lidGroup.rotation = [lidAngleDeg, 0, 0];
  lidGroup.meta = { role: 'chestLid' };

  const lidWood = makeMesh(
    'Lid Wood Arch',
    buildSmoothArchedLidWood(W, D, R),
    { color: '#6b3e24', roughness: 0.72, metalness: 0.04, preset: 'wood', edgeWear: 0.22, normalMode: 'auto', autoSmoothAngle: 48, envIntensity: 0.5 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], lidGroup.id
  );

  const { iron: lidIronGeo, rivets: lidRivetsGeo } = buildSmoothLidIronAndRivets(W, D, R);
  const lidIron = makeMesh(
    'Lid Iron Bands',
    lidIronGeo,
    { color: '#424750', roughness: 0.5, metalness: 0.8, preset: 'iron', patina: 0.22, rust: 0.14, edgeWear: 0.35, envIntensity: 0.58 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], lidGroup.id
  );
  const lidRivets = makeMesh(
    'Lid Rivets',
    lidRivetsGeo,
    { color: '#c49742', roughness: 0.36, metalness: 0.88, preset: 'brass', patina: 0.1, envIntensity: 0.62 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], lidGroup.id
  );
  const lidLeather = makeMesh(
    'Lid Leather Straps',
    buildSmoothLeatherStraps(W, D, R),
    { color: '#9c4e36', roughness: 0.74, metalness: 0.04, preset: 'leather', edgeWear: 0.18, envIntensity: 0.48 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], lidGroup.id
  );

  // Front-facing sculpted emblem proudly centered on the curved dome!
  const emblemLabels: Record<EmblemId, string> = {
    octopus: 'Octopus Lid Emblem',
    skull: 'Skull Lid Emblem',
    anchor: 'Anchor Lid Emblem',
    crown: 'Crown Lid Emblem',
  };
  const lidEmblem = makeMesh(
    emblemLabels[emblem],
    buildEmblemGeometry(emblem, R, D),
    { color: '#c89b42', roughness: 0.34, metalness: 0.86, preset: 'brass', patina: 0.18, edgeWear: 0.28, envIntensity: 0.65 },
    [0, 0, 0], [0, 0, 0], [1, 1, 1], lidGroup.id,
    { role: 'chestEmblem', emblem }
  );

  return [
    root,
    hullWood,
    hullIron,
    hullRivets,
    lowerStraps,
    goldCoins,
    gobletIn1,
    gobletIn2,
    gobletFloor,
    spilledCoins,
    lidGroup,
    lidWood,
    lidIron,
    lidRivets,
    lidLeather,
    lidEmblem,
  ];
}

export function buildPresetObjects(preset: PresetId): SceneObject[] {
  if (preset === 'cube') {
    const geo = new RoundedBoxGeometry(1.6, 1.6, 1.6, 6, 0.055);
    return [
      makeMesh(
        'Cube',
        geo,
        {
          color: '#9aa0a8',
          roughness: 0.48,
          metalness: 0.08,
          clearcoat: 0.14,
          envIntensity: 0.82,
          normalMode: 'smooth',
          flatShading: false,
        },
        [0, 0.8, 0]
      ),
    ];
  }
  if (preset === 'chest') return buildSmoothChestPreset('octopus', -52);

  if (preset === 'bust') {
    const pedestal = new THREE.CylinderGeometry(0.65, 0.78, 0.28, 28);
    const neck = new THREE.CylinderGeometry(0.32, 0.42, 0.65, 24);
    const head = new THREE.SphereGeometry(0.72, 36, 28);
    return [
      makeMesh('Pedestal', pedestal, { color: '#474c56', roughness: 0.68, preset: 'stone' }, [0, 0.14, 0]),
      makeMesh('Shoulders', neck, { color: '#c4835f', roughness: 0.74, normalMode: 'smooth' }, [0, 0.56, 0]),
      makeMesh('Sculpt Head', head, { color: '#c4835f', roughness: 0.74, normalMode: 'smooth' }, [0, 1.4, 0], [0, 0, 0], [0.92, 1.12, 0.98]),
    ];
  }

  if (preset === 'crate') {
    const body = new THREE.BoxGeometry(1.4, 1.4, 1.4, 2, 2, 2);
    const strap1 = new THREE.BoxGeometry(1.48, 0.16, 1.48);
    const strap2 = new THREE.BoxGeometry(1.48, 0.16, 1.48);
    return [
      makeMesh('Wood Crate', body, { color: '#875b36', roughness: 0.78, preset: 'wood', edgeWear: 0.28 }, [0, 0.7, 0]),
      makeMesh('Iron Strap Low', strap1, { color: '#40454e', roughness: 0.5, metalness: 0.8, preset: 'iron', rust: 0.2 }, [0, 0.34, 0]),
      makeMesh('Iron Strap High', strap2, { color: '#40454e', roughness: 0.5, metalness: 0.8, preset: 'iron', rust: 0.2 }, [0, 1.06, 0]),
    ];
  }

  if (preset === 'sword') {
    const blade = new THREE.ConeGeometry(0.18, 2.2, 4);
    const guard = new THREE.BoxGeometry(0.95, 0.14, 0.22);
    const grip = new THREE.CylinderGeometry(0.08, 0.09, 0.58, 14);
    const pommel = new THREE.SphereGeometry(0.14, 16, 12);
    return [
      makeMesh('Steel Blade', blade, { color: '#cfd8e3', roughness: 0.28, metalness: 0.9, preset: 'iron', edgeWear: 0.35 }, [0, 2.02, 0], [0, 45, 0], [1, 1, 0.3]),
      makeMesh('Crossguard', guard, { color: '#c99b44', roughness: 0.34, metalness: 0.86, preset: 'brass' }, [0, 0.88, 0]),
      makeMesh('Leather Grip', grip, { color: '#5c3b28', roughness: 0.82, preset: 'leather' }, [0, 0.54, 0]),
      makeMesh('Pommel', pommel, { color: '#c99b44', roughness: 0.34, metalness: 0.86, preset: 'brass' }, [0, 0.2, 0]),
    ];
  }

  if (preset === 'pillar') {
    const base = new THREE.BoxGeometry(1.1, 0.26, 1.1);
    const shaft = new THREE.CylinderGeometry(0.36, 0.42, 2.1, 18, 6);
    const cap = new THREE.BoxGeometry(1.08, 0.26, 1.08);
    return [
      makeMesh('Pillar Base', base, { color: '#aeb6c2', roughness: 0.84, preset: 'stone' }, [0, 0.13, 0]),
      makeMesh('Fluted Shaft', shaft, { color: '#b7bfca', roughness: 0.82, preset: 'stone', patina: 0.12 }, [0, 1.3, 0]),
      makeMesh('Capital', cap, { color: '#aeb6c2', roughness: 0.84, preset: 'stone' }, [0, 2.48, 0]),
    ];
  }

  const trunk = new THREE.CylinderGeometry(0.18, 0.3, 1.5, 14, 4);
  const c1 = new THREE.IcosahedronGeometry(0.86, 1);
  const c2 = new THREE.IcosahedronGeometry(0.62, 1);
  return [
    makeMesh('Bark Trunk', trunk, { color: '#6b472d', roughness: 0.88, preset: 'wood' }, [0, 0.75, 0]),
    makeMesh('Lower Foliage', c1, { color: '#3b7d54', roughness: 0.78, flatShading: true, normalMode: 'flat' }, [0, 1.9, 0], [0, 18, 0], [1.1, 0.88, 1.05]),
    makeMesh('Upper Foliage', c2, { color: '#4f9c6b', roughness: 0.76, flatShading: true, normalMode: 'flat' }, [0.2, 2.55, -0.1], [12, 40, 0]),
  ];
}
