/*
 * Surface maps for the snacks, painted on a canvas (no image files). Each comes as a
 * colour map plus a bump map, and tiles seamlessly around and along the piece.
 *
 * Bamba: golden puffed corn, dusted with pale peanut granules, tiny pores, soft foam bumps.
 * Bissli: fried wheat, crumbly grain, little blisters and spice specks; each flavour its own colour.
 */

import * as THREE from "three";
import { rng } from "../three/textures";

export type Style = "bamba" | "bissli" | "bbq" | "smokey" | "onion";

type Ctx = CanvasRenderingContext2D;

/** Draw something, repeated across the edges so the tile wraps. */
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void) {
  for (const dx of [0, -size, size]) {
    for (const dy of [0, -size, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || py + r < 0 || px - r > size || py - r > size) continue;
      draw(px, py);
    }
  }
}

function blob(ctx: Ctx, size: number, x: number, y: number, r: number, inner: string, outer: string) {
  wrapped(size, x, y, r, (px, py) => {
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function dot(ctx: Ctx, size: number, x: number, y: number, r: number, color: string) {
  wrapped(size, x, y, r, (px, py) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    // granules aren't round: a squashed, rotated blob
    ctx.ellipse(px, py, r, r * (0.55 + ((x * 13 + y * 7) % 1) * 0.45), (x + y) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  });
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

/** Fine per-pixel grain, so nothing is perfectly flat. */
function grain(ctx: Ctx, size: number, r: () => number, base: number, spread: number) {
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = base + (r() - 0.5) * spread;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function finish(c: HTMLCanvasElement, color: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bambaMaps() {
  const size = 1024;
  const r = rng(21);

  // colour: golden base, toasted and pale patches, peanut powder, little pores
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#d4952e";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const light = r() > 0.5;
    blob(ctx, size, r() * size, r() * size, 30 + r() * 110, light ? "rgba(236,186,80,0.35)" : "rgba(180,112,28,0.35)", "rgba(0,0,0,0)");
  }
  for (let i = 0; i < 900; i++) blob(ctx, size, r() * size, r() * size, 3 + r() * 9, "rgba(170,110,30,0.28)", "rgba(0,0,0,0)");
  for (let i = 0; i < 6500; i++) {
    const a = 0.3 + r() * 0.45;
    dot(ctx, size, r() * size, r() * size, 0.7 + Math.pow(r(), 2) * 2.4, `rgba(${242 - r() * 14},${208 - r() * 20},${120 - r() * 30},${a})`);
  }
  for (let i = 0; i < 5000; i++) dot(ctx, size, r() * size, r() * size, 0.6 + r() * 1.3, `rgba(140,85,20,${0.3 + r() * 0.4})`);

  // bump: foamy cells, raised granules, pits
  const [b, bx] = canvas(size);
  grain(bx, size, r, 128, 26);
  for (let i = 0; i < 3200; i++) blob(bx, size, r() * size, r() * size, 4 + r() * 12, "rgba(200,200,200,0.28)", "rgba(128,128,128,0)");
  for (let i = 0; i < 2600; i++) blob(bx, size, r() * size, r() * size, 1.5 + r() * 4.5, "rgba(20,20,20,0.75)", "rgba(110,110,110,0)");
  for (let i = 0; i < 9000; i++) dot(bx, size, r() * size, r() * size, 0.7 + r() * 2.2, `rgba(235,235,235,${0.5 + r() * 0.4})`);

  return { map: finish(c, true), bump: finish(b, false) };
}

type Look = {
  base: string;
  light: string;
  dark: string;
  /** pale crumbs: r, g, b */
  crumb: [number, number, number];
  crumbs: number;
  specks: number;
  /** extra seasoning specks, if any */
  spice?: { rgb: [number, number, number]; count: number };
  /** how rough the surface is (bump), 0..1 */
  rough: number;
};

const LOOKS: Record<Exclude<Style, "bamba">, Look> = {
  // Falafel: tan, crumbly, dark specks
  bissli: { base: "#a8823f", light: "rgba(210,165,95,0.4)", dark: "rgba(130,80,30,0.35)", crumb: [222, 185, 120], crumbs: 6500, specks: 1600, rough: 1 },
  // Grill / BBQ: orange, thickly dusted with red-brown barbecue seasoning
  bbq: {
    base: "#d27a38", light: "rgba(236,156,82,0.45)", dark: "rgba(160,72,26,0.4)", crumb: [240, 172, 104], crumbs: 6000, specks: 1300,
    spice: { rgb: [168, 48, 20], count: 1800 }, rough: 1,
  },
  // Smokey: a smooth, toasty orange-brown tube
  smokey: { base: "#b8743a", light: "rgba(214,150,84,0.35)", dark: "rgba(140,78,30,0.35)", crumb: [214, 160, 100], crumbs: 1800, specks: 700, rough: 0.35 },
  // Onion: golden tan, sandy, with pale salt grains and green parsley flecks
  onion: {
    base: "#c4843f", light: "rgba(222,164,90,0.45)", dark: "rgba(150,90,36,0.4)", crumb: [236, 198, 142], crumbs: 5000, specks: 600,
    spice: { rgb: [70, 100, 36], count: 900 }, rough: 1,
  },
};

function bissliMaps(look: Look, seed: number) {
  const size = 512;
  const r = rng(seed);

  const [c, ctx] = canvas(size);
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) blob(ctx, size, r() * size, r() * size, 14 + r() * 50, r() > 0.5 ? look.light : look.dark, "rgba(0,0,0,0)");
  // crumbly light grain
  const [cr, cg, cb] = look.crumb;
  for (let i = 0; i < look.crumbs; i++) {
    dot(ctx, size, r() * size, r() * size, 0.6 + Math.pow(r(), 2) * 2, `rgba(${cr - r() * 20},${cg - r() * 25},${cb - r() * 30},${0.4 + r() * 0.5})`);
  }
  // seasoning: dark specks, plus coloured ones on some flavours
  for (let i = 0; i < look.specks; i++) dot(ctx, size, r() * size, r() * size, 0.5 + r() * 1.3, `rgba(70,40,15,${0.45 + r() * 0.45})`);
  if (look.spice) {
    const [sr, sg, sb] = look.spice.rgb;
    for (let i = 0; i < look.spice.count; i++) dot(ctx, size, r() * size, r() * size, 0.6 + r() * 1.4, `rgba(${sr},${sg},${sb},${0.4 + r() * 0.4})`);
  }

  const [b, bx] = canvas(size);
  grain(bx, size, r, 128, 60 * look.rough);
  // fried blisters and pits
  const k = look.rough;
  for (let i = 0; i < 700 * k; i++) blob(bx, size, r() * size, r() * size, 2 + r() * 7, "rgba(225,225,225,0.55)", "rgba(128,128,128,0)");
  for (let i = 0; i < 1400 * k; i++) blob(bx, size, r() * size, r() * size, 1 + r() * 3, "rgba(25,25,25,0.6)", "rgba(110,110,110,0)");
  for (let i = 0; i < 5000 * k; i++) dot(bx, size, r() * size, r() * size, 0.6 + r() * 1.6, `rgba(235,235,235,${0.4 + r() * 0.4})`);

  return { map: finish(c, true), bump: finish(b, false) };
}

const cache = new Map<Style, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();

export function snackMaps(style: Style) {
  let m = cache.get(style);
  if (!m) {
    m = style === "bamba" ? bambaMaps() : bissliMaps(LOOKS[style], 30 + Object.keys(LOOKS).indexOf(style));
    cache.set(style, m);
  }
  return m;
}
