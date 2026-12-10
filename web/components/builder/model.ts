/*
 * Snack Builder: the build itself, as plain data, and every rule for changing it.
 *
 * Everything is in world space (units are roughly centimetres). A piece that is stuck
 * into another piece remembers its host (`parent`), the spot it went in (`pin`), the
 * direction that pushes it deeper (`axis`) and how far in it is (`slide`). Moving a piece
 * moves everything stuck onto it, so the build behaves like the real thing.
 */

import * as THREE from "three";

export type Kind = "bamba" | "twisty" | "stick" | "curly" | "ring";
export type Rod = "twisty" | "stick" | "curly";
export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];

export type Piece = {
  id: string;
  kind: Kind;
  p: V3;
  q: Q4;
  /** Rods only: length along their local +Y, from the end that goes in first. */
  len: number;
  /** 0-999. Picks the Bamba's shape and a rod's twist, so pieces aren't clones. */
  seed: number;
  parent?: string;
  pin?: V3;
  axis?: V3;
  slide?: number;
};
/** A snapped-off bit waiting in the tray. */
export type Spare = { id: string; kind: Rod; len: number };
export type Build = { pieces: Piece[]; spares: Spare[]; seq: number };
export type Item = { kind: Kind; len?: number; spareId?: string };
/** Where a tap landed: on the plate or on a piece, with the surface normal there. */
export type Hit = { target: string; point: V3; normal: V3 };
export type Fail = { error: string };

export const PLATE = "plate";
export const BAMBA_R = 0.42;
export const BAMBA_LEN = 1.5;
/*
 * Real sizes. A Bamba is about 3.2 cm long, so that sets the scale for everything else.
 * The real Bissli shapes: "twisty" is Grill / BBQ (fusilli spirals, up to 2.7 cm), "curly"
 * is Falafel (thin sticks, about 2.6 cm, the classic thing to push into a Bamba), "stick" is Smokey (a
 * short, smooth, thin-walled tube, about 1.7 cm) and "ring" is Onion: a short, thin-walled,
 * slightly barrel-shaped ring, about 1.5 cm across and 1.2 cm tall, with a 2.4 mm wall.
 */
const PER_CM = (BAMBA_LEN + 2 * BAMBA_R) / 3.2;
const cm = (n: number) => n * PER_CM;
/** A length in the scene, in real centimetres (for showing people). */
export const toCm = (len: number) => len / PER_CM;

export const RING = { outer: cm(0.74), inner: cm(0.5), h: cm(1.2) };
/* An Onion ring on a Bamba sits with its rim pressed in a little, the rest standing out. */
const RING_IN = { at: 0.14 - RING.h / 2, min: 0.05 - RING.h / 2, max: 0.36 - RING.h / 2 };
export const ROD: Record<Rod, { len: number; r: number }> = {
  twisty: { len: cm(2.6), r: cm(0.46) },
  stick: { len: cm(1.7), r: cm(0.47) },
  curly: { len: cm(2.25), r: cm(0.19) },
};
export const NAMES: Record<Kind, string> = {
  bamba: "Bamba",
  twisty: "Bissli Grill",
  stick: "Bissli Smokey",
  curly: "Bissli Falafel",
  ring: "Bissli Onion ring",
};

export const emptyBuild = (): Build => ({ pieces: [], spares: [], seq: 0 });
export const isRod = (k: Kind): k is Rod => k === "twisty" || k === "stick" || k === "curly";
export const isFail = (x: unknown): x is Fail => !!x && typeof x === "object" && "error" in x;

const Y = new THREE.Vector3(0, 1, 0);
const UP = Y;
const X = new THREE.Vector3(1, 0, 0);
export const vec = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
export const quat = (a: Q4) => new THREE.Quaternion(a[0], a[1], a[2], a[3]).normalize();
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
export const arr = (v: THREE.Vector3): V3 => [r3(v.x), r3(v.y), r3(v.z)];
const qarr = (q: THREE.Quaternion): Q4 => [r4(q.x), r4(q.y), r4(q.z), r4(q.w)];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ONE = new THREE.Vector3(1, 1, 1);

/*
 * Real Bissli are never quite straight. Each piece gets its own gentle bend from its seed:
 * how much (a few are nearly straight) and which way. The bend is a parabola, so a snapped
 * piece is still the same curve, just tilted. Falafel bends most and also wiggles a little.
 */
const BEND: Record<Rod, number> = { curly: 0.26, twisty: 0.13, stick: 0.08 };
export function rodCenter(kind: Kind, y: number, seed: number): [number, number] {
  if (!isRod(kind)) return [0, 0];
  const k = BEND[kind] * [0.08, 0.4, 0.65, 0.85, 1][(seed * 7) % 5];
  const dir = (((seed * 13) % 8) / 8) * Math.PI * 2;
  const off = (k * y * y) / 2 + (kind === "curly" ? 0.014 * Math.sin(y * 4.1 + (seed % 3)) * Math.min(1, y) : 0);
  return [Math.cos(dir) * off, Math.sin(dir) * off];
}

const rodLocal = (p: Piece, t: number) => {
  const [x, z] = rodCenter(p.kind, t, p.seed);
  return new THREE.Vector3(x, t, z);
};

/** The point `t` along a Bissli's (curved) middle, in the world. */
export function rodPoint(p: Piece, t: number) {
  return vec(p.p).add(rodLocal(p, t).applyQuaternion(quat(p.q)));
}

/** The Bissli's own turn at `t`: its local Y points along the curve there. */
export function rodFrame(p: Piece, t: number) {
  const dir = rodLocal(p, t + 0.01).sub(rodLocal(p, t - 0.01)).normalize();
  return quat(p.q).multiply(new THREE.Quaternion().setFromUnitVectors(Y, dir));
}

export function rodEnds(p: Piece) {
  const base = vec(p.p);
  const d = Y.clone().applyQuaternion(quat(p.q));
  const tip = rodPoint(p, p.len);
  const tipDir = Y.clone().applyQuaternion(rodFrame(p, p.len));
  return { base, tip, d, tipDir };
}

const find = (b: Build, id: string) => b.pieces.find((p) => p.id === id);

/** What the depth slider does for this piece, or null if it isn't stuck into anything. */
export function slideRange(b: Build, p: Piece): { min: number; max: number; label: string } | null {
  if (!p.parent || p.slide === undefined) return null;
  const host = find(b, p.parent);
  if (!host) return null;
  if (isRod(p.kind)) return { min: 0.08, max: Math.max(0.12, Math.min(p.len - 0.25, BAMBA_R * 2.3)), label: "How deep" };
  if (p.kind === "bamba") {
    const room = host.len - (host.parent ? host.slide ?? 0 : 0) - 0.3;
    return { min: 0.08, max: Math.max(0.12, Math.min(2.2, room)), label: "How deep" };
  }
  if (isRod(host.kind)) {
    const lo = (host.parent ? host.slide ?? 0 : 0) + 0.2;
    return { min: lo, max: Math.max(lo + 0.01, host.len - 0.15), label: "Slide along" };
  }
  return { min: RING_IN.min, max: RING_IN.max, label: "How deep" };
}

/** A Bamba sitting on the end of a stick: the stick goes into its side, long axis level. */
function bambaFacing(out: THREE.Vector3) {
  const long = new THREE.Vector3().crossVectors(out, UP);
  if (long.lengthSq() < 0.04) long.crossVectors(out, X);
  long.normalize();
  const z = out.clone().normalize();
  const x = new THREE.Vector3().crossVectors(long, z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, long, z));
}

function onPlate(id: string, item: Item, P: THREE.Vector3, len: number, seed: number): Piece {
  const yaw = new THREE.Quaternion().setFromAxisAngle(Y, (seed / 1000) * Math.PI * 2);
  if (item.kind === "bamba") {
    const lie = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2));
    return { id, kind: "bamba", len: 0, seed, p: arr(P.clone().setY(P.y + BAMBA_R * 0.97)), q: qarr(yaw.multiply(lie)) };
  }
  if (item.kind === "ring") return { id, kind: "ring", len: 0, seed, p: arr(P.clone().setY(P.y + RING.h / 2)), q: qarr(yaw) };
  const q = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2));
  const dir = Y.clone().applyQuaternion(q);
  const p = P.clone().addScaledVector(dir, -len / 2);
  p.y = P.y + ROD[item.kind as Rod].r * 0.9;
  return { id, kind: item.kind, len, seed, p: arr(p), q: qarr(q) };
}

/** Work out the new piece for a tap. Doesn't change the build. */
export function place(b: Build, item: Item, hit: Hit, seed: number): Piece | Fail {
  const id = `p${b.seq + 1}`;
  const P = vec(hit.point);
  const N = vec(hit.normal).normalize();
  const len = isRod(item.kind) ? item.len ?? ROD[item.kind].len : 0;
  if (hit.target === PLATE) return onPlate(id, item, P, len, seed);

  const host = find(b, hit.target);
  if (!host) return { error: "Missed. Try again!" };
  const twist = new THREE.Quaternion().setFromAxisAngle(Y, (seed / 1000) * Math.PI * 2);

  if (host.kind === "bamba") {
    if (item.kind === "bamba") return { error: "Bamba doesn't stick to Bamba. Push a Bissli in first, then put the Bamba on its end." };
    if (isRod(item.kind)) {
      const depth = clamp(len * 0.2, 0.18, 0.45);
      const q = new THREE.Quaternion().setFromUnitVectors(Y, N).multiply(twist);
      const p = P.clone().addScaledVector(N, -depth);
      return { id, kind: item.kind, len, seed, p: arr(p), q: qarr(q), parent: host.id, pin: arr(P), axis: arr(N.clone().negate()), slide: depth };
    }
    // a ring pressed into the side by its rim, like an eye or a horn
    const slide = RING_IN.at;
    const q = new THREE.Quaternion().setFromUnitVectors(Y, N).multiply(twist);
    const p = P.clone().addScaledVector(N, -slide);
    return { id, kind: "ring", len: 0, seed, p: arr(p), q: qarr(q), parent: host.id, pin: arr(P), axis: arr(N.clone().negate()), slide };
  }

  if (isRod(host.kind)) {
    const { base, tip, d, tipDir } = rodEnds(host);
    if (item.kind === "bamba") {
      const taken = (end: THREE.Vector3) =>
        b.pieces.some((c) => c.parent === host.id && c.kind === "bamba" && c.pin && vec(c.pin).distanceTo(end) < 0.05);
      const tipFree = !taken(tip);
      const baseFree = !host.parent && !taken(base);
      let useTip = P.distanceTo(tip) <= P.distanceTo(base);
      if (useTip && !tipFree) useTip = false;
      if (!useTip && !baseFree) {
        if (!tipFree) return { error: "Both ends of this Bissli already have a Bamba." };
        useTip = true;
      }
      const end = useTip ? tip : base;
      const out = useTip ? tipDir.clone() : d.clone().negate();
      const slide = BAMBA_R * 0.45;
      const p = end.clone().addScaledVector(out, BAMBA_R - slide);
      return { id, kind: "bamba", len: 0, seed, p: arr(p), q: qarr(bambaFacing(out)), parent: host.id, pin: arr(end), axis: arr(out.clone().negate()), slide };
    }
    if (item.kind === "ring") {
      const lo = (host.parent ? host.slide ?? 0 : 0) + 0.2;
      const along = clamp(P.clone().sub(base).dot(d), lo, Math.max(lo, host.len - 0.15));
      const p = rodPoint(host, along);
      const q = rodFrame(host, along).multiply(twist);
      return { id, kind: "ring", len: 0, seed, p: arr(p), q: qarr(q), parent: host.id, pin: arr(base), axis: arr(d), slide: r3(along) };
    }
    return { error: "Bissli doesn't go into Bissli. Stick it into a Bamba!" };
  }
  return { error: "Rings are for decorating. Stick things into a Bamba!" };
}

export function addPiece(b: Build, piece: Piece, item: Item): Build {
  return {
    pieces: [...b.pieces, piece],
    spares: item.spareId ? b.spares.filter((s) => s.id !== item.spareId) : b.spares,
    seq: b.seq + 1,
  };
}

/** A piece plus everything stuck onto it, all the way down. */
export function subtree(b: Build, id: string) {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of b.pieces) {
      if (p.parent && ids.has(p.parent) && !ids.has(p.id)) {
        ids.add(p.id);
        grew = true;
      }
    }
  }
  return ids;
}

function moveAll(pieces: Piece[], ids: Set<string>, m: THREE.Matrix4, keepPinOf?: string): Piece[] {
  const rot = new THREE.Quaternion().setFromRotationMatrix(m);
  return pieces.map((p) => {
    if (!ids.has(p.id)) return p;
    const next: Piece = { ...p, p: arr(vec(p.p).applyMatrix4(m)), q: qarr(rot.clone().multiply(quat(p.q)).normalize()) };
    if (p.pin && p.id !== keepPinOf) next.pin = arr(vec(p.pin).applyMatrix4(m));
    if (p.axis) next.axis = arr(vec(p.axis).applyQuaternion(rot).normalize());
    return next;
  });
}

export function setSlide(b: Build, id: string, value: number): Build {
  const p = find(b, id);
  const range = p && slideRange(b, p);
  if (!p || !range || p.slide === undefined || !p.axis) return b;
  const v = r3(clamp(value, range.min, range.max));
  let m = new THREE.Matrix4().makeTranslation(vec(p.axis).multiplyScalar(v - p.slide));
  // a ring on a bent Bissli follows the bend as it slides
  const host = p.parent ? find(b, p.parent) : undefined;
  if (p.kind === "ring" && host && isRod(host.kind)) {
    const spin = rodFrame(host, p.slide).invert().multiply(quat(p.q));
    const from = new THREE.Matrix4().compose(vec(p.p), quat(p.q), ONE);
    m = new THREE.Matrix4().compose(rodPoint(host, v), rodFrame(host, v).multiply(spin), ONE).multiply(from.invert());
  }
  const pieces = moveAll(b.pieces, subtree(b, id), m, id).map((x) => (x.id === id ? { ...x, slide: v } : x));
  return { ...b, pieces };
}

function pivotOf(p: Piece) {
  if (p.pin && p.kind !== "ring") return vec(p.pin);
  if (isRod(p.kind)) {
    const { base, tip } = rodEnds(p);
    return base.add(tip).multiplyScalar(0.5);
  }
  return vec(p.p);
}

function turnAround(b: Build, id: string, axis: THREE.Vector3, angle: number): Build {
  const p = find(b, id);
  if (!p) return b;
  const pivot = pivotOf(p);
  const m = new THREE.Matrix4()
    .makeTranslation(pivot.x, pivot.y, pivot.z)
    .multiply(new THREE.Matrix4().makeRotationAxis(axis.clone().normalize(), angle))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  return { ...b, pieces: moveAll(b.pieces, subtree(b, id), m) };
}

/** Turn a piece around the stick it's on (or upright, if it's loose on the plate). */
export function spin(b: Build, id: string, angle: number): Build {
  const p = find(b, id);
  if (!p) return b;
  return turnAround(b, id, p.axis && p.parent ? vec(p.axis) : Y.clone(), angle);
}

/** Lean a stuck-in piece left or right as seen from the camera. */
export function tilt(b: Build, id: string, viewDir: V3, angle: number): Build {
  return turnAround(b, id, vec(viewDir), angle);
}

export function remove(b: Build, id: string): Build {
  const ids = subtree(b, id);
  return { ...b, pieces: b.pieces.filter((p) => !ids.has(p.id)) };
}

/** Lowest point of the pieces' skin, so things can rest on the plate. */
export function lowest(pieces: Piece[]) {
  let min = Infinity;
  for (const x of samples(pieces)) min = Math.min(min, x.at.y - x.r);
  return min;
}

/** Break a rod where it was tapped. The loose end goes to the tray, or falls with whatever is on it. */
export function snap(b: Build, id: string, point: V3): { build: Build; at: V3; spare: boolean } | Fail {
  const s = find(b, id);
  if (!s || !isRod(s.kind)) return { error: "Only Bissli can be snapped." };
  const { base, d } = rodEnds(s);
  const lo = (s.parent ? s.slide ?? 0 : 0) + 0.3;
  const hi = s.len - 0.3;
  if (hi <= lo) return { error: "That bit is too short to snap again." };
  const t = clamp(vec(point).sub(base).dot(d), lo, hi);
  const newId = `p${b.seq + 1}`;
  const along = (c: Piece) =>
    c.kind === "bamba" ? (c.pin && vec(c.pin).distanceTo(base) < 0.05 ? 0 : s.len) : c.slide ?? 0;
  const moving = new Set(b.pieces.filter((c) => c.parent === s.id && along(c) > t).map((c) => c.id));
  const at = rodPoint(s, t);
  let pieces = b.pieces.map((p) => (p.id === s.id ? { ...p, len: r3(t) } : p));
  const spareLen = r3(s.len - t);

  if (!moving.size) {
    return { build: { pieces, spares: [...b.spares, { id: newId, kind: s.kind, len: spareLen }], seq: b.seq + 1 }, at: arr(at), spare: true };
  }
  pieces = pieces.map((c) =>
    moving.has(c.id)
      ? { ...c, parent: newId, ...(c.kind === "ring" ? { pin: arr(at), slide: r3((c.slide ?? 0) - t) } : {}) }
      : c,
  );
  pieces.push({ id: newId, kind: s.kind, p: arr(at), q: qarr(rodFrame(s, t)), len: spareLen, seed: s.seed });
  const next: Build = { pieces, spares: b.spares, seq: b.seq + 1 };
  const ids = subtree(next, newId);
  const drop = lowest(pieces.filter((p) => ids.has(p.id)));
  next.pieces = moveAll(pieces, ids, new THREE.Matrix4().makeTranslation(0, -drop, 0));
  return { build: next, at: arr(at), spare: false };
}

function detach(p: Piece): Piece {
  const { parent: _parent, pin: _pin, axis: _axis, slide: _slide, ...rest } = p;
  void _parent;
  void _pin;
  void _axis;
  void _slide;
  return rest;
}

/**
 * Pick a piece up (with everything stuck on it) and put it down where the pointer is:
 * into a Bamba, onto a Bissli's end, or on the plate. `grab` is where it was picked up,
 * so a big build slides along under the finger instead of jumping.
 */
export function moveTo(b: Build, id: string, hit: Hit, grab: V3): Build | Fail {
  const x = find(b, id);
  if (!x) return { error: "Missed. Try again!" };
  const ids = subtree(b, id);
  if (hit.target !== PLATE && ids.has(hit.target)) return { error: "It can't go into itself!" };
  const rest: Build = { ...b, pieces: b.pieces.filter((p) => !ids.has(p.id)) };

  if (hit.target === PLATE && ids.size > 1) {
    const delta = vec(hit.point).sub(vec(grab));
    delta.y = 0;
    let pieces = moveAll(b.pieces, ids, new THREE.Matrix4().makeTranslation(delta.x, 0, delta.z));
    pieces = pieces.map((p) => (p.id === id ? detach(p) : p));
    const drop = lowest(pieces.filter((p) => ids.has(p.id)));
    return { ...b, pieces: moveAll(pieces, ids, new THREE.Matrix4().makeTranslation(0, -drop, 0)) };
  }

  const np = place(rest, { kind: x.kind, len: x.len }, hit, x.seed);
  if (isFail(np)) return np;
  const from = new THREE.Matrix4().compose(vec(x.p), quat(x.q), ONE);
  const to = new THREE.Matrix4().compose(vec(np.p), quat(np.q), ONE);
  const m = to.multiply(from.invert());
  const placed: Piece = { ...np, id, seed: x.seed };
  return { ...b, pieces: moveAll(b.pieces, ids, m).map((p) => (p.id === id ? placed : p)) };
}

/** Sit the whole build on the plate, centred. */
export function settle(b: Build): Build {
  if (!b.pieces.length) return b;
  const min = lowest(b.pieces);
  let cx = 0;
  let cz = 0;
  for (const p of b.pieces) {
    cx += p.p[0];
    cz += p.p[2];
  }
  cx /= b.pieces.length;
  cz /= b.pieces.length;
  const m = new THREE.Matrix4().makeTranslation(-cx, -min, -cz);
  return { ...b, pieces: moveAll(b.pieces, new Set(b.pieces.map((p) => p.id)), m) };
}

/* ── Saving and sharing ─────────────────────────────────────────────── */

const KINDS: Kind[] = ["bamba", "twisty", "stick", "curly", "ring"];
const MAX_PIECES = 400;

type Packed = { v: 1; p: number[][]; s: number[][] };

/** Pieces with every parent listed before the pieces stuck into it. */
function parentsFirst(pieces: Piece[]) {
  const ids = new Set(pieces.map((p) => p.id));
  const kids = new Map<string, Piece[]>();
  const roots: Piece[] = [];
  for (const p of pieces) {
    if (p.parent && ids.has(p.parent) && p.parent !== p.id) kids.set(p.parent, [...(kids.get(p.parent) ?? []), p]);
    else roots.push(p);
  }
  const out: Piece[] = [];
  const seen = new Set<string>();
  const visit = (p: Piece) => {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    out.push(p);
    for (const k of kids.get(p.id) ?? []) visit(k);
  };
  roots.forEach(visit);
  // anything caught in a loop (shouldn't happen) goes in loose, at the end
  for (const p of pieces) if (!seen.has(p.id)) out.push({ ...p, parent: undefined });
  return out;
}

export function toPacked(b: Build): Packed {
  const pieces = parentsFirst(b.pieces);
  const idx = new Map(pieces.map((p, i) => [p.id, i]));
  return {
    v: 1,
    p: pieces.map((p, i) => {
      const row = [KINDS.indexOf(p.kind), ...p.p, ...p.q, p.len, p.seed];
      if (p.parent && (idx.get(p.parent) ?? i) < i && p.pin && p.axis && p.slide !== undefined) row.push(idx.get(p.parent)!, ...p.pin, ...p.axis, p.slide);
      return row;
    }),
    s: b.spares.map((s) => [KINDS.indexOf(s.kind), s.len]),
  };
}

export function fromPacked(raw: unknown): Build | null {
  if (!raw || typeof raw !== "object") return null;
  const { p, s } = raw as Partial<Packed>;
  if (!Array.isArray(p) || p.length > MAX_PIECES) return null;
  const ok = (row: unknown): row is number[] => Array.isArray(row) && row.every((n) => typeof n === "number" && Number.isFinite(n));
  const pieces: Piece[] = [];
  for (const [i, row] of p.entries()) {
    if (!ok(row) || (row.length !== 10 && row.length !== 18)) return null;
    const kind = KINDS[row[0]];
    if (!kind) return null;
    const piece: Piece = {
      id: `p${i + 1}`,
      kind,
      p: [row[1], row[2], row[3]],
      q: [row[4], row[5], row[6], row[7]],
      len: isRod(kind) ? clamp(row[8], 0.2, 6) : 0,
      seed: Math.abs(Math.round(row[9])) % 1000,
    };
    if (row.length === 18) {
      const parent = row[10];
      if (!Number.isInteger(parent) || parent < 0 || parent >= p.length || parent === i) return null;
      piece.parent = `p${parent + 1}`;
      piece.pin = [row[11], row[12], row[13]];
      piece.axis = [row[14], row[15], row[16]];
      piece.slide = row[17];
    }
    pieces.push(piece);
  }
  // older saves could list a piece before its parent; just make sure nothing loops
  const parentOf = new Map(pieces.map((x) => [x.id, x.parent]));
  for (const x of pieces) {
    let at = x.parent;
    for (let n = 0; at; n++) {
      if (n > pieces.length) return null;
      at = parentOf.get(at);
    }
  }
  const spares: Spare[] = [];
  if (Array.isArray(s)) {
    for (const [i, row] of s.slice(0, 40).entries()) {
      if (!ok(row) || row.length !== 2) continue;
      const kind = KINDS[row[0]];
      if (kind && isRod(kind)) spares.push({ id: `s${i + 1}`, kind, len: clamp(row[1], 0.2, 6) });
    }
  }
  return { pieces, spares, seq: pieces.length + spares.length + 1 };
}

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (str: string) => {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Squeeze a build into a short string for a share link. */
export async function packForLink(b: Build): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toPacked(b)));
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
}

export async function unpackLink(str: string): Promise<Build | null> {
  try {
    const stream = new Blob([unb64url(str)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const text = await new Response(stream).text();
    if (text.length > 200_000) return null;
    return fromPacked(JSON.parse(text));
  } catch {
    return null;
  }
}

/* ── Gravity ──────────────────────────────────────────────────────────
 * Each separate thing on the plate (a piece and everything stuck to it) drops until it
 * touches the plate, then tips over until its weight sits above what it's standing on.
 * Quasi-static: no bouncing or sliding, just where it would come to rest. The pieces glide
 * there on screen, so it reads as a fall.
 */

// Bamba is mostly air; Bissli is denser and crunchier, so a Bissli weighs about as much as a Bamba
const WEIGHT: Record<Kind, number> = { bamba: 0.35, twisty: 0.45, stick: 0.3, curly: 0.3, ring: 0.4 };

/** Points along each piece's middle, with how far its skin reaches below them, and its share of the weight. */
function samples(pieces: Piece[]) {
  const out: { at: THREE.Vector3; r: number; w: number }[] = [];
  for (const p of pieces) {
    const q = quat(p.q);
    const P = vec(p.p);
    if (p.kind === "bamba") {
      const ax = Y.clone().applyQuaternion(q);
      for (let i = 0; i <= 6; i++) {
        const t = (i / 6 - 0.5) * BAMBA_LEN;
        out.push({ at: P.clone().addScaledVector(ax, t), r: BAMBA_R * 0.97, w: WEIGHT.bamba / 7 });
      }
    } else if (p.kind === "ring") {
      const ax = Y.clone().applyQuaternion(q);
      const u = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const v = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rim = u.clone().multiplyScalar(Math.cos(a) * RING.outer).addScaledVector(v, Math.sin(a) * RING.outer);
        for (const h of [-RING.h / 2, RING.h / 2]) out.push({ at: P.clone().add(rim).addScaledVector(ax, h), r: 0.02, w: WEIGHT.ring / 24 });
      }
    } else {
      // a Bissli is a tube: below any point on it, the skin reaches down by r, less when it stands upright
      const n = Math.max(3, Math.ceil(p.len / 0.25));
      const R = ROD[p.kind as Rod].r;
      for (let i = 0; i <= n; i++) {
        const t = (p.len * i) / n;
        const dy = Y.clone().applyQuaternion(rodFrame(p, t)).y;
        out.push({ at: rodPoint(p, t), r: R * Math.sqrt(Math.max(0, 1 - dy * dy)), w: WEIGHT[p.kind] / (n + 1) });
      }
    }
  }
  return out;
}

/** 2D convex hull (x, z) of the points touching the plate. */
function hull(pts: THREE.Vector2[]) {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (s.length < 3) return s;
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: THREE.Vector2[] = [];
  const hi: THREE.Vector2[] = [];
  for (const p of s) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (const p of [...s].reverse()) {
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
    hi.push(p);
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

/** Nearest point to `c` on the hull, and whether `c` is inside it (with a little grip at the edges). */
function support(h: THREE.Vector2[], c: THREE.Vector2) {
  const grip = 0.02;
  let best = h[0].clone();
  let bestD = best.distanceTo(c);
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const ab = b.clone().sub(a);
    const t = ab.lengthSq() ? clamp(c.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1) : 0;
    const q = a.clone().addScaledVector(ab, t);
    const d = q.distanceTo(c);
    if (d < bestD) {
      best = q;
      bestD = d;
    }
  }
  let inside = false;
  if (h.length >= 3) {
    inside = true;
    for (let i = 0; i < h.length; i++) {
      const a = h[i];
      const b = h[(i + 1) % h.length];
      if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) inside = false;
    }
  }
  return { at: best, stable: inside || bestD < grip };
}

/** Let one separate thing fall: drop it onto the plate, then tip it until it stands. */
function fall(pieces: Piece[], ids: Set<string>): Piece[] {
  const all = new Set(ids);
  const mine = () => pieces.filter((p) => all.has(p.id));
  const drop = () => {
    const s = samples(mine());
    const min = Math.min(...s.map((x) => x.at.y - x.r));
    pieces = moveAll(pieces, all, new THREE.Matrix4().makeTranslation(0, -min, 0));
  };
  drop();
  const step = (2.5 * Math.PI) / 180;
  for (let i = 0; i < 160; i++) {
    const s = samples(mine());
    const c = new THREE.Vector3();
    let w = 0;
    for (const x of s) {
      c.addScaledVector(x.at, x.w);
      w += x.w;
    }
    c.divideScalar(w);
    const touching = s.filter((x) => x.at.y - x.r < 0.03).map((x) => new THREE.Vector2(x.at.x, x.at.z));
    const { at, stable } = support(hull(touching), new THREE.Vector2(c.x, c.z));
    if (stable) break;
    // tip over the edge nearest the weight: the pivot stays on the plate, the weight goes down and out
    const out = new THREE.Vector3(c.x - at.x, 0, c.z - at.y).normalize();
    const axis = new THREE.Vector3().crossVectors(Y, out).normalize();
    const pivot = new THREE.Vector3(at.x, 0, at.y);
    const turn = (a: number) =>
      new THREE.Matrix4()
        .makeTranslation(pivot.x, pivot.y, pivot.z)
        .multiply(new THREE.Matrix4().makeRotationAxis(axis, a))
        .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    const lowAfter = (a: number) => {
      const m = turn(a);
      return Math.min(...s.map((x) => x.at.clone().applyMatrix4(m).y - x.r));
    };
    // roll over the edge until the next point just touches the plate (never through it)
    let a = step;
    if (lowAfter(a) < -0.002) {
      let lo = 0;
      let hi = step;
      for (let k = 0; k < 10; k++) {
        const mid = (lo + hi) / 2;
        if (lowAfter(mid) < -0.002) hi = mid;
        else lo = mid;
      }
      a = lo;
    }
    if (a < 1e-4) break; // wedged: nowhere left to roll
    pieces = moveAll(pieces, all, turn(a));
    drop();
  }
  return pieces;
}

/**
 * An Onion ring is hollow, so on a Bissli it hangs: it drops until the top of its hole rests
 * on the Bissli, instead of floating around it as if the hole were filled. Worked out from
 * where the ring would sit centred, so doing it again changes nothing.
 */
function hangRings(b: Build): Piece[] {
  let pieces = b.pieces;
  for (const ring of b.pieces) {
    const host = ring.kind === "ring" && ring.parent && ring.slide !== undefined ? find(b, ring.parent) : undefined;
    if (!host || !isRod(host.kind)) continue;
    const along = Y.clone().applyQuaternion(rodFrame(host, ring.slide!));
    // straight down, but square to the Bissli; on an upright Bissli there's nothing to hang from
    const down = new THREE.Vector3(0, -1, 0).addScaledVector(along, along.y);
    if (down.length() < 0.25) continue;
    down.normalize();
    const gap = Math.max(0, RING.inner - ROD[host.kind].r);
    const target = rodPoint(host, ring.slide!).addScaledVector(down, gap);
    const shift = target.sub(vec(ring.p));
    if (shift.lengthSq() < 1e-8) continue;
    const ids = subtree(b, ring.id);
    pieces = moveAll(pieces, ids, new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z), ring.id);
  }
  return pieces;
}

/** Everything on the plate comes to rest. Pieces not stuck to anything fall on their own. */
export function gravity(b: Build): Build {
  if (!b.pieces.length) return b;
  let pieces = hangRings(b);
  for (const root of b.pieces.filter((p) => !p.parent || !find(b, p.parent))) {
    pieces = fall(pieces, subtree(b, root.id));
  }
  return { ...b, pieces };
}
