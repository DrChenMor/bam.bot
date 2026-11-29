"use client";

/*
 * The intro scene: an original foil pouch ("BamBot Edition", not Osem's artwork)
 * bursts open on load and throws a cloud of peanut puffs into orbit.
 * Scroll pushes the camera into the cloud; the mouse tilts the pouch.
 * Everything is procedural: no model files, no HDR downloads.
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import type { MotionValue } from "motion/react";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const BLUE = "#2251d1";
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

/* Deterministic random so server/client and re-renders agree. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* ── Pouch ─────────────────────────────────────────────────────────── */

const W = 1.7;
const H = 2.3;
const MOUTH = new THREE.Vector3(0, H / 2 - 0.05, 0);

function pouchGeometry() {
  const g = new THREE.PlaneGeometry(W, H, 90, 120);
  const pos = g.attributes.position;
  const crimp = 0.13;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (W / 2);
    const ix = Math.max(0, 1 - Math.pow(Math.abs(nx), 2.6));
    let z: number;
    if (y < -H / 2 + crimp) {
      // heat-sealed bottom: flat with fine ridges
      z = 0.012 + 0.01 * Math.sin(x * 70);
    } else if (y < 0) {
      const ny = y / (H / 2 - crimp);
      const iy = Math.max(0, 1 - Math.pow(Math.abs(ny), 4));
      z = 0.46 * Math.pow(ix, 0.55) * Math.pow(iy, 0.45);
    } else {
      // upper half stays open: the faces only narrow a little towards the torn lip
      const ny = y / (H / 2);
      const lip = 1 - 0.55 * Math.pow(ny, 6);
      z = 0.46 * Math.pow(ix, 0.55) * lip;
    }
    // soft wrinkles so the foil catches light, plus a ragged torn edge at the top
    z += 0.012 * Math.sin(x * 9 + y * 4) * ix;
    const torn = y > H / 2 - 0.02 ? 0.03 * Math.sin(x * 37) : 0;
    pos.setXYZ(i, x, y + torn, z);
  }
  g.computeVertexNormals();
  return g;
}

function labelTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1386;
  const ctx = c.getContext("2d")!;
  const font = (w: number, s: number) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif`;

  // foil body
  const bg = ctx.createLinearGradient(0, 0, c.width, c.height);
  bg.addColorStop(0, "#1a3fb0");
  bg.addColorStop(0.5, "#2a5ae6");
  bg.addColorStop(1, "#16359a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  // crimp bands
  const crimpH = (0.13 / H) * c.height;
  for (const y0 of [c.height - crimpH]) {
    ctx.fillStyle = "#132e86";
    ctx.fillRect(0, y0, c.width, crimpH);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let x = 0; x < c.width; x += 14) ctx.fillRect(x, y0, 6, crimpH);
  }

  // warm sweep band
  ctx.save();
  ctx.translate(c.width / 2, c.height * 0.6);
  ctx.rotate(-0.12);
  const band = ctx.createLinearGradient(-c.width, 0, c.width, 0);
  band.addColorStop(0, "#ffb21f");
  band.addColorStop(1, "#ff7a1a");
  ctx.fillStyle = band;
  ctx.beginPath();
  ctx.ellipse(0, 0, c.width * 0.95, 150, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // wordmark
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = font(800, 210);
  ctx.fillText("BamBot", c.width / 2, c.height * 0.36);
  ctx.font = font(600, 54);
  ctx.globalAlpha = 0.85;
  ctx.fillText("EDITION  WA", c.width / 2, c.height * 0.43);
  ctx.globalAlpha = 1;

  // puffs drawn on the band
  ctx.save();
  ctx.translate(c.width / 2, c.height * 0.6);
  const r = rng(7);
  for (let i = 0; i < 7; i++) {
    ctx.save();
    ctx.translate((i - 3) * 120 + (r() - 0.5) * 30, (r() - 0.5) * 60);
    ctx.rotate((r() - 0.5) * 1.6);
    const pg = ctx.createLinearGradient(0, -30, 0, 30);
    pg.addColorStop(0, "#f6d48a");
    pg.addColorStop(1, "#c98b2e");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.roundRect(-60, -24, 120, 48, 24);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // claims
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 50);
  ctx.fillText("9 stores. All day long.", c.width / 2, c.height * 0.8);
  ctx.font = font(500, 36);
  ctx.globalAlpha = 0.75;
  ctx.fillText("100% tracked  ·  0% guilt", c.width / 2, c.height * 0.845);
  ctx.globalAlpha = 1;

  // sticker
  ctx.save();
  ctx.translate(c.width * 0.8, c.height * 0.17);
  ctx.rotate(0.25);
  ctx.fillStyle = "#e8322b";
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = font(800, 40);
  ctx.fillText("NEW", 0, -6);
  ctx.font = font(600, 26);
  ctx.fillText("improved", 0, 28);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const PEEKERS = [
  [-0.42, 0.06, 0.05, 0.5, 0.2],
  [-0.15, 0.16, -0.06, -0.25, -0.15],
  [0.12, 0.1, 0.1, 0.15, 0.35],
  [0.38, 0.05, -0.04, -0.55, 0.1],
  [-0.02, 0.2, 0.0, 0.05, -0.4],
  [0.24, 0.18, 0.06, 0.4, 0.6],
] as const;

function Pouch({ progress, start }: { progress: MotionValue<number>; start: number }) {
  const group = useRef<THREE.Group>(null);
  const geo = useMemo(() => pouchGeometry(), []);
  const peekGeo = useMemo(() => puffGeometry(77), []);
  const peekBump = useMemo(() => porousTexture(), []);
  const label = useMemo(() => labelTexture(), []);
  const { pointer } = useThree();
  const tilt = useRef({ x: 0, y: 0 });

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime - start;
    const p = progress.get();
    tilt.current.x += (pointer.y * 0.25 - tilt.current.x) * 0.05;
    tilt.current.y += (pointer.x * 0.45 - tilt.current.y) * 0.05;

    const intro = easeOutBack(clamp01(t / 1.3));
    const s = (0.55 + 0.45 * intro) * (1 - p * 0.3);
    g.scale.setScalar(Math.max(0.001, s));
    g.rotation.y = (1 - intro) * -1.6 + Math.sin(t * 0.45) * 0.22 + tilt.current.y + p * Math.PI * 1.15;
    g.rotation.x = -tilt.current.x + Math.sin(t * 0.6) * 0.04;
    g.rotation.z = Math.sin(t * 0.35) * 0.05 - 0.06;
    g.position.y = Math.sin(t * 0.9) * 0.07 - p * 2.4;
  });

  return (
    <group ref={group}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial side={THREE.DoubleSide} map={label} roughness={0.3} metalness={0.45} clearcoat={1} clearcoatRoughness={0.12} />
      </mesh>
      <mesh geometry={geo} rotation={[0, Math.PI, 0]}>
        <meshPhysicalMaterial color={BLUE} roughness={0.25} metalness={0.6} clearcoat={1} clearcoatRoughness={0.1} side={THREE.DoubleSide} />
      </mesh>
      {/* the inside of the bag, seen through the torn opening */}
      <mesh position={[0, H / 2 - 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[W * 0.47, 0.38, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial color="#3a2a0c" roughness={1} />
      </mesh>
      {PEEKERS.map(([x, y, z, rz, rx], i) => (
        <mesh key={i} geometry={peekGeo} position={[x, H / 2 + y - 0.05, z]} rotation={[rx, 0, rz]}>
          <meshStandardMaterial color="#d6ad4a" roughness={0.95} bumpMap={peekBump} bumpScale={3.2} envMapIntensity={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/* ── Puffs ─────────────────────────────────────────────────────────── */

function puffGeometry(seed: number) {
  const r = rng(seed);
  const len = 0.34 + r() * 0.16;
  const g = new THREE.CapsuleGeometry(0.115, len, 10, 28, 16);
  const pos = g.attributes.position;
  const curve = 0.25 + r() * 0.45; // gentle bend, not a curl
  const Rc = 1 / curve;
  const a = r() * 10;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // slightly uneven thickness along the length, a touch flattened, fine crinkle on the surface
    const thick = 1 + 0.08 * Math.sin(y * 7 + a) + 0.04 * Math.sin(y * 17 + a * 2);
    const crinkle = 1 + 0.022 * Math.sin(x * 60 + y * 41 + a) * Math.cos(z * 55 + y * 23);
    x *= thick * crinkle * 1.06;
    z *= thick * crinkle * 0.94;
    // bend around a circle of radius Rc
    const ang = y / Rc;
    pos.setXYZ(i, Rc - (Rc - x) * Math.cos(ang), (Rc - x) * Math.sin(ang), z);
  }
  g.computeVertexNormals();
  g.center();
  return g;
}

/* Pumice / dense-foam surface: fine sandy grain plus lots of little pits with lighter rims. */
function porousTexture() {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const r = rng(3);

  // sandy grain, pixel by pixel
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 140 + (r() - 0.5) * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // pores: a dark pit with a slightly raised (lighter) rim, many sizes, wrapping at the edges
  const pore = (x: number, y: number, rad: number) => {
    for (const dx of [0, -size, size]) {
      for (const dy of [0, -size, size]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad * 1.45);
        g.addColorStop(0, "rgba(25,25,25,0.95)");
        g.addColorStop(0.6, "rgba(60,60,60,0.7)");
        g.addColorStop(0.72, "rgba(205,205,205,0.55)");
        g.addColorStop(1, "rgba(150,150,150,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, rad * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  for (let i = 0; i < 2600; i++) pore(r() * size, r() * size, 0.6 + Math.pow(r(), 3) * 6.5);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.anisotropy = 4;
  return t;
}

type PuffData = { dir: THREE.Vector3; r: number; speed: number; phase: number; axis: THREE.Vector3; spin: number; scale: number; delay: number; push: number };

function PuffSwarm({ count, variant, progress, start }: { count: number; variant: number; progress: MotionValue<number>; start: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => puffGeometry(11 + variant * 31), [variant]);
  const bump = useMemo(() => porousTexture(), []);
  const data = useMemo<PuffData[]>(() => {
    const r = rng(101 + variant * 977);
    return Array.from({ length: count }, () => {
      const theta = r() * Math.PI * 2;
      const phi = Math.acos(2 * r() - 1);
      const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi) * 0.42, Math.sin(phi) * Math.sin(theta));
      return {
        dir,
        r: 1.7 + r() * 2.9,
        speed: (0.06 + r() * 0.12) * (r() > 0.5 ? 1 : -1),
        phase: r() * Math.PI * 2,
        axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
        spin: 0.3 + r() * 1.2,
        scale: 0.55 + r() * 0.5,
        delay: r() * 0.45,
        push: r() * 9,
      };
    });
  }, [count, variant]);

  // scratch objects reused every frame (no garbage per frame)
  const scratch = useRef({
    m: new THREE.Matrix4(),
    q: new THREE.Quaternion(),
    v: new THREE.Vector3(),
    s: new THREE.Vector3(),
    yAxis: new THREE.Vector3(0, 1, 0),
  });

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // start hidden inside the pouch, each puff a slightly different shade of toasted
    const r = rng(55 + variant);
    const c = new THREE.Color();
    const a = new THREE.Color("#d6ad4a");
    const b = new THREE.Color("#e0bb52");
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      c.copy(a).lerp(b, r()).offsetHSL(0, 0, (r() - 0.5) * 0.03);
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, variant]);

  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const { m, q, v, s, yAxis } = scratch.current;
    const t = state.clock.elapsedTime - start;
    const p = progress.get();
    for (let i = 0; i < count; i++) {
      const d = data[i];
      const burst = easeOutExpo(clamp01((t - 0.5 - d.delay) / 1.6));
      // orbit position, then travel there from the pouch's torn opening in an upward arc
      v.copy(d.dir).applyAxisAngle(yAxis, d.phase + t * d.speed * (1 + p * 3)).multiplyScalar(d.r * (1 + p * 1.6));
      v.lerpVectors(MOUTH, v, burst);
      v.y += Math.sin(burst * Math.PI) * 1.1 + Math.sin(t * 0.8 + d.phase) * 0.08 * burst - p * 0.4;
      v.z += p * d.push; // some fly right past the camera
      q.setFromAxisAngle(d.axis, t * d.spin + d.phase);
      s.setScalar(d.scale * Math.max(0.001, Math.min(1, burst * 4)));
      m.compose(v, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial color="#ffffff" envMapIntensity={0.4} roughness={0.95} bumpMap={bump} bumpScale={3.2} />
    </instancedMesh>
  );
}

/* ── Camera ────────────────────────────────────────────────────────── */

function CameraRig({ progress, compact }: { progress: MotionValue<number>; compact: boolean }) {
  useFrame(({ camera }) => {
    const p = progress.get();
    const baseZ = compact ? 12 : 9.2;
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, baseZ - p * 6, 0.12);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.6 - p * 0.6, 0.12);
    camera.lookAt(0, compact ? 0.3 : 0.15, 0);
  });
  return null;
}

/* ── Scene ─────────────────────────────────────────────────────────── */

export default function PuffScene({
  progress,
  puffs,
  compact,
  active,
  onReady,
}: {
  progress: MotionValue<number>;
  puffs: number;
  compact: boolean;
  active: boolean;
  onReady: () => void;
}) {
  const per = Math.ceil(puffs / 3);
  const start = 0.15;
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, compact ? 1.5 : 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 1, 8], fov: 34 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        onReady();
      }}
      aria-hidden
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} />
      <directionalLight position={[-4, -2, -3]} intensity={0.6} color="#9db4ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={3} position={[0, 4, 3]} scale={[8, 2, 1]} />
        <Lightformer intensity={2} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} color="#ffffff" />
        <Lightformer intensity={1.6} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[6, 4, 1]} color="#ffd38a" />
        <Lightformer intensity={1.2} position={[0, -3, 2]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} color="#7f9dff" />
      </Environment>

      <group position={[0, compact ? -1.35 : -0.95, 0]}>
        <Pouch progress={progress} start={start} />
        {[0, 1, 2].map((variant) => (
          <PuffSwarm key={variant} variant={variant} count={per} progress={progress} start={start} />
        ))}
      </group>
      <CameraRig progress={progress} compact={compact} />
    </Canvas>
  );
}
