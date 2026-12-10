"use client";

/*
 * The homepage teaser for the Snack Builder: the ready-made builds (dog, giraffe, car)
 * put themselves together piece by piece on a slow turntable, then swap for the next one.
 * Same pieces, shapes and surfaces as the builder itself.
 */

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { geometryFor, materialFor } from "./geometry";
import { isRod, quat, rodEnds, vec, type Build, type Piece } from "./model";
import { TEMPLATES } from "./templates";

const FLOOR = -1.5;

const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/** How tall and wide a build is, so each one can be scaled to fill the stage. */
function extent(b: Build) {
  let top = 0;
  let wide = 0;
  for (const p of b.pieces) {
    const pts = [vec(p.p)];
    if (isRod(p.kind)) pts.push(rodEnds(p).tip);
    for (const v of pts) {
      top = Math.max(top, v.y);
      wide = Math.max(wide, Math.hypot(v.x, v.z));
    }
  }
  return { top: top + 0.45, wide: wide + 0.5 };
}

function PieceMesh({ piece, delay, still }: { piece: Piece; delay: number; still: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const age = useRef(still ? 10 : 0);
  const geo = useMemo(() => geometryFor(piece.kind, piece.len, piece.seed), [piece]);
  const mat = useMemo(() => materialFor(piece.kind, piece.seed), [piece]);
  const pos = useMemo(() => vec(piece.p), [piece]);
  const rot = useMemo(() => quat(piece.q), [piece]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    age.current += Math.min(dt, 0.05);
    const t = Math.min(1, Math.max(0, (age.current - delay) / 0.4));
    m.scale.setScalar(Math.max(0.001, easeOutBack(t)));
  });
  return <mesh ref={ref} geometry={geo} material={mat} position={pos} quaternion={rot} scale={still ? 1 : 0.001} />;
}

function Turntable({ build, still }: { build: Build; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const { top, wide } = useMemo(() => extent(build), [build]);
  const s = Math.min(1.35, 3 / Math.max(top, wide * 1.4));
  useFrame((_, dt) => {
    if (group.current && !still) group.current.rotation.y += Math.min(dt, 0.05) * 0.35;
  });
  return (
    <group ref={group} rotation={[0, 0.6, 0]}>
      {/* standing on the floor; at most 3 tall, so it always fits the frame */}
      <group scale={s} position={[0, FLOOR, 0]}>
        {build.pieces.map((p, i) => (
          <PieceMesh key={p.id} piece={p} delay={0.25 + i * 0.09} still={still} />
        ))}
      </group>
    </group>
  );
}

export default function ShowcaseScene({ active, still }: { active: boolean; still: boolean }) {
  const builds = useMemo(() => TEMPLATES.map((t) => t.make()), []);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active || still) return;
    const id = setInterval(() => setI((x) => (x + 1) % builds.length), 9500);
    return () => clearInterval(id);
  }, [active, still, builds.length]);

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.75]}
      camera={{ position: [0, 1.1, 7.2], fov: 32 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl, camera }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        camera.lookAt(0, 0, 0);
      }}
      aria-hidden
    >
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 6, 4]} intensity={1.5} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={3} position={[0, 5, 3]} scale={[8, 2, 1]} />
        <Lightformer intensity={2} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer intensity={1.6} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[6, 4, 1]} color="#ffd9a0" />
      </Environment>
      <Turntable key={i} build={builds[i]} still={still} />
      <ContactShadows position={[0, FLOOR - 0.01, 0]} opacity={0.5} scale={9} blur={2.6} far={3} resolution={256} color="#2a1c08" />
    </Canvas>
  );
}
