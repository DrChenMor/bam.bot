/*
 * Ready-made builds. They're put together with the same moves a person makes
 * (tap a Bamba here, push a Bissli in, add a Bamba on the end), so they can be
 * taken apart and changed like anything else.
 */

import * as THREE from "three";
import { bambaGeometry } from "./geometry";
import {
  PLATE, addPiece, arr, emptyBuild, gravity, isFail, place, quat, rodEnds, rodPoint, setSlide, settle, vec,
  type Build, type Hit, type Item, type Kind, type Piece, type V3,
} from "./model";

const Y = new THREE.Vector3(0, 1, 0);

/** Where a ray aimed at a Bamba (coming from `dir`, `offset` along its length) meets its skin. */
export function surfaceOf(h: Piece, offset: number, dir: V3): Hit | null {
  const mesh = new THREE.Mesh(bambaGeometry(h.seed));
  mesh.position.copy(vec(h.p));
  mesh.quaternion.copy(quat(h.q));
  mesh.updateMatrixWorld(true);
  const long = Y.clone().applyQuaternion(mesh.quaternion);
  const D = vec(dir).normalize();
  const origin = vec(h.p).addScaledVector(long, offset).addScaledVector(D, 6);
  const [i] = new THREE.Raycaster(origin, D.clone().negate()).intersectObject(mesh);
  if (!i) return null;
  const n = i.face!.normal.clone().transformDirection(mesh.matrixWorld);
  return { target: h.id, point: arr(i.point), normal: arr(n) };
}

class Kit {
  b: Build = emptyBuild();
  private seed = 100;

  private add(item: Item, hit: Hit, slide?: number) {
    const piece = place(this.b, item, hit, (this.seed += 137) % 1000);
    if (isFail(piece)) throw new Error(piece.error);
    this.b = addPiece(this.b, piece, item);
    if (slide !== undefined) this.b = setSlide(this.b, piece.id, slide);
    return piece.id;
  }

  /** A Bamba lying on the plate with its long side along X. */
  body(x = 0, z = 0) {
    this.seed = 0;
    const piece = place(this.b, { kind: "bamba" }, { target: PLATE, point: [x, 0, z], normal: [0, 1, 0] }, 0);
    if (isFail(piece)) throw new Error(piece.error);
    this.b = addPiece(this.b, piece, { kind: "bamba" });
    return piece.id;
  }

  /** Where a ray aimed at this Bamba (from `dir`, `offset` along its length) meets its skin. */
  private surface(id: string, offset: number, dir: V3): Hit {
    return surfaceOf(this.b.pieces.find((p) => p.id === id)!, offset, dir)!;
  }

  /** Push something into a Bamba. `offset` runs along the Bamba (its long axis points to -X when it's the body). */
  into(host: string, offset: number, dir: V3, kind: Kind, len?: number, depth?: number) {
    return this.add({ kind, len }, this.surface(host, offset, dir), depth);
  }

  /** Put a Bamba on the free end of a Bissli. */
  topWith(rod: string) {
    const { tip } = rodEnds(this.b.pieces.find((p) => p.id === rod)!);
    return this.add({ kind: "bamba" }, { target: rod, point: arr(tip), normal: [0, 1, 0] });
  }

  /** Slide a ring onto a Bissli, `from` the tip. */
  wheel(rod: string, from: number) {
    const r = this.b.pieces.find((p) => p.id === rod)!;
    return this.add({ kind: "ring" }, { target: rod, point: arr(rodPoint(r, r.len - from)), normal: [0, 1, 0] });
  }

  /** Centred on the plate, standing the way gravity would leave it. */
  done() {
    return gravity(settle(this.b));
  }
}

function dog() {
  const k = new Kit();
  const body = k.body();
  // legs near the ends of the body and a fairly upright neck, so the head sits over the front legs and it stands
  for (const [off, side] of [[-0.72, 1], [-0.72, -1], [0.7, 1], [0.7, -1]] as const) {
    k.into(body, off, [off < 0 ? 0.3 : -0.3, -1, side * 0.42], "curly", 1.7, 0.3);
  }
  const neck = k.into(body, -0.95, [0.55, 1.1, 0], "stick", 0.8, 0.22);
  const head = k.topWith(neck);
  k.into(head, 0.55, [0.25, 1, 0], "curly", 0.6, 0.15);
  k.into(head, -0.55, [0.25, 1, 0], "curly", 0.6, 0.15);
  // eyes: two little bits of Smokey
  k.into(head, 0.3, [1, 0.3, 0], "stick", 0.3, 0.12);
  k.into(head, -0.3, [1, 0.3, 0], "stick", 0.3, 0.12);
  k.into(body, 0.95, [-1, 0.9, 0], "twisty", 0.9, 0.2);
  return k.done();
}

function giraffe() {
  const k = new Kit();
  const body = k.body();
  // legs on the rounded ends splay out like a stool, and the neck stands nearly straight up, so it doesn't tip
  for (const [off, side] of [[-0.85, 1], [-0.85, -1], [0.85, 1], [0.85, -1]] as const) {
    k.into(body, off, [off < 0 ? 0.3 : -0.3, -1, side * 0.3], "curly", 2.2, 0.3);
  }
  const neck = k.into(body, -0.75, [0.15, 1, 0], "curly", 2.2, 0.35);
  const head = k.topWith(neck);
  k.into(head, 0.32, [0, 1, 0.1], "curly", 0.45, 0.12);
  k.into(head, -0.32, [0, 1, -0.1], "curly", 0.45, 0.12);
  k.into(head, 0.38, [1, 0.15, 0], "stick", 0.28, 0.1);
  k.into(head, -0.38, [1, 0.15, 0], "stick", 0.28, 0.1);
  k.into(body, 0.95, [-1, -0.4, 0], "curly", 1.0);
  return k.done();
}

function car() {
  const k = new Kit();
  const body = k.body();
  for (const [off, side] of [[-0.6, 1], [-0.6, -1], [0.6, 1], [0.6, -1]] as const) {
    const axle = k.into(body, off, [0, -0.15, side], "curly", 1.5, 0.25);
    k.wheel(axle, 0.5);
  }
  const seat = k.into(body, 0, [0, 1, 0], "stick", 0.9, 0.22);
  const driver = k.topWith(seat);
  k.into(driver, 0.3, [1, 0.25, 0], "stick", 0.28, 0.1);
  k.into(driver, -0.3, [1, 0.25, 0], "stick", 0.28, 0.1);
  k.into(body, -0.95, [1, 0.25, 0], "twisty", 0.8);
  return k.done();
}

function starter() {
  const k = new Kit();
  k.body();
  return k.done();
}

export const TEMPLATES: { id: string; name: string; make: () => Build }[] = [
  { id: "dog", name: "Dog", make: dog },
  { id: "giraffe", name: "Giraffe", make: giraffe },
  { id: "car", name: "Car", make: car },
];

export const starterBuild = starter;
