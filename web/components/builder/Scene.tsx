"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { geometryFor, materialFor, shellFor } from "./geometry";
import { PLATE, ROD, arr, quat, vec, type Hit, type Kind, type Piece, type Q4, type Rod, type V3 } from "./model";

export type Burst = { id: number; at: V3; color: string };
export type SceneApi = {
  gl: THREE.WebGLRenderer;
  camera: THREE.Camera;
  /** What's under this screen point: the plate or a piece (skipping `skip`), or null. */
  pick: (x: number, y: number, skip?: Set<string>) => Hit | null;
  /** Where this screen point's ray meets the level plane at `height`. */
  onLevel: (x: number, y: number, height: number) => V3 | null;
  /** Turn camera dragging on or off (off while a piece is being carried). */
  orbit: (on: boolean) => void;
  /** The nearest piece of one of these kinds within `px` of a screen point, as a hit on its skin. */
  near: (x: number, y: number, px: number, kinds: Kind[], skip?: Set<string>) => Hit | null;
};

const tapAt = (e: ThreeEvent<MouseEvent | PointerEvent>): TapAt => {
  const n = e.nativeEvent as PointerEvent;
  return { x: n.clientX, y: n.clientY, touch: !!n.pointerType && n.pointerType !== "mouse" };
};

/** Where on the screen a tap landed, and whether it was a finger (fingers get a bigger reach). */
export type TapAt = { x: number; y: number; touch: boolean };

export type Handlers = {
  onTap: (hit: Hit, at?: TapAt) => void;
  /** A tap that hit nothing at all (the background above the plate). */
  onMiss: (at: TapAt) => void;
  onHover: (hit: Hit | null) => void;
  onPress: (hit: Hit, e: PointerEvent) => void;
};

const easeOutBack = (x: number) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
const noRaycast = () => null;

function hitFrom(e: ThreeEvent<MouseEvent | PointerEvent>, target: string): Hit {
  const n = e.face && target !== PLATE ? e.face.normal.clone().transformDirection(e.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  return { target, point: arr(e.point), normal: arr(n) };
}

const PieceMesh = memo(function PieceMesh({
  piece,
  selected,
  ghost,
  lifted = false,
  handlers,
}: {
  piece: Piece;
  selected: boolean;
  ghost: boolean;
  lifted?: boolean;
  handlers: Handlers;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => geometryFor(piece.kind, piece.len, piece.seed), [piece.kind, piece.len, piece.seed]);
  const mat = useMemo(
    () => materialFor(piece.kind, piece.seed, ghost ? "ghost" : "solid"),
    [piece.kind, piece.seed, ghost],
  );
  const target = useMemo(() => ({ p: vec(piece.p), q: quat(piece.q) }), [piece.p, piece.q]);
  const life = useRef({ init: false, age: ghost ? 1 : 0 });

  // Glide to where the piece should be, so pushes, tilts and falls are animated.
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const L = life.current;
    if (!L.init || ghost) {
      m.position.copy(target.p);
      m.quaternion.copy(target.q);
      L.init = true;
    }
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 14);
    m.position.lerp(target.p, k);
    m.quaternion.slerp(target.q, k);
    if (L.age < 1) {
      L.age = Math.min(1, L.age + dt * 4.5);
      m.scale.setScalar(Math.max(0.001, easeOutBack(L.age)));
    }
  });

  return (
    <mesh
      ref={ref}
      geometry={geo}
      material={mat}
      scale={ghost ? 1 : 0.001}
      // pass the normal raycast back explicitly: going back to `undefined` leaves the old one in place,
      // which made a piece untappable for good after it had been picked up once
      raycast={ghost || lifted ? noRaycast : THREE.Mesh.prototype.raycast}
      userData={ghost ? undefined : { hitId: piece.id, kind: piece.kind }}
      renderOrder={ghost ? 2 : 0}
      onPointerDown={
        ghost
          ? undefined
          : (e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              handlers.onPress(hitFrom(e, piece.id), e.nativeEvent);
            }
      }
      onClick={
        ghost
          ? undefined
          : (e) => {
              e.stopPropagation();
              if (e.delta > 8) return;
              handlers.onTap(hitFrom(e, piece.id), tapAt(e));
            }
      }
      onPointerMove={
        ghost
          ? undefined
          : (e) => {
              e.stopPropagation();
              if (e.pointerType === "mouse") handlers.onHover(hitFrom(e, piece.id));
            }
      }
      onPointerOut={ghost ? undefined : () => handlers.onHover(null)}
    >
      {/* selected: a blue rim, drawn as a slightly bigger inside-out copy */}
      {(selected || lifted) && (
        <mesh geometry={shellFor(geo)} raycast={noRaycast}>
          <meshBasicMaterial color="#2f6bff" side={THREE.BackSide} />
        </mesh>
      )}
    </mesh>
  );
});

function Plate({ handlers }: { handlers: Handlers }) {
  const geo = useMemo(() => {
    const pts = [
      [0.001, 0], [7.3, 0], [7.85, 0.07], [8.25, 0.3], [8.45, 0.36], [8.55, 0.3], [8.3, 0.05], [7.7, -0.16], [0.001, -0.16],
    ].map(([x, y]) => new THREE.Vector2(x * 0.72, y * 0.8));
    return new THREE.LatheGeometry(pts, 96);
  }, []);
  return (
    <mesh
      geometry={geo}
      receiveShadow
      userData={{ hitId: PLATE }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 8) return;
        handlers.onTap(hitFrom(e, PLATE), tapAt(e));
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (e.pointerType === "mouse") handlers.onHover(hitFrom(e, PLATE));
      }}
      onPointerOut={() => handlers.onHover(null)}
    >
      <meshPhysicalMaterial color="#ffffff" roughness={0.32} clearcoat={0.7} clearcoatRoughness={0.2} side={THREE.DoubleSide} envMapIntensity={0.6} />
    </mesh>
  );
}

/** Where the Bissli will snap: a ring around it. */
function SnapMarker({ at }: { at: { p: V3; q: Q4; kind: Rod } | null }) {
  if (!at) return null;
  const r = ROD[at.kind].r;
  return (
    <group position={at.p} quaternion={quat(at.q)}>
      <mesh rotation-x={Math.PI / 2} raycast={noRaycast}>
        <torusGeometry args={[r * 1.35, 0.035, 10, 40]} />
        <meshBasicMaterial color="#2f6bff" depthTest={false} transparent />
      </mesh>
    </group>
  );
}

type Crumb = { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; life: number; s: number };
const MAX_CRUMBS = 240;

/** Little bits that fly off when a Bissli snaps, bounce on the plate and fade. */
function Crumbs({ bursts }: { bursts: Burst[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const parts = useRef<Crumb[]>([]);
  const seen = useRef(0);
  const scratch = useRef({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3() });

  useEffect(() => {
    const mesh = ref.current;
    for (const b of bursts) {
      if (b.id <= seen.current) continue;
      seen.current = b.id;
      const color = new THREE.Color(b.color);
      for (let i = 0; i < 22 && parts.current.length < MAX_CRUMBS; i++) {
        const a = Math.random() * Math.PI * 2;
        const up = 1.2 + Math.random() * 2.2;
        const out = 0.6 + Math.random() * 1.6;
        parts.current.push({
          p: vec(b.at),
          v: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out),
          r: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
          w: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
          life: 1.6 + Math.random() * 0.8,
          s: 0.035 + Math.random() * 0.05,
        });
        mesh?.setColorAt(parts.current.length - 1, color.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.08));
      }
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [bursts]);

  useFrame((_, raw) => {
    const mesh = ref.current;
    if (!mesh) return;
    const dt = Math.min(raw, 0.05);
    const { m, q, s } = scratch.current;
    parts.current = parts.current.filter((c) => (c.life -= dt) > 0);
    parts.current.forEach((c, i) => {
      c.v.y -= 9.8 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < c.s) {
        c.p.y = c.s;
        c.v.y *= -0.35;
        c.v.x *= 0.6;
        c.v.z *= 0.6;
        c.w.multiplyScalar(0.6);
      }
      c.r.x += c.w.x * dt;
      c.r.y += c.w.y * dt;
      q.setFromEuler(c.r);
      s.setScalar(c.s * Math.min(1, c.life * 2));
      m.compose(c.p, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.count = parts.current.length;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, MAX_CRUMBS]} count={0} frustumCulled={false} raycast={noRaycast}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  );
}

const TARGET = new THREE.Vector3(0, 1.7, 0);

/** Hands the page a way to ask "what's under the finger?" and to pause the camera. */
function Bridge({ onReady }: { onReady: (api: SceneApi) => void }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  useEffect(() => {
    const ray = new THREE.Raycaster();
    const aim = (x: number, y: number) => {
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    };
    onReady({
      gl,
      camera,
      pick: (x, y, skip) => {
        aim(x, y);
        for (const h of ray.intersectObjects(scene.children, true)) {
          const id = h.object.userData?.hitId as string | undefined;
          if (!id || skip?.has(id)) continue;
          const n = id !== PLATE && h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
          return { target: id, point: arr(h.point), normal: arr(n) };
        }
        return null;
      },
      onLevel: (x, y, height) => {
        aim(x, y);
        const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
        return p ? arr(p) : null;
      },
      orbit: (on) => {
        if (controls) controls.enabled = on;
      },
      near: (x, y, px, kinds, skip) => {
        // walk along each candidate piece's middle on screen and find the closest point to the finger
        const r = gl.domElement.getBoundingClientRect();
        const box = new THREE.Box3();
        const w = new THREE.Vector3();
        let best: { mesh: THREE.Mesh; sx: number; sy: number } | null = null;
        let bestD = px;
        scene.traverse((o) => {
          const id = o.userData?.hitId as string | undefined;
          const kind = o.userData?.kind as Kind | undefined;
          if (!id || !kind || !kinds.includes(kind) || skip?.has(id) || !(o instanceof THREE.Mesh)) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.copy(o.geometry.boundingBox!);
          const mid = box.getCenter(new THREE.Vector3());
          for (let i = 0; i <= 10; i++) {
            w.set(mid.x, box.min.y + ((box.max.y - box.min.y) * i) / 10, mid.z).applyMatrix4(o.matrixWorld).project(camera);
            if (w.z > 1) continue;
            const sx = r.left + ((w.x + 1) / 2) * r.width;
            const sy = r.top + ((1 - w.y) / 2) * r.height;
            const d = Math.hypot(sx - x, sy - y);
            if (d < bestD) {
              bestD = d;
              best = { mesh: o, sx, sy };
            }
          }
        });
        if (!best) return null;
        const { mesh, sx, sy } = best as { mesh: THREE.Mesh; sx: number; sy: number };
        aim(sx, sy);
        const [h] = ray.intersectObject(mesh, false);
        if (!h) return null;
        const n = h.face ? h.face.normal.clone().transformDirection(mesh.matrixWorld) : new THREE.Vector3(0, 1, 0);
        return { target: mesh.userData.hitId as string, point: arr(h.point), normal: arr(n) };
      },
    });
  }, [gl, camera, scene, controls, onReady]);
  return null;
}

/** On a tall phone screen, start further back so the whole plate fits across. */
function FitCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !size.width) return;
    done.current = true;
    const aspect = size.width / size.height;
    if (aspect >= 1) return;
    const k = Math.pow(1 / aspect, 0.8);
    camera.position.sub(TARGET).multiplyScalar(k).add(TARGET);
  }, [camera, size]);
  // On a tall phone screen the tray and the piece panel take the bottom, so show the plate higher up,
  // in the open space above them (the picture is shifted, the camera and taps stay exact).
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !size.width) return;
    if (size.width / size.height < 1) camera.setViewOffset(size.width, size.height, 0, size.height * 0.15, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

export default function Scene({
  pieces,
  ghost,
  marker,
  selected,
  lifted,
  bursts,
  handlers,
  onReady,
}: {
  pieces: Piece[];
  ghost: Piece | null;
  marker: { p: V3; q: Q4; kind: Rod } | null;
  selected: string | null;
  lifted: Set<string> | null;
  bursts: Burst[];
  handlers: Handlers;
  onReady: (api: SceneApi) => void;
}) {
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      camera={{ position: [6.5, 6.2, 11], fov: 34 }}
      onPointerMissed={(e) => {
        const n = e as PointerEvent;
        if (e.type === "click") handlers.onMiss({ x: n.clientX, y: n.clientY, touch: !!n.pointerType && n.pointerType !== "mouse" });
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 9, 5]} intensity={1.7} />
      <directionalLight position={[-5, 3, -4]} intensity={0.5} color="#9db4ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={3} position={[0, 5, 3]} scale={[8, 2, 1]} />
        <Lightformer intensity={2} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer intensity={1.5} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[6, 4, 1]} color="#ffd38a" />
      </Environment>

      <Plate handlers={handlers} />
      <ContactShadows position={[0, 0.006, 0]} scale={12.5} resolution={1024} blur={2.2} opacity={0.5} far={6} />

      {pieces.map((p) => (
        <PieceMesh key={p.id} piece={p} selected={p.id === selected} lifted={!!lifted?.has(p.id)} ghost={false} handlers={handlers} />
      ))}
      {ghost && <PieceMesh key={`ghost-${ghost.kind}-${ghost.len}`} piece={ghost} selected={false} ghost handlers={handlers} />}
      <SnapMarker at={marker} />
      <Crumbs bursts={bursts} />

      <FitCamera />
      <Bridge onReady={onReady} />
      <OrbitControls makeDefault target={TARGET} enableDamping minDistance={4} maxDistance={40} maxPolarAngle={1.5} />
    </Canvas>
  );
}
