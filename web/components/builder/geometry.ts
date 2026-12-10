/*
 * The snacks, modelled in code (no model files), from photos of the real thing.
 * Each shape is built once and cached.
 *
 * Every snack is a "sweep": rings of vertices along a centre line, the radius shaped per
 * angle and per height, then roughened with 3D noise. Grooves and dips are darkened with
 * vertex colours; the surface grain comes from painted maps (see snackTextures.ts).
 *
 * Bamba:   a puffed cylinder, mostly straight, domed ends, a fatter end or a slight waist.
 * Grill:   fusilli: two thin blades twisted round a thin core, with gaps between turns.
 * Falafel: a long thin strand, gently curved, ridged from the extruder, very crumbly.
 * Smokey:  a short, smooth tube, open at both ends.
 * Onion:   a short, thin-walled barrel of a ring with fine grooves, fits a little finger.
 * Every Bissli is bent a little, each its own way (see rodCenter in model.ts).
 */

import * as THREE from "three";
import { rng } from "../three/textures";
import { BAMBA_LEN, BAMBA_R, RING, ROD, isRod, rodCenter, type Kind, type Rod } from "./model";
import { snackMaps } from "./snackTextures";

const geos = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = geos.get(key);
  if (!g) {
    g = make();
    geos.set(key, g);
  }
  return g;
};

/* ── Noise (improved Perlin, seeded) ───────────────────────────────── */

type Noise = (x: number, y: number, z: number, octaves?: number) => number;

function makeNoise(seed: number): Noise {
  const r = rng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + t * (b - a);
  const grad = (h: number, x: number, y: number, z: number) => {
    const k = h & 15;
    const u = k < 8 ? x : y;
    const v = k < 4 ? y : k === 12 || k === 14 ? x : z;
    return ((k & 1) === 0 ? u : -u) + ((k & 2) === 0 ? v : -v);
  };
  const noise = (x: number, y: number, z: number) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = perm[X] + Y;
    const AA = perm[A] + Z;
    const AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y;
    const BA = perm[B] + Z;
    const BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u), lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(
        lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
        lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u),
        v,
      ),
      w,
    );
  };
  return (x, y, z, octaves = 4) => {
    let sum = 0;
    let amp = 1;
    let f = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise(x * f, y * f, z * f);
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return (sum / norm) * 1.6;
  };
}

/* ── Sweep: rings of vertices along a centre line ──────────────────── */

/** One ring: its height, a radius scale, whether it's inside a hole, and whether it's on a rounded end. */
type Row = { y: number; s: number; hole?: boolean; cap?: boolean };

type Sweep = {
  rows: Row[];
  radial: number;
  /** Texture tile size, in world units, so the grain is the same size everywhere. */
  tile: number;
  center: (y: number) => [number, number];
  /** Radius at this ring and angle, and how much darker this spot is (0..1). */
  radius: (row: Row, phi: number) => { r: number; shade: number };
  squash?: [number, number];
  /** Turn the texture round as it goes up, so it follows a twisted shape (radians per unit). */
  twist?: number;
  /** Bend the finished shape (before lighting normals are worked out). */
  warp?: (p: THREE.Vector3) => void;
};

function sweep({ rows, radial, tile, center, radius, squash = [1, 1], twist = 0, warp }: Sweep) {
  const cols = radial + 1;
  const pos: number[] = [];
  const flat: number[] = [];
  const col: number[] = [];
  const alongs: number[] = [];
  let along = 0;
  const v = new THREE.Vector3();
  rows.forEach((row, i) => {
    if (i) along += Math.abs(row.y - rows[i - 1].y) + Math.abs(row.s - rows[i - 1].s) * 0.2;
    alongs.push(along);
    const [cx, cz] = center(row.y);
    for (let j = 0; j < cols; j++) {
      // the last column repeats the first exactly, so the seam can't open
      const phi = ((j % radial) / radial) * Math.PI * 2;
      const { r, shade } = radius(row, phi);
      const lx = Math.cos(phi) * r * squash[0];
      const lz = Math.sin(phi) * r * squash[1];
      v.set(cx + lx, row.y, cz + lz);
      warp?.(v);
      pos.push(v.x, v.y, v.z);
      flat.push(lx / tile, lz / tile);
      const c = 1 - shade;
      col.push(c, c, c);
    }
  });
  const grid = (link: (i: number) => boolean, rowCount: number) => {
    const index: number[] = [];
    for (let i = 0; i < rowCount - 1; i++) {
      if (!link(i + 1)) continue;
      for (let j = 0; j < radial; j++) {
        const a = i * cols + j;
        const b = a + cols;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return index;
  };

  // smooth lighting normals from the unbroken grid
  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  tmp.setIndex(grid(() => true, rows.length));
  tmp.computeVertexNormals();
  const nor = tmp.attributes.normal.array;

  // Texture: wrapped round the sides, but projected flat onto the rounded ends, where
  // wrapping would pinch it into streaks. Where the two meet, the ring is doubled.
  const out: { src: number; planar: boolean; link: boolean }[] = [];
  rows.forEach((row, i) => {
    const planar = !!row.cap;
    if (i > 0 && !!rows[i - 1].cap !== planar) out.push({ src: i - 1, planar, link: false });
    out.push({ src: i, planar, link: i > 0 });
  });
  const P: number[] = [];
  const N: number[] = [];
  const C: number[] = [];
  const U: number[] = [];
  for (const o of out) {
    for (let j = 0; j < cols; j++) {
      const k = o.src * cols + j;
      P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
      N.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
      C.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]);
      if (o.planar) U.push(flat[k * 2], flat[k * 2 + 1]);
      // shifting u by a whole turn's worth keeps the seam closed (the texture repeats)
      else U.push(j / radial + (twist * rows[o.src].y) / (Math.PI * 2), alongs[o.src] / tile);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(grid((i) => out[i].link, out.length));
  tmp.dispose();
  return g;
}

/** Rings from y0 to y1, packed tighter over rounded ends; `s` falls to 0 at each tip. */
function capped(y0: number, y1: number, cap: number, step: number, capRows: number, power: number): Row[] {
  const rows: Row[] = [];
  const end = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(1 - t, power)), 1 / power);
  for (let k = 0; k <= capRows; k++) {
    const t = k / capRows;
    rows.push({ y: y0 + cap * (1 - Math.cos((t * Math.PI) / 2)), s: end(Math.sin((t * Math.PI) / 2)), cap: t < 0.55 });
  }
  const n = Math.max(2, Math.ceil((y1 - y0 - 2 * cap) / step));
  for (let k = 1; k < n; k++) rows.push({ y: y0 + cap + ((y1 - y0 - 2 * cap) * k) / n, s: 1 });
  for (let k = capRows; k >= 0; k--) {
    const t = k / capRows;
    rows.push({ y: y1 - cap * (1 - Math.cos((t * Math.PI) / 2)), s: end(Math.sin((t * Math.PI) / 2)), cap: t < 0.55 });
  }
  return rows;
}

/* ── Bamba ─────────────────────────────────────────────────────────── */

/** `round`: softer, domed ends (the homepage's flying Bamba); the builder keeps the blunter real-life ends. */
export function bambaGeometry(seed: number, round = false) {
  const variant = seed % 4;
  return cached(`bamba${variant}${round ? "r" : ""}`, () => {
    const r = rng(11 + variant * 31);
    const n = makeNoise(5 + variant * 17);
    const half = BAMBA_LEN / 2;
    const end = half + BAMBA_R;
    const a = r() * 10;
    // some are fatter at one end, some pinched in the middle
    const bulb = (r() - 0.5) * 0.16;
    const waist = r() > 0.5 ? 0.06 + r() * 0.05 : 0;
    const waistAt = (r() - 0.5) * 0.8;
    const Rc = 1 / (0.02 + r() * 0.09);
    return sweep({
      rows: round ? capped(-end, end, BAMBA_R * 1.3, 0.02, 22, 1.7) : capped(-end, end, BAMBA_R * 1.15, 0.02, 20, 1.95),
      radial: 96,
      tile: Math.PI * 2 * BAMBA_R,
      center: () => [0, 0],
      squash: [1.05, 0.95],
      radius: ({ y, s }, phi) => {
        const t = y / end;
        const shape = 1 + bulb * t + 0.05 * Math.sin(y * 2.2 + a) - waist * Math.exp(-(((y - waistAt) / 0.38) ** 2));
        // faint lengthwise wrinkles from the extruder
        const wrinkle = 1 - 0.022 * Math.pow(0.5 + 0.5 * Math.sin(7 * phi + 0.7 * Math.sin(y * 1.6 + a)), 4);
        const px = Math.cos(phi) * BAMBA_R;
        const pz = Math.sin(phi) * BAMBA_R;
        const lump = n(px * 2.4 + 3, y * 2.4, pz * 2.4, 3);
        const fine = n(px * 10, y * 10, pz * 10, 2);
        const rr = BAMBA_R * s * shape * wrinkle * (1 + 0.05 * lump + 0.018 * fine);
        const shade = Math.min(0.3, Math.max(0, 0.06 - 0.12 * lump - 0.05 * fine + (1 - wrinkle) * 2.5));
        return { r: rr, shade };
      },
      // most Bamba are nearly straight; a few bend a little
      warp: (p) => {
        const ang = p.y / Rc;
        p.set(Rc - (Rc - p.x) * Math.cos(ang), (Rc - p.x) * Math.sin(ang), p.z);
      },
    });
  });
}

/* ── Bissli ────────────────────────────────────────────────────────── */

/*
 * Grill: a fat core with two blades twisted round it. The blades have crisp-ish edges
 * (it's a fusilli, not a smooth screw) but the gaps between them are shallow.
 */
function grill(len: number, seed: number) {
  const R = ROD.twisty.r;
  const variant = seed % 3;
  const n = makeNoise(41 + variant * 13);
  // about two and a quarter turns along a piece
  const twist = 7.2 + variant * 0.4;
  const core = 0.52;
  const half = 0.095; // half a blade's thickness (about 1.3 mm)
  const soft = 0.045;
  return sweep({
    rows: capped(0, len, R * 0.12, 0.009, 4, 1.4),
    radial: 160,
    tile: Math.PI * 2 * R * 0.7,
    twist,
    center: (y) => rodCenter("twisty", y, seed),
    radius: ({ y, s }, phi) => {
      // how far (along the piece) this point is from the middle of the nearest blade
      const psi = phi + twist * y;
      const off = psi - Math.PI * Math.round(psi / Math.PI);
      const d = Math.abs(off) / twist;
      const px = Math.cos(phi) * R;
      const pz = Math.sin(phi) * R;
      // blades thin a little towards their edges, and the edges are ruffled
      const edgeNoise = n(px * 14, y * 14, pz * 14, 2);
      const t = half * (1 + 0.25 * edgeNoise);
      const e = Math.min(1, Math.max(0, (t + soft - d) / (2 * soft)));
      const blade = e * e * (3 - 2 * e);
      const ruffle = 1 + 0.03 * edgeNoise;
      const rough = n(px * 10, y * 10, pz * 10, 3);
      const rr = R * s * (core + (1 - core) * blade * ruffle) * (1 + 0.03 * rough);
      // the core, deep between the blades, sits in shadow
      const shade = Math.min(0.26, 0.22 * (1 - blade) + Math.max(0, -0.08 * rough));
      return { r: rr, shade };
    },
  });
}

function falafel(len: number, seed: number) {
  const R = ROD.curly.r;
  const v = seed % 3;
  const n = makeNoise(240 + v * 11);
  return sweep({
    rows: capped(0, len, R * 0.9, 0.015, 8, 2),
    radial: 40,
    tile: Math.PI * 2 * R * 2,
    center: (y) => rodCenter("curly", y, seed),
    radius: ({ y, s }, phi) => {
      const px = Math.cos(phi) * R;
      const pz = Math.sin(phi) * R;
      // ridged from the extruder die, then knobbly and crumbly
      const ridge = 0.88 + 0.12 * Math.pow(0.5 + 0.5 * Math.cos(6 * phi + 0.4 * y), 2);
      const knobs = n(px * 14, y * 8, pz * 14, 3);
      const rr = R * s * ridge * (1 + 0.1 * Math.sin(y * 3.7 + v) + 0.16 * knobs);
      return { r: rr, shade: Math.min(0.5, 0.25 * (1 - ridge) * 4 + Math.max(0, -0.18 * knobs)) };
    },
  });
}

/**
 * Rings for a hollow, thin-walled tube from y0 to y1: inside from the middle down, round the
 * bottom lip, up the outside, round the top lip, and back inside to the middle.
 */
function tubeRows(y0: number, y1: number, R: number, wall: number, step = 0.025): Row[] {
  const inS = (R - wall) / R;
  const midS = (R - wall / 2) / R;
  const lip = wall / 2;
  const mid = (y0 + y1) / 2;
  const span = (a: number, b: number, sc: number, hole: boolean): Row[] => {
    const k = Math.max(2, Math.ceil(Math.abs(b - a) / step));
    return Array.from({ length: k + 1 }, (_, i) => ({ y: a + ((b - a) * i) / k, s: sc, hole }));
  };
  return [
    ...span(mid, y0 + lip, inS, true),
    { y: y0 + lip * 0.3, s: (inS + midS) / 2 },
    { y: y0, s: midS },
    { y: y0 + lip * 0.3, s: (midS + 1) / 2 },
    ...span(y0 + lip, y1 - lip, 1, false),
    { y: y1 - lip * 0.3, s: (midS + 1) / 2 },
    { y: y1, s: midS },
    { y: y1 - lip * 0.3, s: (inS + midS) / 2 },
    ...span(y1 - lip, mid, inS, true),
  ];
}

function smokey(len: number, seed: number) {
  const R = ROD.stick.r;
  // a hollow tube with a thin wall (about 0.6 mm), so you can see right through it
  const wall = Math.min(0.06, R * 0.22);
  const n = makeNoise(140 + (seed % 3) * 5);
  return sweep({
    rows: tubeRows(0, len, R, wall),
    radial: 64,
    tile: Math.PI * 2 * R,
    center: (y) => rodCenter("stick", y, seed),
    radius: ({ y, s, hole }, phi) => {
      const px = Math.cos(phi) * R;
      const pz = Math.sin(phi) * R;
      // smooth: only a soft, uneven swell, no ribs
      const swell = n(px * 3, y * 3, pz * 3, 2);
      const rough = hole ? 0 : n(px * 12, y * 12, pz * 12, 2);
      const rr = R * s * (1 + 0.03 * swell) + R * 0.01 * rough;
      // darker inside, darkest deep in the middle
      const deep = hole ? 0.25 + 0.25 * Math.min(1, Math.min(y, len - y) / Math.max(0.2, len / 2)) : 0;
      return { r: rr, shade: hole ? deep : Math.min(0.2, Math.max(0, 0.04 - 0.08 * swell)) };
    },
  });
}

/* ── Ring ──────────────────────────────────────────────────────────── */

/*
 * Onion: a short, thin-walled ring, a little barrel-shaped (fatter in the middle), with fine
 * grooves running up the outside, a crumbly surface and a slightly uneven, oval rim.
 */
function ringGeometry(variant: number) {
  const R = RING.outer;
  const wall = RING.outer - RING.inner;
  const h = RING.h / 2;
  const n = makeNoise(77 + variant * 7);
  const oval = 0.04 + variant * 0.02;
  return sweep({
    rows: tubeRows(-h, h, R, wall, 0.02),
    radial: 96,
    tile: Math.PI * 2 * R * 0.5,
    center: () => [0, 0],
    squash: [1 + oval, 1 - oval],
    radius: ({ y, s, hole }, phi) => {
      const px = Math.cos(phi) * R;
      const pz = Math.sin(phi) * R;
      const t = y / h;
      // barrel: fatter in the middle, both walls together so the wall stays thin
      const barrel = 1 + 0.07 * (1 - t * t);
      const lump = n(px * 4, y * 4, pz * 4, 2);
      const rough = n(px * 14, y * 14, pz * 14, 2);
      // fine grooves up the outside, wobbling a little
      const groove = hole ? 1 : 1 - 0.022 * Math.pow(0.5 + 0.5 * Math.cos(30 * phi + 1.2 * lump), 3);
      const rr = R * s * barrel * groove * (1 + 0.025 * lump) + (hole ? 0 : R * 0.012 * rough);
      if (hole) return { r: rr, shade: 0.28 + 0.22 * (1 - Math.abs(t)) };
      return { r: rr, shade: Math.min(0.3, Math.max(0, (1 - groove) * 6 - 0.06 * rough)) };
    },
  });
}

function rodGeometry(kind: Rod, len: number, seed: number) {
  if (kind === "twisty") return grill(len, seed);
  if (kind === "stick") return smokey(len, seed);
  return falafel(len, seed);
}

export function geometryFor(kind: Kind, len: number, seed: number) {
  if (kind === "bamba") return bambaGeometry(seed);
  if (kind === "ring") return cached(`ring${seed % 3}`, () => ringGeometry(seed % 3));
  if (isRod(kind)) {
    const L = Math.round(len * 50) / 50;
    // the bend repeats every 120 seeds (see rodCenter), so that's all the shapes there are
    return cached(`${kind}${L}s${seed % 120}`, () => rodGeometry(kind, L, seed));
  }
  throw new Error(`unknown piece ${kind}`);
}

/** The same shape pushed out a little along its normals: drawn inside-out, it's the selection rim. */
const shells = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
export function shellFor(geo: THREE.BufferGeometry, amount = 0.03) {
  let s = shells.get(geo);
  if (!s) {
    s = geo.clone();
    const pos = s.attributes.position;
    const nor = s.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * amount, pos.getY(i) + nor.getY(i) * amount, pos.getZ(i) + nor.getZ(i) * amount);
    }
    shells.set(geo, s);
  }
  return s;
}

/* ── Materials ─────────────────────────────────────────────────────── */

/* The painted maps carry the colour; these only nudge each piece a touch warmer or paler. */
const TINTS: Record<Kind, string[]> = {
  bamba: ["#ffffff", "#fff3e2", "#fffbf2", "#f8ead2"],
  twisty: ["#ffffff", "#f6eadb"],
  stick: ["#ffffff", "#f6ebdd"],
  curly: ["#e9dcc8", "#f2e6d4"],
  ring: ["#ffffff", "#fbf1e4"],
};
const STYLE = { bamba: "bamba", twisty: "bbq", stick: "smokey", curly: "bissli", ring: "onion" } as const;
const BUMP: Record<Kind, number> = { bamba: 1.6, twisty: 1.3, stick: 0.5, curly: 1.1, ring: 1.3 };

const mats = new Map<string, THREE.Material>();

export function materialFor(kind: Kind, seed: number, look: "solid" | "ghost" = "solid") {
  const ghost = look === "ghost";
  const tints = TINTS[kind];
  const tint = tints[seed % tints.length];
  const key = `${kind}${tint}${look}`;
  let m = mats.get(key);
  if (!m) {
    const { map, bump } = snackMaps(STYLE[kind]);
    const common = {
      color: tint,
      map,
      vertexColors: true,
      roughness: 0.95,
      bumpMap: bump,
      bumpScale: BUMP[kind],
      envMapIntensity: 0.35,
      transparent: ghost,
      opacity: ghost ? 0.5 : 1,
      depthWrite: !ghost,
    };
    // Bamba is dusted with peanut powder: a soft, dry sheen at the edges
    m =
      kind === "bamba"
        ? new THREE.MeshPhysicalMaterial({ ...common, sheen: 0.3, sheenColor: new THREE.Color("#f5cf78"), sheenRoughness: 0.9 })
        : new THREE.MeshStandardMaterial(common);
    mats.set(key, m);
  }
  return m;
}
