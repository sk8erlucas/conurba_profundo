import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const cache = new Map<string, Promise<THREE.Group>>();

/** Carga un GLB de public/models (con meshopt). Devuelve la escena; usar .clone() para varias copias. */
export function loadModel(name: string): Promise<THREE.Group> {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then((g) => g.scene);
    cache.set(name, p);
  }
  return p;
}

/**
 * Los modelos de Sketchfab escaneados vienen "unlit" (no les afecta la luz).
 * De noche brillarían solos: los pasamos a un material que sí recibe luz.
 */
export function litMaterials(root: THREE.Object3D, opts: { tint?: number; roughness?: number } = {}) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshBasicMaterial;
    const mat = new THREE.MeshStandardMaterial({
      map: old.map ?? null,
      color: opts.tint ?? 0xffffff,
      roughness: opts.roughness ?? 0.8,
      metalness: 0,
      side: old.side,
    });
    m.material = mat;
    m.castShadow = true;
    m.receiveShadow = true;
  });
  return root;
}
