/*
 * Tray icons: little pictures of the real 3D snacks, so the tray shows exactly what you'll
 * get on the plate. Rendered once, off screen, then the renderer is thrown away.
 */

import * as THREE from "three";
import { geometryFor, materialFor } from "./geometry";
import { ROD, isRod, type Kind } from "./model";

export type Thumbs = Record<Kind, string>;

const KINDS: Kind[] = ["bamba", "curly", "twisty", "stick", "ring"];
/* Seeds picked for a nice, gently bent piece of each. */
const SEED: Record<Kind, number> = { bamba: 1, curly: 4, twisty: 2, stick: 9, ring: 1 };
const SIZE = 160;

/** How each snack lies in its icon: tilted a little, like it's been dropped on the table. */
function pose(kind: Kind) {
  const e = new THREE.Euler();
  if (kind === "ring") e.set(1.05, 0, 0.25);
  else if (kind === "stick") e.set(0.35, 0.5, -1.15);
  else e.set(0.25, 0.3, -1.25);
  return new THREE.Quaternion().setFromEuler(e);
}

export function renderThumbs(): Thumbs | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6b5a48, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(2, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff0d0, 1.2);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  const out = {} as Thumbs;
  for (const kind of KINDS) {
    const len = isRod(kind) ? ROD[kind].len : 0;
    const mesh = new THREE.Mesh(geometryFor(kind, len, SEED[kind]), materialFor(kind, SEED[kind]));
    mesh.quaternion.copy(pose(kind));
    // centre it and fill the icon
    const box = new THREE.Box3().setFromObject(mesh);
    const mid = box.getCenter(new THREE.Vector3());
    mesh.position.sub(mid);
    const size = box.getSize(new THREE.Vector3());
    const half = Math.max(size.x, size.y) * 0.56;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    scene.add(mesh);
    renderer.render(scene, camera);
    out[kind] = renderer.domElement.toDataURL("image/png");
    scene.remove(mesh);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
