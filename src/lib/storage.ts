import { getLightingPreset } from './lightingPresets';
import type { Keyframe, ProjectRecord, ProjectSummary, SceneObject, StudioSettings } from '../types';

const DB_NAME = 'meshbridge_studio_db';
const DB_VERSION = 3;
const STORE_PROJECTS = 'projects';
const SETTINGS_KEY = 'meshbridge.mobile.settings.v4';
const ACTIVE_PROJECT_KEY = 'meshbridge.mobile.activeProject.v3';
const BONDA_SEEN_KEY = 'meshbridge.bonda.seen.v1';

const defaultLight = getLightingPreset('soft-warm');

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: 'blender-gray',
  layout: 'blender-split',
  shading: 'pbr',
  showGrid: true,
  showBoundingBox: false,
  snapToGrid: false,
  gridSnapStep: 0.25,
  proportionalEdit: false,
  proportionalRadius: 0.55,
  symmetryX: true,
  symmetryY: false,
  symmetryZ: false,
  brushRadius: 0.42,
  brushStrength: 0.55,
  brushHardness: 0.5,
  stampAlpha: 'radial',
  sculptNoise: 0,
  remeshTargetTris: 4000,
  paintColor: '#e87a2a',
  paintErase: false,
  collisionPreview: 'off',
  showRuler: false,
  showRadialButton: true,
  leftPanelWidth: 44,
  rightPanelWidth: 284,
  globalMatcap: 'none',
  lights: { ...defaultLight.lights },
  render: {
    lightingPreset: defaultLight.id,
    environment: defaultLight.environment,
    backgroundHex: defaultLight.backgroundHex,
    exposure: defaultLight.exposure,
    envMapIntensity: defaultLight.envMapIntensity,
    bloomEnabled: false,
    bloomStrength: defaultLight.bloomStrength,
    bloomThreshold: defaultLight.bloomThreshold,
    dofEnabled: false,
    dofFocus: 5.5,
    dofAperture: 0.0018,
    turntable: false,
    turntableSpeed: 0.45,
    transparentCapture: false,
    fpsLimit: 60,
    qualityTier: 'balanced',
  },
};

export function loadSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        lights: { ...DEFAULT_SETTINGS.lights, ...(parsed.lights || {}) },
        render: { ...DEFAULT_SETTINGS.render, ...(parsed.render || {}) },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_SETTINGS,
    lights: { ...DEFAULT_SETTINGS.lights },
    render: { ...DEFAULT_SETTINGS.render },
  };
}

export function saveSettings(settings: StudioSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function hasSeenBonda(): boolean {
  try {
    return localStorage.getItem(BONDA_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markBondaSeen(): void {
  try {
    localStorage.setItem(BONDA_SEEN_KEY, '1');
  } catch {
    // ignore
  }
}

export function loadActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function saveActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  } catch {
    // ignore
  }
}

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cloneGeo(g: SceneObject['geometry']): SceneObject['geometry'] {
  return {
    positions: new Float32Array(g.positions),
    normals: new Float32Array(g.normals),
    uvs: g.uvs ? new Float32Array(g.uvs) : null,
    mask: g.mask ? new Float32Array(g.mask) : null,
    indices: g.indices ? new Uint32Array(g.indices) : null,
    revision: g.revision,
  };
}

export function cloneSceneObjects(objects: SceneObject[]): SceneObject[] {
  return objects.map((obj) => ({
    ...obj,
    position: [...obj.position],
    rotation: [...obj.rotation],
    scale: [...obj.scale],
    material: { ...obj.material },
    light: obj.light ? { ...obj.light } : undefined,
    meta: obj.meta ? { ...obj.meta } : undefined,
    modifiers: obj.modifiers ? obj.modifiers.map((m) => ({ ...m })) : undefined,
    geometry: cloneGeo(obj.geometry),
    baseGeometry: obj.baseGeometry ? cloneGeo(obj.baseGeometry) : undefined,
  }));
}

function summarizeProject(record: ProjectRecord): ProjectSummary {
  let tris = 0;
  let count = 0;
  for (const obj of record.objects) {
    if (obj.kind === 'group' || obj.kind === 'light') continue;
    count += 1;
    tris += obj.geometry.indices
      ? Math.floor(obj.geometry.indices.length / 3)
      : Math.floor(obj.geometry.positions.length / 9);
  }
  return {
    id: record.id,
    name: record.name,
    updatedAt: record.updatedAt,
    objectCount: count,
    triangleCount: tris,
  };
}

const memoryFallback = new Map<string, ProjectRecord>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function rehydrateGeo(g: SceneObject['geometry']): SceneObject['geometry'] {
  return {
    positions: g.positions instanceof Float32Array ? g.positions : new Float32Array(g.positions),
    normals: g.normals instanceof Float32Array ? g.normals : new Float32Array(g.normals),
    uvs: g.uvs ? (g.uvs instanceof Float32Array ? g.uvs : new Float32Array(g.uvs)) : null,
    mask: g.mask ? (g.mask instanceof Float32Array ? g.mask : new Float32Array(g.mask)) : null,
    indices: g.indices ? (g.indices instanceof Uint32Array ? g.indices : new Uint32Array(g.indices)) : null,
    revision: g.revision || 1,
  };
}

function rehydrateObject(o: SceneObject): SceneObject {
  return {
    ...o,
    kind: o.kind || 'mesh',
    material: {
      ...o.material,
      preset: o.material.preset || 'none',
    },
    geometry: rehydrateGeo(o.geometry),
    baseGeometry: o.baseGeometry ? rehydrateGeo(o.baseGeometry) : undefined,
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memoryFallback.values())
      .map(summarizeProject)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result || []) as ProjectRecord[];
        resolve(records.map(summarizeProject).sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getProject(id: string): Promise<ProjectRecord | null> {
  const db = await openDb();
  if (!db) {
    const found = memoryFallback.get(id);
    return found ? { ...found, objects: cloneSceneObjects(found.objects) } : null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as ProjectRecord | undefined;
        if (!rec) {
          resolve(null);
          return;
        }
        resolve({
          ...rec,
          objects: (rec.objects || []).map(rehydrateObject),
          keyframes: (rec.keyframes || []) as Keyframe[],
        });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveProject(record: ProjectRecord): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    memoryFallback.set(record.id, { ...record, objects: cloneSceneObjects(record.objects) });
    return true;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function deleteProject(id: string): Promise<boolean> {
  const db = await openDb();
  if (!db) {
    memoryFallback.delete(id);
    return true;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
