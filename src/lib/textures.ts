import * as THREE from 'three';
import type { MatcapId, ObjectMaterial, ProceduralMaterialPreset } from '../types';

export interface ProceduralTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const texCache = new Map<string, ProceduralTextureSet>();
const matcapCache = new Map<MatcapId, THREE.CanvasTexture>();
const customTexCache = new Map<string, THREE.Texture>();

function hash2(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, period = 32, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const wrap = (n: number) => ((n % period) + period) % period;
  const a = hash2(wrap(xi), wrap(yi), seed);
  const b = hash2(wrap(xi + 1), wrap(yi), seed);
  const c = hash2(wrap(xi), wrap(yi + 1), seed);
  const d = hash2(wrap(xi + 1), wrap(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, period = 16, seed = 1, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, period * freq, seed + i * 19);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function configureRepeat(tex: THREE.CanvasTexture, isColor: boolean, maxAniso = 4): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildProceduralSet(
  preset: ProceduralMaterialPreset,
  baseHex: string,
  rust: number,
  patina: number,
  edgeWear: number,
  maxAniso = 4
): ProceduralTextureSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  colCanvas.width = bmpCanvas.width = rghCanvas.width = size;
  colCanvas.height = bmpCanvas.height = rghCanvas.height = size;

  const colCtx = colCanvas.getContext('2d')!;
  const bmpCtx = bmpCanvas.getContext('2d')!;
  const rghCtx = rghCanvas.getContext('2d')!;

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  const [br, bg, bb] = hexToRgb(baseHex);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = (y * size + x) * 4;

      let r = br;
      let g = bg;
      let b = bb;
      let bump = 128;
      let rough = 155;

      if (preset === 'wood') {
        // Beveled oak planks with carved wood grain & knot lines
        const planks = 4;
        const plankPos = v * planks;
        const plankIdx = Math.floor(plankPos);
        const plankLocal = plankPos - plankIdx;
        const seamDist = Math.min(plankLocal, 1 - plankLocal);
        const seam = seamDist < 0.045 ? seamDist / 0.045 : 1;
        const bevelDark = seam < 1 ? 0.35 + 0.65 * seam : 1;
        const plankShift = hash2(plankIdx, 3.1, 42);
        const grainWave = Math.sin(
          (v * 32 + fbm(u * 6 + plankShift * 6, v * 12, 12, 11 + plankIdx * 7, 3) * 4.5) * Math.PI
        );
        const microFiber = fbm(u * 48, v * 8, 48, 33, 3);
        const plankTone = 0.86 + plankShift * 0.24;
        const shade = (0.78 + 0.2 * grainWave + 0.14 * (microFiber - 0.5)) * bevelDark * plankTone;
        r = br * shade + 10 * (grainWave > 0.5 ? 0.4 : -0.2);
        g = bg * shade;
        b = bb * shade * 0.9;
        bump = 128 * bevelDark + grainWave * 36 + (microFiber - 0.5) * 32;
        rough = 200 - grainWave * 22 + (1 - bevelDark) * 42;
      } else if (preset === 'iron') {
        // Hammered forged iron with subtle pitting & bright edges
        const hammer = fbm(u * 10, v * 10, 10, 5, 3);
        const pits = fbm(u * 26, v * 26, 26, 21, 4);
        const dimple = Math.abs(Math.sin((u * 12 + hammer) * Math.PI) * Math.sin((v * 12 + hammer) * Math.PI));
        const shade = 0.72 + dimple * 0.35 + (pits - 0.5) * 0.35;
        r = br * shade;
        g = bg * shade;
        b = bb * shade * 1.04;
        bump = 120 + dimple * 65 + (pits - 0.5) * 70;
        rough = 180 + (1 - dimple) * 48 + (pits - 0.5) * 32;
      } else if (preset === 'brass') {
        const brush = fbm(u * 4, v * 36, 36, 77, 3);
        const mottle = fbm(u * 9, v * 9, 9, 88, 3);
        const shade = 0.78 + (brush - 0.5) * 0.18 + (mottle - 0.5) * 0.28;
        r = br * shade * 1.04;
        g = bg * shade;
        b = bb * shade * 0.88;
        bump = 128 + (brush - 0.5) * 38 + (mottle - 0.5) * 28;
        rough = 175 + (1 - mottle) * 52;
      } else if (preset === 'gold') {
        const glint = fbm(u * 14, v * 14, 14, 91, 3);
        const stamp = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16);
        const shade = 0.88 + (glint - 0.5) * 0.24 + stamp * 0.06;
        r = br * shade * 1.05;
        g = bg * shade * 1.02;
        b = bb * shade * 0.85;
        bump = 128 + stamp * 28 + (glint - 0.5) * 30;
        rough = 185 + (1 - glint) * 45;
      } else if (preset === 'leather') {
        // Pebbled saddle leather with subtle stitching borders
        const pebble = fbm(u * 22, v * 22, 22, 64, 4);
        const crease = fbm(u * 6, v * 6, 6, 69, 3);
        const stitchBand = Math.abs(u - 0.12) < 0.015 || Math.abs(u - 0.88) < 0.015;
        const stitchDash = stitchBand && Math.floor(v * 18) % 2 === 0;
        const shade = 0.75 + pebble * 0.35 + (crease - 0.5) * 0.22;
        r = stitchDash ? 215 : br * shade;
        g = stitchDash ? 175 : bg * shade;
        b = stitchDash ? 120 : bb * shade;
        bump = stitchDash ? 225 : 100 + pebble * 90;
        rough = stitchDash ? 215 : 195 + (1 - pebble) * 42;
      } else if (preset === 'stone') {
        const block = fbm(u * 12, v * 12, 12, 17, 4);
        const speck = hash2(x, y, 55);
        const mortarX = (u * 2) % 1;
        const mortarY = (v * 4) % 1;
        const mortar = Math.min(mortarX, 1 - mortarX, mortarY, 1 - mortarY) < 0.035 ? 0.52 : 1;
        const shade = (0.72 + block * 0.42 + (speck - 0.5) * 0.12) * mortar;
        r = br * shade;
        g = bg * shade;
        b = bb * shade * 1.02;
        bump = (95 + block * 110) * mortar;
        rough = 195 + (1 - block) * 45;
      } else {
        const n = fbm(u * 10, v * 10, 10, 3, 3);
        const shade = 0.92 + (n - 0.5) * 0.16;
        r = br * shade;
        g = bg * shade;
        b = bb * shade;
        bump = 128 + (n - 0.5) * 30;
        rough = 140 + (n - 0.5) * 30;
      }

      // Weathering overlays: rust, patina (verdigris), edge wear
      if (rust > 0.01) {
        const rn = fbm(u * 11, v * 11, 11, 141, 4);
        const mask = Math.max(0, Math.min(1, (rn - (1 - rust * 0.85)) * 4.5));
        if (mask > 0) {
          r = r * (1 - mask) + (138 + rn * 38) * mask;
          g = g * (1 - mask) + (62 + rn * 22) * mask;
          b = b * (1 - mask) + (28 + rn * 12) * mask;
          rough = rough * (1 - mask) + 235 * mask;
          bump = bump + mask * 28;
        }
      }

      if (patina > 0.01) {
        const pn = fbm(u * 9, v * 9, 9, 211, 4);
        const mask = Math.max(0, Math.min(1, (pn - (1 - patina * 0.85)) * 4.2));
        if (mask > 0) {
          r = r * (1 - mask) + (68 + pn * 24) * mask;
          g = g * (1 - mask) + (142 + pn * 34) * mask;
          b = b * (1 - mask) + (128 + pn * 30) * mask;
          rough = rough * (1 - mask) + 225 * mask;
        }
      }

      if (edgeWear > 0.01) {
        const edgeDist = Math.min(u, 1 - u, v, 1 - v);
        const wn = fbm(u * 18, v * 18, 18, 307, 3);
        const edgeBand = edgeDist < 0.08 ? 1 - edgeDist / 0.08 : 0;
        const mask = Math.min(1, (edgeBand * 0.9 + Math.max(0, wn - 0.62) * 1.1) * edgeWear);
        if (mask > 0) {
          r = r * (1 - mask * 0.55) + 220 * (mask * 0.55);
          g = g * (1 - mask * 0.55) + 214 * (mask * 0.55);
          b = b * (1 - mask * 0.55) + 204 * (mask * 0.55);
          rough = rough * (1 - mask * 0.45) + 145 * (mask * 0.45);
        }
      }

      colImg.data[idx] = clampByte(r);
      colImg.data[idx + 1] = clampByte(g);
      colImg.data[idx + 2] = clampByte(b);
      colImg.data[idx + 3] = 255;

      const bv = clampByte(bump);
      bmpImg.data[idx] = bv;
      bmpImg.data[idx + 1] = bv;
      bmpImg.data[idx + 2] = bv;
      bmpImg.data[idx + 3] = 255;

      const rv = clampByte(rough);
      rghImg.data[idx] = rv;
      rghImg.data[idx + 1] = rv;
      rghImg.data[idx + 2] = rv;
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: configureRepeat(new THREE.CanvasTexture(colCanvas), true, maxAniso),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bmpCanvas), false, maxAniso),
    roughnessMap: configureRepeat(new THREE.CanvasTexture(rghCanvas), false, maxAniso),
  };
}

export function getProceduralTextureSet(mat: ObjectMaterial, maxAniso = 4): ProceduralTextureSet | null {
  const preset = mat.preset || 'none';
  const rust = Number((mat.rust || 0).toFixed(2));
  const patina = Number((mat.patina || 0).toFixed(2));
  const edgeWear = Number((mat.edgeWear || 0).toFixed(2));

  if (preset === 'none' && rust === 0 && patina === 0 && edgeWear === 0) {
    return null;
  }

  const key = `${preset}|${mat.color}|${rust}|${patina}|${edgeWear}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const built = buildProceduralSet(preset, mat.color, rust, patina, edgeWear, maxAniso);
  if (texCache.size > 48) {
    const firstKey = texCache.keys().next().value;
    if (firstKey) {
      const old = texCache.get(firstKey);
      old?.map.dispose();
      old?.bumpMap.dispose();
      old?.roughnessMap.dispose();
      texCache.delete(firstKey);
    }
  }
  texCache.set(key, built);
  return built;
}

export function getMatcapTexture(id: MatcapId): THREE.CanvasTexture | null {
  if (id === 'none') return null;
  const cached = matcapCache.get(id);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const palettes: Record<Exclude<MatcapId, 'none'>, [string, string, string, string]> = {
    gold: ['#fff6cc', '#e5b23a', '#7c5310', '#2b1b05'],
    clay: ['#f1ccb4', '#b86847', '#6c321c', '#2a1108'],
    steel: ['#f0f4f8', '#8d99a8', '#424b57', '#1b2026'],
    chrome: ['#ffffff', '#a9c0d9', '#2b394a', '#0c1118'],
    terracotta: ['#f4b49a', '#c95c3c', '#7a2b19', '#2e0f08'],
    emerald: ['#c4ffe4', '#2cb67d', '#0f5c41', '#06261b'],
  };
  const [hi, mid, lo, rim] = palettes[id];

  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx * 0.72, cy * 0.65, size * 0.04, cx, cy, size * 0.52);
  grad.addColorStop(0, hi);
  grad.addColorStop(0.28, mid);
  grad.addColorStop(0.75, lo);
  grad.addColorStop(1, rim);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Sharp specular dot
  const spec = ctx.createRadialGradient(cx * 0.62, cy * 0.52, 2, cx * 0.62, cy * 0.52, size * 0.16);
  spec.addColorStop(0, 'rgba(255,255,255,0.92)');
  spec.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Soft bottom bounce light
  const bounce = ctx.createRadialGradient(cx * 1.1, cy * 1.55, 6, cx * 1.1, cy * 1.4, size * 0.48);
  bounce.addColorStop(0, 'rgba(255,255,255,0.22)');
  bounce.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bounce;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  matcapCache.set(id, tex);
  return tex;
}

export function getCustomDataUrlTexture(
  dataUrl: string,
  isColor: boolean,
  onReady?: () => void
): THREE.Texture {
  const key = `${isColor ? 'c' : 'l'}|${dataUrl.slice(0, 64)}_${dataUrl.length}`;
  const existing = customTexCache.get(key);
  if (existing) return existing;

  const img = new Image();
  const tex = new THREE.Texture(img);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  img.onload = () => {
    tex.needsUpdate = true;
    onReady?.();
  };
  img.src = dataUrl;
  customTexCache.set(key, tex);
  return tex;
}

/**
 * Ensures a paintable offscreen canvas exists seeded with the current material color/preset.
 */
export function createPaintCanvas(baseMat: ObjectMaterial, size = 512): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const existingUrl = baseMat.paintedAlbedoUrl || baseMat.customAlbedoUrl;
  if (existingUrl) {
    const img = new Image();
    img.src = existingUrl;
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, size, size);
      return canvas;
    }
  }
  const proc = getProceduralTextureSet(baseMat);
  if (proc && proc.map.image instanceof HTMLCanvasElement) {
    ctx.drawImage(proc.map.image, 0, 0, size, size);
  } else {
    ctx.fillStyle = baseMat.color || '#cccccc';
    ctx.fillRect(0, 0, size, size);
  }
  return canvas;
}

export function paintOnCanvas(
  canvas: HTMLCanvasElement,
  uv: THREE.Vector2,
  color: string,
  radiusPx: number,
  hardness: number,
  opacity: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const x = (((uv.x % 1) + 1) % 1) * canvas.width;
  const y = (1 - (((uv.y % 1) + 1) % 1)) * canvas.height;
  const r = Math.max(2, radiusPx);

  const grad = ctx.createRadialGradient(x, y, r * Math.max(0.05, hardness * 0.85), x, y, r);
  const [cr, cg, cb] = hexToRgb(color);
  grad.addColorStop(0, `rgba(${cr},${cg},${cb},${opacity})`);
  grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function createEnvironmentTexture(
  renderer: THREE.WebGLRenderer,
  preset: 'studio' | 'vault' | 'dusk' | 'cyclorama'
): THREE.Texture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (preset === 'vault') {
    grad.addColorStop(0, '#3a2b1c');
    grad.addColorStop(0.42, '#5c4127');
    grad.addColorStop(0.55, '#1d1610');
    grad.addColorStop(1, '#120d09');
  } else if (preset === 'dusk') {
    grad.addColorStop(0, '#1a2744');
    grad.addColorStop(0.38, '#4e4d6c');
    grad.addColorStop(0.5, '#d4845a');
    grad.addColorStop(0.6, '#232028');
    grad.addColorStop(1, '#0e0e14');
  } else if (preset === 'cyclorama') {
    grad.addColorStop(0, '#f0f4f8');
    grad.addColorStop(0.5, '#cfd8e3');
    grad.addColorStop(1, '#94a3b8');
  } else {
    grad.addColorStop(0, '#6a7280');
    grad.addColorStop(0.45, '#424752');
    grad.addColorStop(0.55, '#2b2d30');
    grad.addColorStop(1, '#1e1f22');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft studio softbox panels for crisp metallic reflections
  const drawSoftbox = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  if (preset === 'vault') {
    drawSoftbox(60, 28, 120, 48, 'rgba(255,212,140,0.85)');
    drawSoftbox(320, 45, 95, 42, 'rgba(255,188,110,0.65)');
    drawSoftbox(210, 12, 80, 28, 'rgba(195,220,255,0.38)');
  } else if (preset === 'dusk') {
    drawSoftbox(140, 88, 130, 36, 'rgba(255,175,112,0.85)');
    drawSoftbox(360, 26, 90, 40, 'rgba(140,185,255,0.6)');
  } else {
    drawSoftbox(70, 24, 130, 52, 'rgba(255,250,240,0.9)');
    drawSoftbox(310, 36, 110, 48, 'rgba(215,232,255,0.72)');
    drawSoftbox(200, 10, 90, 24, 'rgba(255,255,255,0.55)');
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();
  return envTex;
}
