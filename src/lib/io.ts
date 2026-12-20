import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { deserializeGeometry, makeObjectId, serializeGeometry } from './geometryOps';
import { getCustomDataUrlTexture, getProceduralTextureSet } from './textures';
import type { SceneObject } from '../types';

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1400);
}

export function sanitizeFileName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-_]+/g, '_').replace(/^_+|_+$/g, '') || 'meshbridge_model';
}

function buildExportGroup(objects: SceneObject[], projectName: string): THREE.Group {
  const root = new THREE.Group();
  root.name = projectName || 'MeshBridgeScene';

  const nodeMap = new Map<string, THREE.Object3D>();
  for (const obj of objects) {
    if (!obj.visible) continue;
    let node: THREE.Object3D;
    if (obj.kind === 'group') {
      node = new THREE.Group();
    } else if (obj.kind === 'light') {
      continue;
    } else {
      const geo = deserializeGeometry(obj.geometry);
      const proc = getProceduralTextureSet(obj.material, 4);
      const mat = new THREE.MeshPhysicalMaterial({
        color: obj.material.paintedAlbedoUrl || obj.material.customAlbedoUrl ? '#ffffff' : obj.material.color,
        roughness: obj.material.roughness,
        metalness: obj.material.metalness,
        flatShading: obj.material.normalMode ? obj.material.normalMode === 'flat' : obj.material.flatShading,
        clearcoat: obj.material.clearcoat || 0,
        transmission: obj.material.transmission || 0,
        emissive: new THREE.Color(obj.material.emissive || '#000000'),
        emissiveIntensity: obj.material.emissiveIntensity || 0,
      });
      if (obj.material.paintedAlbedoUrl) {
        mat.map = getCustomDataUrlTexture(obj.material.paintedAlbedoUrl, true);
      } else if (obj.material.customAlbedoUrl) {
        mat.map = getCustomDataUrlTexture(obj.material.customAlbedoUrl, true);
      } else if (proc) {
        mat.map = proc.map;
        mat.bumpMap = proc.bumpMap;
        mat.bumpScale = 0.035;
        mat.roughnessMap = proc.roughnessMap;
      }
      node = new THREE.Mesh(geo, mat);
    }

    node.name = obj.name;
    node.position.set(obj.position[0], obj.position[1], obj.position[2]);
    node.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation[0]),
      THREE.MathUtils.degToRad(obj.rotation[1]),
      THREE.MathUtils.degToRad(obj.rotation[2])
    );
    node.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
    nodeMap.set(obj.id, node);
  }

  for (const obj of objects) {
    if (!obj.visible || obj.kind === 'light') continue;
    const node = nodeMap.get(obj.id);
    if (!node) continue;
    const parent = obj.parentId ? nodeMap.get(obj.parentId) : null;
    if (parent) parent.add(node);
    else root.add(node);
  }

  return root;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}

export async function exportSceneToGLB(objects: SceneObject[], projectName: string): Promise<void> {
  const group = buildExportGroup(objects, projectName);
  const exporter = new GLTFExporter();
  const filename = `${sanitizeFileName(projectName)}.glb`;

  return new Promise((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        disposeGroup(group);
        if (result instanceof ArrayBuffer) {
          triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), filename);
          resolve();
        } else {
          const json = JSON.stringify(result, null, 2);
          triggerDownload(new Blob([json], { type: 'application/json' }), `${sanitizeFileName(projectName)}.gltf`);
          resolve();
        }
      },
      (err) => {
        disposeGroup(group);
        reject(err);
      },
      { binary: true }
    );
  });
}

export function exportSceneToOBJ(objects: SceneObject[], projectName: string): void {
  const group = buildExportGroup(objects, projectName);
  const exporter = new OBJExporter();
  const text = exporter.parse(group);
  disposeGroup(group);
  triggerDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${sanitizeFileName(projectName)}.obj`);
}

function hexToFloatTuple(hex: string): string {
  const c = new THREE.Color(hex || '#cccccc');
  return `(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}, 1.0)`;
}

/**
 * Generates a standalone Blender 3.x–5.x Python script that rebuilds the entire scene locally
 * (collections, hierarchy, meshes, transforms, PBR materials, and lights).
 */
export function exportSceneToBlenderPy(objects: SceneObject[], projectName: string): void {
  const lines: string[] = [
    '# Generated by MeshBridge Studio — Standalone Blender Scene Script',
    'import bpy, math',
    '',
    `col = bpy.data.collections.new(${JSON.stringify(projectName || 'MeshBridge Scene')})`,
    'bpy.context.scene.collection.children.link(col)',
    'obj_map = {}',
    '',
    'def make_mat(name, color, rough, metal, em_color, em_int, clearcoat):',
    '    mat = bpy.data.materials.new(name)',
    '    mat.use_nodes = True',
    '    bsdf = mat.node_tree.nodes.get("Principled BSDF")',
    '    if bsdf:',
    '        bsdf.inputs["Base Color"].default_value = color',
    '        bsdf.inputs["Roughness"].default_value = rough',
    '        bsdf.inputs["Metallic"].default_value = metal',
    '        if "Emission Color" in bsdf.inputs:',
    '            bsdf.inputs["Emission Color"].default_value = em_color',
    '            bsdf.inputs["Emission Strength"].default_value = em_int',
    '        if "Coat Weight" in bsdf.inputs:',
    '            bsdf.inputs["Coat Weight"].default_value = clearcoat',
    '    return mat',
    '',
  ];

  for (const obj of objects) {
    if (!obj.visible) continue;
    const safeId = JSON.stringify(obj.id);
    const safeName = JSON.stringify(obj.name);
    // Convert Three.js Y-up to Blender Z-up
    const px = obj.position[0].toFixed(4);
    const py = (-obj.position[2]).toFixed(4);
    const pz = obj.position[1].toFixed(4);
    const rx = `math.radians(${obj.rotation[0].toFixed(2)})`;
    const ry = `math.radians(${(-obj.rotation[2]).toFixed(2)})`;
    const rz = `math.radians(${obj.rotation[1].toFixed(2)})`;
    const sx = obj.scale[0].toFixed(4);
    const sy = obj.scale[2].toFixed(4);
    const sz = obj.scale[1].toFixed(4);

    if (obj.kind === 'group') {
      lines.push(`o = bpy.data.objects.new(${safeName}, None)`);
      lines.push('col.objects.link(o)');
    } else if (obj.kind === 'light' && obj.light) {
      const ltype = obj.light.type === 'sun' ? 'SUN' : obj.light.type === 'spot' ? 'SPOT' : obj.light.type === 'area' ? 'AREA' : 'POINT';
      lines.push(`ldata = bpy.data.lights.new(${safeName}, type=${JSON.stringify(ltype)})`);
      lines.push(`ldata.energy = ${(obj.light.intensity * 60).toFixed(1)}`);
      const rgb = new THREE.Color(obj.light.color || '#ffffff');
      lines.push(`ldata.color = (${rgb.r.toFixed(3)}, ${rgb.g.toFixed(3)}, ${rgb.b.toFixed(3)})`);
      lines.push(`o = bpy.data.objects.new(${safeName}, ldata)`);
      lines.push('col.objects.link(o)');
    } else {
      const pos = obj.geometry.positions;
      const idx = obj.geometry.indices;
      const verts: string[] = [];
      for (let i = 0; i < pos.length; i += 3) {
        verts.push(`(${pos[i].toFixed(4)},${(-pos[i + 2]).toFixed(4)},${pos[i + 1].toFixed(4)})`);
      }
      const faces: string[] = [];
      const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
      for (let t = 0; t < triCount; t++) {
        const a = idx ? idx[t * 3] : t * 3;
        const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        faces.push(`(${a},${b},${c})`);
      }
      lines.push(`mesh = bpy.data.meshes.new(${safeName})`);
      lines.push(`mesh.from_pydata([${verts.join(',')}], [], [${faces.join(',')}])`);
      lines.push('mesh.update()');
      lines.push(`o = bpy.data.objects.new(${safeName}, mesh)`);
      lines.push('col.objects.link(o)');
      lines.push(
        `o.data.materials.append(make_mat(${safeName}, ${hexToFloatTuple(obj.material.color)}, ${obj.material.roughness.toFixed(3)}, ${obj.material.metalness.toFixed(3)}, ${hexToFloatTuple(obj.material.emissive || '#000000')}, ${(obj.material.emissiveIntensity || 0).toFixed(2)}, ${(obj.material.clearcoat || 0).toFixed(2)}))`
      );
    }

    lines.push(`o.location = (${px}, ${py}, ${pz})`);
    lines.push(`o.rotation_euler = (${rx}, ${ry}, ${rz})`);
    lines.push(`o.scale = (${sx}, ${sy}, ${sz})`);
    lines.push(`obj_map[${safeId}] = o`);
    lines.push('');
  }

  for (const obj of objects) {
    if (obj.parentId) {
      lines.push(`if ${JSON.stringify(obj.id)} in obj_map and ${JSON.stringify(obj.parentId)} in obj_map:`);
      lines.push(`    obj_map[${JSON.stringify(obj.id)}].parent = obj_map[${JSON.stringify(obj.parentId)}]`);
    }
  }

  triggerDownload(
    new Blob([lines.join('\n')], { type: 'text/x-python;charset=utf-8' }),
    `${sanitizeFileName(projectName)}_blender.py`
  );
}

/**
 * Records a smooth 360° turntable video from a WebGL canvas via MediaRecorder
 * (prefers MP4 when supported, then WebM), falling back cleanly to PNG download if unsupported.
 */
export async function recordTurntableVideo(
  canvas: HTMLCanvasElement,
  stepAngle: (radDelta: number) => void,
  projectName: string,
  durationMs = 3600
): Promise<'mp4' | 'webm' | 'png'> {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    stepAngle(0);
    const dataUrl = canvas.toDataURL('image/png');
    const res = await fetch(dataUrl);
    triggerDownload(await res.blob(), `${sanitizeFileName(projectName)}_turntable.png`);
    return 'png';
  }

  const mp4Mime = 'video/mp4';
  const webmMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const useMp4 = MediaRecorder.isTypeSupported(mp4Mime);
  const mimeType = useMp4 ? mp4Mime : webmMime;
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise((resolve) => {
    recorder.onstop = () => {
      const ext = useMp4 ? 'mp4' : 'webm';
      triggerDownload(
        new Blob(chunks, { type: mimeType }),
        `${sanitizeFileName(projectName)}_turntable.${ext}`
      );
      resolve(useMp4 ? 'mp4' : 'webm');
    };

    recorder.start();
    const start = performance.now();
    let prev = start;

    const tick = (now: number) => {
      const elapsed = now - start;
      const dt = now - prev;
      prev = now;
      const deltaRad = (dt / durationMs) * Math.PI * 2;
      stepAngle(deltaRad);
      if (elapsed < durationMs) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };
    requestAnimationFrame(tick);
  });
}

function extractObjectsFromThreeRoot(root: THREE.Object3D, fallbackName: string): SceneObject[] {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) meshes.push(child);
  });
  if (meshes.length === 0) return [];

  const bounds = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scaleFactor = maxDim > 6 || maxDim < 0.4 ? 2.6 / maxDim : 1;

  const result: SceneObject[] = [];
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();

  meshes.forEach((mesh, idx) => {
    const geoClone = mesh.geometry.clone();
    geoClone.computeVertexNormals();
    const serialized = serializeGeometry(geoClone, 1);
    geoClone.dispose();

    mesh.matrixWorld.decompose(tmpPos, tmpQuat, tmpScale);
    tmpEuler.setFromQuaternion(tmpQuat);
    const stdMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const hex = stdMat && stdMat.color ? `#${stdMat.color.getHexString()}` : '#94a3b8';

    result.push({
      id: makeObjectId('imp'),
      name: mesh.name || `${fallbackName} ${idx + 1}`,
      kind: 'mesh',
      sourceType: 'imported',
      position: [
        Number(((tmpPos.x - center.x) * scaleFactor).toFixed(3)),
        Number(((tmpPos.y - bounds.min.y) * scaleFactor).toFixed(3)),
        Number(((tmpPos.z - center.z) * scaleFactor).toFixed(3)),
      ],
      rotation: [
        Number(THREE.MathUtils.radToDeg(tmpEuler.x).toFixed(1)),
        Number(THREE.MathUtils.radToDeg(tmpEuler.y).toFixed(1)),
        Number(THREE.MathUtils.radToDeg(tmpEuler.z).toFixed(1)),
      ],
      scale: [
        Number((tmpScale.x * scaleFactor).toFixed(3)),
        Number((tmpScale.y * scaleFactor).toFixed(3)),
        Number((tmpScale.z * scaleFactor).toFixed(3)),
      ],
      visible: true,
      material: {
        color: hex,
        roughness: typeof stdMat?.roughness === 'number' ? stdMat.roughness : 0.65,
        metalness: typeof stdMat?.metalness === 'number' ? stdMat.metalness : 0.08,
        flatShading: Boolean(stdMat?.flatShading),
        preset: 'none',
      },
      geometry: serialized,
    });
  });

  return result;
}

export async function importModelFile(file: File): Promise<SceneObject[]> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.(glb|gltf|obj)$/i, '') || 'Imported';

  if (lower.endsWith('.obj')) {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    const items = extractObjectsFromThreeRoot(group, baseName);
    disposeGroup(group);
    return items;
  }

  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          const items = extractObjectsFromThreeRoot(gltf.scene, baseName);
          disposeGroup(gltf.scene);
          resolve(items);
        },
        (err) => reject(err)
      );
    });
  }

  throw new Error('Choose a .glb, .gltf, or .obj file.');
}
