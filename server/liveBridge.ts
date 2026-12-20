import type { Response } from 'express';

export interface LiveSceneSnapshot {
  sessionId: string;
  objectCount: number;
  triangleCount: number;
  selectedObjectName: string | null;
  objectNames: string[];
  lightingPreset: string;
  updatedAt: number;
}

export interface LiveBridgeEvent {
  type: 'blueprint' | 'lighting' | 'materials';
  payload: Record<string, unknown>;
  source: string;
  timestamp: number;
}

const ALLOWED_SHAPES = new Set([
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
]);

const ALLOWED_PRESETS = new Set([
  'none',
  'wood',
  'iron',
  'brass',
  'leather',
  'stone',
  'gold',
]);

const ALLOWED_CATEGORIES = new Set([
  'props',
  'characters',
  'architecture',
  'vehicles',
  'nature',
  'other',
]);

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

export function sanitizePart(raw: unknown, idx: number) {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const shape = typeof p.shape === 'string' && ALLOWED_SHAPES.has(p.shape) ? p.shape : 'roundedBox';
  const preset = typeof p.preset === 'string' && ALLOWED_PRESETS.has(p.preset) ? p.preset : 'none';
  const pos = Array.isArray(p.position) ? p.position : [0, 0.5, 0];
  const rot = Array.isArray(p.rotation) ? p.rotation : [0, 0, 0];
  const scl = Array.isArray(p.scale) ? p.scale : [1, 1, 1];
  const emissiveIntensity = clamp(p.emissiveIntensity, 0, 1.2, 0);

  return {
    name: (typeof p.name === 'string' ? p.name.trim() : `Part ${idx + 1}`).slice(0, 48) || `Part ${idx + 1}`,
    shape,
    position: [
      Number(clamp(pos[0], -10, 10, 0).toFixed(3)),
      Number(clamp(pos[1], 0, 14, 0.5).toFixed(3)),
      Number(clamp(pos[2], -10, 10, 0).toFixed(3)),
    ],
    rotation: [
      Number(clamp(rot[0], -360, 360, 0).toFixed(1)),
      Number(clamp(rot[1], -360, 360, 0).toFixed(1)),
      Number(clamp(rot[2], -360, 360, 0).toFixed(1)),
    ],
    scale: [
      Number(clamp(scl[0], 0.06, 8, 1).toFixed(3)),
      Number(clamp(scl[1], 0.06, 8, 1).toFixed(3)),
      Number(clamp(scl[2], 0.06, 8, 1).toFixed(3)),
    ],
    color: sanitizeHex(p.color, '#9aa3b2'),
    roughness: Number(clamp(p.roughness, 0.15, 1, 0.58).toFixed(2)),
    metalness: Number(clamp(p.metalness, 0, 1, 0.1).toFixed(2)),
    preset,
    flatShading: Boolean(p.flatShading),
    emissive: emissiveIntensity > 0 ? sanitizeHex(p.emissive, '#000000') : '#000000',
    emissiveIntensity: Number(emissiveIntensity.toFixed(2)),
    clearcoat: Number(clamp(p.clearcoat, 0, 1, 0).toFixed(2)),
  };
}

export function sanitizeBlueprintPayload(raw: Record<string, unknown>, fallbackTitle = 'Antigravity Build') {
  const rawParts = Array.isArray(raw.parts) ? raw.parts : [];
  const parts = rawParts
    .slice(0, 28)
    .map((part, idx) => sanitizePart(part, idx))
    .filter((p): p is NonNullable<ReturnType<typeof sanitizePart>> => p !== null);

  if (parts.length === 0) return null;

  const category =
    typeof raw.category === 'string' && ALLOWED_CATEGORIES.has(raw.category)
      ? raw.category
      : 'props';
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 20))
        .filter(Boolean)
        .slice(0, 6)
    : ['antigravity', 'mcp'];
  const tips = Array.isArray(raw.tips)
    ? raw.tips
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().slice(0, 140))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  return {
    title: (typeof raw.title === 'string' ? raw.title.trim() : fallbackTitle).slice(0, 60) || fallbackTitle,
    description: (typeof raw.description === 'string' ? raw.description.trim() : '').slice(0, 240),
    category,
    accentColor: sanitizeHex(raw.accentColor, parts[0].color),
    tags,
    tips,
    parts,
    source: 'ai' as const,
  };
}

export function sanitizeMaterialPalettePayload(raw: Record<string, unknown>, fallbackName = 'Antigravity Palette') {
  const sanitizeMat = (m: unknown, fallbackColor: string) => {
    const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
    const preset = typeof obj.preset === 'string' && ALLOWED_PRESETS.has(obj.preset) ? obj.preset : 'none';
    const emissiveIntensity = Number(clamp(obj.emissiveIntensity, 0, 0.9, 0).toFixed(2));
    return {
      color: sanitizeHex(obj.color, fallbackColor),
      roughness: Number(clamp(obj.roughness, 0.12, 1, 0.55).toFixed(2)),
      metalness: Number(clamp(obj.metalness, 0, 1, 0.12).toFixed(2)),
      preset,
      clearcoat: Number(clamp(obj.clearcoat, 0, 1, 0).toFixed(2)),
      emissive: emissiveIntensity > 0 ? sanitizeHex(obj.emissive, '#000000') : '#000000',
      emissiveIntensity,
      flatShading: Boolean(obj.flatShading),
    };
  };

  return {
    name: (typeof raw.name === 'string' ? raw.name.trim() : fallbackName).slice(0, 50) || fallbackName,
    description: (typeof raw.description === 'string' ? raw.description.trim() : '').slice(0, 180),
    primary: sanitizeMat(raw.primary, '#7b8798'),
    secondary: sanitizeMat(raw.secondary, '#4f5968'),
    accent: sanitizeMat(raw.accent, '#e87a2a'),
  };
}

export function sanitizeLightingRigPayload(raw: Record<string, unknown>, fallbackName = 'Antigravity Lighting') {
  const validEnvs = new Set(['studio', 'vault', 'dusk', 'cyclorama']);
  const environment =
    typeof raw.environment === 'string' && validEnvs.has(raw.environment) ? raw.environment : 'studio';
  return {
    name: (typeof raw.name === 'string' ? raw.name.trim() : fallbackName).slice(0, 50) || fallbackName,
    description: (typeof raw.description === 'string' ? raw.description.trim() : '').slice(0, 180),
    environment,
    backgroundHex: sanitizeHex(raw.backgroundHex, '#1f2329'),
    exposure: Number(clamp(raw.exposure, 0.7, 1.3, 0.96).toFixed(2)),
    envMapIntensity: Number(clamp(raw.envMapIntensity, 0.15, 1.1, 0.65).toFixed(2)),
    bloomEnabled: Boolean(raw.bloomEnabled),
    bloomStrength: Number(clamp(raw.bloomStrength, 0, 0.3, 0.12).toFixed(2)),
    lights: {
      keyColor: sanitizeHex(raw.keyColor, '#fff1dc'),
      keyIntensity: Number(clamp(raw.keyIntensity, 0.4, 2.6, 1.45).toFixed(2)),
      fillColor: sanitizeHex(raw.fillColor, '#b9d2f2'),
      fillIntensity: Number(clamp(raw.fillIntensity, 0.15, 1.4, 0.65).toFixed(2)),
      rimColor: sanitizeHex(raw.rimColor, '#ffd2a6'),
      rimIntensity: Number(clamp(raw.rimIntensity, 0.2, 2.0, 0.85).toFixed(2)),
    },
  };
}

const sseClients = new Map<string, Set<Response>>();
const sceneSnapshots = new Map<string, LiveSceneSnapshot>();

export function normalizeBridgeSessionId(raw?: unknown): string {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'default';
}

export function registerSseClient(sessionId: string, res: Response): () => void {
  const sid = normalizeBridgeSessionId(sessionId);
  let set = sseClients.get(sid);
  if (!set) {
    set = new Set();
    sseClients.set(sid, set);
  }
  set.add(res);
  return () => {
    const existing = sseClients.get(sid);
    if (!existing) return;
    existing.delete(res);
    if (existing.size === 0) {
      sseClients.delete(sid);
    }
  };
}

export function updateLiveSceneSnapshot(snapshot: LiveSceneSnapshot): void {
  const sid = normalizeBridgeSessionId(snapshot.sessionId);
  sceneSnapshots.set(sid, { ...snapshot, sessionId: sid, updatedAt: Date.now() });
}

export function getLiveSceneSnapshot(sessionId?: string): LiveSceneSnapshot | null {
  const sid = normalizeBridgeSessionId(sessionId);
  if (sceneSnapshots.has(sid)) return sceneSnapshots.get(sid) || null;
  if (sid === 'default') {
    let newest: LiveSceneSnapshot | null = null;
    for (const snap of sceneSnapshots.values()) {
      if (!newest || snap.updatedAt > newest.updatedAt) newest = snap;
    }
    return newest;
  }
  return null;
}

export function broadcastBridgeEvent(sessionId: string | undefined, event: LiveBridgeEvent): number {
  const sid = normalizeBridgeSessionId(sessionId);
  const line = `data: ${JSON.stringify(event)}\n\n`;
  let delivered = 0;

  const exactClients = sseClients.get(sid);
  if (exactClients && exactClients.size > 0) {
    for (const res of exactClients) {
      try {
        res.write(line);
        delivered += 1;
      } catch {
        // Closed socket will clean up on close event.
      }
    }
    return delivered;
  }

  // If external agent targeted 'default' without specifying ?session=..., push to all connected studio viewports.
  if (sid === 'default') {
    for (const group of sseClients.values()) {
      for (const res of group) {
        try {
          res.write(line);
          delivered += 1;
        } catch {
          // Ignore closed socket.
        }
      }
    }
  }
  return delivered;
}
