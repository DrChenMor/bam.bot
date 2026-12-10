"use client";

import {
  ArrowArcLeft, ArrowArcRight, ArrowFatLinesDown, Balloon, ArrowClockwise, ArrowCounterClockwise, ArrowsClockwise, Camera, CaretLeft,
  Broom, HandPointing, ImageSquare, LinkSimple, Scissors, ShareNetwork, Sparkle, SpeakerHigh, SpeakerSlash, Trash, WhatsappLogo, X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import {
  NAMES, PLATE, ROD, addPiece, arr, emptyBuild, fromPacked, gravity, isFail, isRod, moveTo, packForLink, place, quat, remove, rodEnds,
  setSlide, slideRange, snap, spin, subtree, tilt, toCm, toPacked, unpackLink, vec,
  type Build, type Hit, type Item, type Kind, type Piece, type Q4, type Rod, type V3,
} from "./model";
import { renderThumbs, type Thumbs } from "./thumbs";
import Scene, { type Burst, type SceneApi, type TapAt } from "./Scene";
import { crunch, nope, pop, setMuted, squish } from "./sound";
import { TEMPLATES, starterBuild, surfaceOf } from "./templates";

/* ── History (undo / redo) ─────────────────────────────────────────── */

/* `fall`: gravity is on, so every change comes to rest on the plate before it's kept. */
type Hist = { past: Build[]; now: Build; future: Build[]; key?: string; fall: boolean };
type Act =
  | { type: "commit"; build: Build; key?: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "load"; build: Build; keep: boolean }
  | { type: "gravity"; on: boolean; apply: boolean };

function histReducer(h: Hist, a: Act): Hist {
  switch (a.type) {
    case "commit": {
      const now = h.fall ? gravity(a.build) : a.build;
      // slider drags and repeated taps on the same button count as one step
      if (a.key && a.key === h.key) return { ...h, now };
      return { ...h, past: [...h.past.slice(-80), h.now], now, future: [], key: a.key };
    }
    case "undo":
      if (!h.past.length) return h;
      return { ...h, past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], key: undefined };
    case "redo":
      if (!h.future.length) return h;
      return { ...h, past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), key: undefined };
    case "load":
      return { ...h, past: a.keep && h.now.pieces.length ? [...h.past, h.now] : [], now: a.build, future: [], key: undefined };
    case "gravity": {
      if (!a.on || !a.apply || !h.now.pieces.length) return { ...h, fall: a.on };
      // switching it on lets everything fall straight away (undo floats it back up)
      return { ...h, fall: true, past: [...h.past.slice(-80), h.now], now: gravity(h.now), future: [], key: undefined };
    }
  }
}

/* ── Tray ──────────────────────────────────────────────────────────── */

type Tool = { mode: "add"; item: Item } | { mode: "hand" } | { mode: "snap" };
const ITEMS: Kind[] = ["bamba", "curly", "twisty", "stick", "ring"];
const SHORT: Record<Kind, string> = { bamba: "Bamba", twisty: "Grill", stick: "Smokey", curly: "Falafel", ring: "Onion" };
const CRUMB: Record<Kind, string> = { bamba: "#dcab48", twisty: "#b08443", stick: "#b8743a", curly: "#9c7a45", ring: "#c99250" };

/* Something being carried: a piece already on the plate, or a new snack dragged out of the tray. */
type Carry =
  | { what: "piece"; id: string; ids: Set<string>; grab: V3; hit: Hit; origin: Build; x: number; y: number; touch: boolean; live: boolean; moved: boolean; preview: Build | null; timer: number }
  | { what: "new"; item: Item; x: number; y: number; touch: boolean; live: boolean; preview: Piece | null; seed: number };
const SAVE_KEY = "bambot-snack-build";
/** How long ago a performance.now() time was (only ever called from event handlers). */
const msSince = (t: number) => performance.now() - t;
const GRAVITY_KEY = "bambot-snack-gravity";
/* Phones pick a piece up with a hold; mice just drag. (This page only renders in the browser.) */
const MOVE_HINT =
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches ? "Hold a piece to pick it up." : "Drag pieces to move them.";

/** A picture of the real snack (rendered from the 3D model); a snapped bit is drawn smaller. */
function Thumb({ kind, len, thumbs }: { kind: Kind; len?: number; thumbs: Thumbs | null }) {
  const scale = len && isRod(kind) ? Math.max(0.45, Math.min(1, len / ROD[kind].len)) : 1;
  const px = Math.round(44 * scale);
  if (!thumbs) return <span style={{ width: px, height: px * 0.5 }} className="block rounded-full bg-[var(--surface-2)]" />;
  return (
    <span
      aria-hidden
      style={{ width: px, height: px, backgroundImage: `url(${thumbs[kind]})` }}
      className="block bg-contain bg-center bg-no-repeat drop-shadow-[0_2px_2px_rgb(0_0_0/0.35)]"
    />
  );
}

function TrayButton({
  active,
  onClick,
  onPointerDown,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      aria-pressed={active}
      className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-medium transition active:scale-95 ${
        active ? "bg-[var(--accent)] text-[var(--accent-ink)] shadow-[0_6px_20px_-6px_var(--accent)]" : "hover:bg-[var(--surface-2)]"
      }`}
    >
      <span className="flex h-9 items-center justify-center">{children}</span>
      {label}
    </button>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-[var(--surface-2)] active:scale-95 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

const shareItem = "flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-[15px] font-medium hover:bg-[var(--surface-2)] disabled:opacity-50";
const glass = "border border-[var(--line)] bg-[var(--glass)] shadow-[0_10px_40px_-18px_rgb(0_0_0/0.35)] backdrop-blur-xl";

/* ── The page ──────────────────────────────────────────────────────── */

export default function Builder() {
  const [hist, dispatch] = useReducer(histReducer, { past: [], now: emptyBuild(), future: [], fall: false });
  const build = hist.now;
  const [tool, setTool] = useState<Tool>({ mode: "add", item: { kind: "curly" } });
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<Hit | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [welcome, setWelcome] = useState<boolean | null>(null);
  const [menu, setMenu] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const [muted, setMute] = useState(false);
  const [busy, setBusy] = useState(false);
  const api = useRef<SceneApi | null>(null);
  const [seed, setSeed] = useState(137);
  // this page only renders in the browser, so the icons can be drawn straight away
  const [thumbs] = useState(() => renderThumbs());
  const [ready, setReady] = useState(false);

  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Open a shared link, or carry on from last time, or say hello.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // wait a tick, so a run that's cancelled straight away (React's dev double-run) touches nothing
      await Promise.resolve();
      if (cancelled) return;
      const code = location.hash.match(/b=([\w-]+)/)?.[1];
      let start: Build | null = null;
      let shared = false;
      if (code) {
        start = await unpackLink(code);
        shared = !!start;
        history.replaceState(null, "", location.pathname);
      }
      if (!start) {
        const saved = localStorage.getItem(SAVE_KEY);
        try {
          start = fromPacked(JSON.parse(saved ?? "null"));
        } catch {
          start = null;
        }
        // keep a copy of a save we couldn't read, rather than overwrite it
        if (!start && saved) localStorage.setItem(`${SAVE_KEY}-unreadable`, saved);
      }
      if (cancelled) return;
      // gravity is off unless you've switched it on before
      if (localStorage.getItem(GRAVITY_KEY) === "on") dispatch({ type: "gravity", on: true, apply: false });
      setReady(true);
      // a link like /build?idea=dog starts from one of the ready-made builds
      const idea = TEMPLATES.find((t) => t.id === new URLSearchParams(location.search).get("idea"));
      if (idea && !shared) {
        history.replaceState(null, "", location.pathname);
        if (start && start.pieces.length) dispatch({ type: "load", build: start, keep: false });
        dispatch({ type: "load", build: idea.make(), keep: true });
        setWelcome(false);
        say(start && start.pieces.length ? `Here's a ${idea.name.toLowerCase()}. Undo brings your build back.` : `Here's a ${idea.name.toLowerCase()}. Make it yours!`);
        return;
      }
      if (start && start.pieces.length) {
        dispatch({ type: "load", build: start, keep: false });
        setWelcome(false);
        if (shared) say("Here's a build someone shared with you. Make it yours!");
      } else {
        setWelcome(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [say]);

  // Keep the build between visits.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(toPacked(build)));
    } catch {
      /* storage full or blocked: not worth bothering anyone about */
    }
  }, [build, ready]);

  useEffect(() => setMuted(muted), [muted]);

  const gravityOn = hist.fall;
  const toggleGravity = () => {
    const on = !gravityOn;
    dispatch({ type: "gravity", on, apply: true });
    try {
      localStorage.setItem(GRAVITY_KEY, on ? "on" : "off");
    } catch {
      /* fine, it just won't be remembered */
    }
    say(on ? "Gravity on. Things fall and tip over, like real snacks." : "Gravity off. Things stay right where you put them, even in mid-air.");
  };

  const sel = useMemo(() => build.pieces.find((p) => p.id === selected) ?? null, [build, selected]);

  /* Taps on the plate or a piece. Kept in a ref so the 3D scene never re-renders just for new handlers. */
  const latest = useRef({ build, tool, seed });
  const quietTap = useRef(0);
  useLayoutEffect(() => {
    latest.current = { build, tool, seed };
  }, [build, tool, seed]);

  /* What a tap does. Fingers are bigger than the pieces, so a Bissli aimed near a Bamba goes into
     that Bamba, and a Bamba aimed near a Bissli goes on its end, even if the tap just missed. */
  const act = useCallback(
    (tapped: Hit, at?: TapAt) => {
      const { build: b, tool: t, seed: sd } = latest.current;
      let hit = tapped;
      const a = api.current;
      if (t.mode === "add" && at && a) {
        const k = b.pieces.find((p) => p.id === hit.target)?.kind;
        if (isRod(t.item.kind) && k !== "bamba") {
          hit = a.near(at.x, at.y, at.touch ? 64 : 30, ["bamba"]) ?? hit;
        } else if (t.item.kind === "bamba" && !(k && isRod(k))) {
          hit = a.near(at.x, at.y, at.touch ? 44 : 22, ["twisty", "stick", "curly"]) ?? hit;
        }
      }
      setHover(null);
      setMenu(false);
      setShareMenu(false);
      if (t.mode === "hand") {
        setSelected(hit.target === PLATE ? null : hit.target);
        return;
      }
      if (t.mode === "snap") {
        if (hit.target === PLATE) return say("Tap a Bissli right where you want it to snap.");
        const r = snap(b, hit.target, hit.point);
        if (isFail(r)) {
          nope();
          return say(r.error);
        }
        dispatch({ type: "commit", build: r.build });
        crunch();
        const kind = b.pieces.find((p) => p.id === hit.target)!.kind;
        setBursts((bs) => [...bs.slice(-6), { id: Date.now(), at: r.at, color: CRUMB[kind] }]);
        setSelected(hit.target);
        say(r.spare ? "Snap! The broken bit is in your tray." : "Snap! That end fell off.");
        return;
      }
      const piece = place(b, t.item, hit, sd);
      if (isFail(piece)) {
        nope();
        return say(piece.error);
      }
      setSeed((x) => (x + 389) % 1000);
      dispatch({ type: "commit", build: addPiece(b, piece, t.item) });
      if (isRod(piece.kind) && piece.parent) squish();
      else pop();
      // on a phone the piece panel would cover the build and the next tap, so keep adding; Select opens it
      setSelected(at?.touch ? null : piece.id);
      // a snapped bit is used up; go back to the full-size version of it
      if (t.item.spareId) setTool({ mode: "add", item: { kind: t.item.kind } });
    },
    [say],
  );

  const onTap = useCallback(
    (hit: Hit, at?: TapAt) => {
      // the click that ends a drag isn't a tap
      if (performance.now() - quietTap.current < 350) return;
      act(hit, at);
    },
    [act],
  );

  /* A tap on the empty background: if a finger was close enough to something to mean it, act on that. */
  const onMiss = useCallback(
    (at: TapAt) => {
      if (msSince(quietTap.current) < 350) return;
      const { tool: t, build: b } = latest.current;
      const a = api.current;
      if (t.mode !== "add" || !a) return;
      const kinds: Kind[] = isRod(t.item.kind) ? ["bamba"] : t.item.kind === "bamba" ? ["twisty", "stick", "curly"] : [];
      const hit = kinds.length ? a.near(at.x, at.y, at.touch ? (isRod(t.item.kind) ? 64 : 44) : 30, kinds) : null;
      if (hit && b.pieces.length) act(hit, at);
    },
    [act],
  );

  const onHover = useCallback((hit: Hit | null) => {
    setHover((h) => {
      if (!hit || !h) return hit;
      if (h.target === hit.target && vec(h.point).distanceTo(vec(hit.point)) < 0.04) return h;
      return hit;
    });
  }, []);

  /* ── Drag and drop, like building blocks ──
   * Press a piece and drag it (mouse), or hold it a moment (touch), to pick it up with
   * everything stuck on it. Drop it into a Bamba, on a Bissli's end, or on the plate.
   * Drag a snack up out of the tray to drop a new one exactly where you want it. */
  const carry = useRef<Carry | null>(null);
  const [carrying, setCarrying] = useState<{ build?: Build; ghost?: Piece | null; ids?: Set<string> } | null>(null);

  const lift = useCallback((c: Carry) => {
    c.live = true;
    api.current?.orbit(false);
    navigator.vibrate?.(12);
    setHover(null);
    setMenu(false);
    setShareMenu(false);
    if (c.what === "piece") {
      setSelected(null);
      setCarrying({ build: c.origin, ids: c.ids });
    } else setCarrying({ ghost: null });
  }, []);

  const follow = useCallback((x: number, y: number) => {
    const c = carry.current;
    const a = api.current;
    if (!c || !c.live || !a) return;
    const level = (h: number): Hit | null => {
      const p = a.onLevel(x, y, h);
      return p ? { target: PLATE, point: p, normal: [0, 1, 0] } : null;
    };
    if (c.what === "piece") {
      let hit = a.pick(x, y, c.ids);
      // a whole model slides along at the height it was picked up; a single piece lies on the plate
      if (c.ids.size > 1 && (!hit || hit.target === PLATE)) hit = level(c.grab[1]);
      else if (!hit) hit = level(0);
      if (!hit) return;
      const r = moveTo(c.origin, c.id, hit, c.grab);
      if (!isFail(r)) {
        c.preview = r;
        setCarrying({ build: r, ids: c.ids });
      }
    } else {
      let hit = a.pick(x, y) ?? level(0);
      // the same reach as a tap: a Bissli carried near a Bamba is shown going into it
      const b = latest.current.build;
      const k = hit && b.pieces.find((p) => p.id === hit!.target)?.kind;
      if (isRod(c.item.kind) && k !== "bamba") hit = a.near(x, y, c.touch ? 64 : 30, ["bamba"]) ?? hit;
      else if (c.item.kind === "bamba" && !(k && isRod(k))) hit = a.near(x, y, c.touch ? 44 : 22, ["twisty", "stick", "curly"]) ?? hit;
      const p = hit ? place(b, c.item, hit, c.seed) : null;
      c.preview = p && !isFail(p) ? p : null;
      setCarrying({ ghost: c.preview });
    }
  }, []);

  const drop = useCallback(
    (commitIt: boolean) => {
      const c = carry.current;
      carry.current = null;
      if (!c) return;
      if (c.what === "piece") clearTimeout(c.timer);
      api.current?.orbit(true);
      setCarrying(null);
      if (!c.live) return;
      quietTap.current = performance.now();
      if (!commitIt) return;
      // a long press that never went anywhere was just a slow tap (kids hold on): do what a tap does
      if (c.what === "piece" && !c.moved) {
        act(c.hit, { x: c.x, y: c.y, touch: c.touch });
        return;
      }
      if (c.what === "piece") {
        if (!c.preview) return;
        dispatch({ type: "commit", build: c.preview });
        setSelected(c.id);
        if (c.preview.pieces.find((p) => p.id === c.id)?.parent) squish();
        else pop();
        return;
      }
      if (!c.preview) return say("Drop it on a Bamba or on the plate.");
      dispatch({ type: "commit", build: addPiece(latest.current.build, c.preview, c.item) });
      setSeed((x) => (x + 389) % 1000);
      setSelected(c.touch ? null : c.preview.id);
      setTool({ mode: "add", item: { kind: c.item.kind } });
      if (isRod(c.preview.kind) && c.preview.parent) squish();
      else pop();
    },
    [say, act],
  );

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const c = carry.current;
      if (!c) return;
      const dx = e.clientX - c.x;
      const dy = e.clientY - c.y;
      if (!c.live) {
        if (c.what === "piece") {
          // on a touch screen a quick swipe turns the camera; only a hold picks the piece up
          if (c.touch) {
            if (Math.hypot(dx, dy) > 10) drop(false);
            return;
          }
          if (Math.hypot(dx, dy) < 5) return;
        } else {
          // out of the tray: upwards picks the snack up, sideways scrolls the tray
          const upwards = dy < -12 && -dy > Math.abs(dx) * 0.5;
          if (!upwards) {
            if (Math.hypot(dx, dy) > 16) drop(false);
            return;
          }
        }
        lift(c);
      }
      if (c.what === "piece" && !c.moved) {
        if (Math.hypot(dx, dy) < 12) return;
        c.moved = true;
      }
      follow(e.clientX, e.clientY);
    };
    const up = () => drop(true);
    const cancel = () => drop(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [lift, follow, drop]);

  const onPress = useCallback(
    (hit: Hit, e: PointerEvent) => {
      const { build: b } = latest.current;
      if (!b.pieces.some((p) => p.id === hit.target)) return;
      const touch = e.pointerType !== "mouse";
      const c: Carry = {
        what: "piece",
        id: hit.target,
        ids: subtree(b, hit.target),
        grab: hit.point,
        hit,
        moved: false,
        origin: b,
        x: e.clientX,
        y: e.clientY,
        touch,
        live: false,
        preview: null,
        timer: 0,
      };
      if (touch) {
        c.timer = window.setTimeout(() => {
          if (carry.current === c) lift(c);
        }, 320);
      } else api.current?.orbit(false); // with a mouse, dragging a piece never turns the camera
      carry.current = c;
    },
    [lift],
  );

  const startFromTray = (item: Item) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    carry.current = { what: "new", item, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse", live: false, preview: null, seed: latest.current.seed };
  };

  /* Tapping a snack in the tray picks it. With a Bamba selected, a Bissli goes straight into it,
     at a free spot facing you, and the Bamba stays selected so the next tap adds another. */
  const chooseItem = (item: Item) => {
    if (msSince(quietTap.current) < 350) return; // the end of a drag out of the tray
    setTool({ mode: "add", item });
    if (!sel || sel.kind !== "bamba" || !isRod(item.kind)) return;
    const host = sel;
    const q = quat(host.q);
    const u = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const v = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const cam = api.current?.camera.position.clone() ?? new THREE.Vector3(0, 3, 8);
    const used = build.pieces.filter((p) => p.parent === host.id).map((p) => vec(p.pin ?? p.p));
    let best: Hit | null = null;
    let bestScore = -Infinity;
    for (const off of [0, -0.3, 0.3, -0.6, 0.6]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const h = surfaceOf(host, off, arr(u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))));
        if (!h) continue;
        const P = vec(h.point);
        const N = vec(h.normal);
        let crowd = 0;
        for (const U of used) crowd += Math.max(0, 0.55 - U.distanceTo(P)) * 6;
        const score = N.dot(cam.clone().sub(P).normalize()) + 0.3 * N.y - crowd;
        if (score > bestScore) {
          bestScore = score;
          best = h;
        }
      }
    }
    const piece = best && place(build, item, best, seed);
    if (!piece || isFail(piece)) {
      nope();
      return say(piece && isFail(piece) ? piece.error : "No room on that Bamba. Try another one!");
    }
    setSeed((x) => (x + 389) % 1000);
    dispatch({ type: "commit", build: addPiece(build, piece, item) });
    squish();
    if (item.spareId) setTool({ mode: "add", item: { kind: item.kind } });
    say(`In it goes! Tap ${SHORT[item.kind]} again for another, or drag it where you like.`);
  };

  const onReady = useCallback((a: SceneApi) => {
    api.current = a;
  }, []);

  const handlers = useMemo(() => ({ onTap, onMiss, onHover, onPress }), [onTap, onMiss, onHover, onPress]);

  // A see-through preview of what a tap would add (mouse only).
  const ghost = useMemo(() => {
    if (!hover || tool.mode !== "add") return null;
    const p = place(build, tool.item, hover, seed);
    return isFail(p) ? null : p;
  }, [hover, tool, build, seed]);

  const marker = useMemo(() => {
    if (!hover || tool.mode !== "snap" || hover.target === PLATE) return null;
    const s = build.pieces.find((p) => p.id === hover.target);
    if (!s || !isRod(s.kind)) return null;
    const { base, d } = rodEnds(s);
    const lo = (s.parent ? s.slide ?? 0 : 0) + 0.3;
    const hi = s.len - 0.3;
    if (hi <= lo) return null;
    const t = Math.min(hi, Math.max(lo, vec(hover.point).sub(base).dot(d)));
    return { p: [base.x + d.x * t, base.y + d.y * t, base.z + d.z * t] as V3, q: s.q as Q4, kind: s.kind as Rod };
  }, [hover, tool, build]);

  /* ── Actions ── */

  const commit = (b: Build, key?: string) => dispatch({ type: "commit", build: b, key });

  /* Turning by degrees: the slider measures from where the piece was when you started
     turning it, so dragging back to 0° puts it back exactly. Any other change starts afresh. */
  const [turn, setTurn] = useState<{ id: string; base: Build; deg: number } | null>(null);
  const turning = sel && turn && turn.id === sel.id && hist.key === `tn${sel.id}` ? turn : null;
  const turnTo = (deg: number) => {
    if (!sel) return;
    const base = turning ? turning.base : build;
    const after = spin(base, sel.id, (deg * Math.PI) / 180);
    commit(after, `tn${sel.id}`);
    setTurn({ id: sel.id, base, deg });
  };

  const viewDir = (): V3 => {
    const v = new THREE.Vector3();
    api.current?.camera.getWorldDirection(v);
    return [v.x, v.y, v.z];
  };

  const loadBuild = (b: Build, text?: string) => {
    dispatch({ type: "load", build: b, keep: true });
    setSelected(null);
    setMenu(false);
    setShareMenu(false);
    setWelcome(false);
    pop();
    if (text) say(text);
  };

  const removeSelected = useCallback(() => {
    const { build: b } = latest.current;
    if (!selected) return;
    dispatch({ type: "commit", build: remove(b, selected) });
    setSelected(null);
    pop();
  }, [selected]);

  // Keyboard, for grown-ups on laptops.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" && (e.target as HTMLInputElement).type !== "range") return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
      } else if ((e.key === "Backspace" || e.key === "Delete") && selected) {
        e.preventDefault();
        removeSelected();
      } else if (e.key === "Escape") {
        setSelected(null);
        setMenu(false);
        setShareMenu(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, removeSelected]);

  /** A picture of the build as it is on screen, with a small credit in the corner. */
  async function snapPhoto() {
    const gl = api.current?.gl;
    if (!gl) return null;
    setSelected(null);
    setHover(null);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const src = gl.domElement;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#fbfbfd";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    const scale = out.width / 1000;
    ctx.font = `600 ${Math.round(22 * scale)}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`;
    ctx.fillStyle = "rgba(128,128,128,0.85)";
    ctx.textAlign = "right";
    ctx.fillText("Built with BamBot Snack Builder", out.width - 24 * scale, out.height - 24 * scale);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
    return blob && new File([blob], "my-bamba-build.png", { type: "image/png" });
  }

  function savePhoto(file: File) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function takePhoto() {
    if (busy) return;
    setBusy(true);
    const file = await snapPhoto();
    setBusy(false);
    if (!file) return say("Couldn't take the photo. Try again?");
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "My Bamba build" });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    savePhoto(file);
    say("Photo saved.");
  }

  /* ── Sharing a build: the link opens the exact same build for whoever taps it ── */
  const SHARE_TEXT = "Look what I built out of Bamba and Bissli! Tap to see it in 3D and build your own:";
  const buildLink = async () => `${location.origin}/build#b=${await packForLink(build)}`;

  async function copyLink(url?: string) {
    try {
      await navigator.clipboard.writeText(url ?? (await buildLink()));
      say("Link copied. Anyone who opens it sees your build.");
    } catch {
      say("Couldn't copy the link.");
    }
  }

  /** The best share there is: the photo and the link together, through the phone's share sheet. */
  async function sharePhotoAndLink() {
    setShareMenu(false);
    if (!build.pieces.length) return say("Build something first!");
    if (busy) return;
    setBusy(true);
    const [file, url] = await Promise.all([snapPhoto(), buildLink()]);
    setBusy(false);
    const text = `${SHARE_TEXT} ${url}`;
    if (file && navigator.canShare?.({ files: [file], text })) {
      try {
        await navigator.share({ files: [file], text, title: "My Bamba build" });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "My Bamba build", text: SHARE_TEXT, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    // a computer with no share sheet: keep the photo and put the link on the clipboard
    if (file) savePhoto(file);
    await copyLink(url);
  }

  async function shareWhatsApp() {
    setShareMenu(false);
    if (!build.pieces.length) return say("Build something first!");
    const url = await buildLink();
    window.open(`https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${url}`)}`, "_blank", "noopener");
  }

  /* ── Bits of UI ── */

  const hint = carrying
    ? "Drop it into a Bamba, on the end of a Bissli, or on the plate."
    : tool.mode === "hand"
      ? `Tap a piece to change it. ${MOVE_HINT}`
      : tool.mode === "snap"
        ? "Tap a Bissli right where you want it to snap."
        : tool.item.kind === "bamba"
          ? `Tap the plate or a Bissli's end to add a Bamba. ${MOVE_HINT}`
          : tool.item.kind === "ring"
            ? "Tap a Bamba for an eye, or a Bissli for a wheel."
            : `Tap a Bamba to push the ${SHORT[tool.item.kind]} in. ${MOVE_HINT}`;

  const range = sel ? slideRange(build, sel) : null;
  const onRodHost = sel?.kind === "ring" && sel.parent && isRod(build.pieces.find((p) => p.id === sel.parent)?.kind ?? "bamba");
  const isAdd = (k: Kind) => tool.mode === "add" && tool.item.kind === k && !tool.item.spareId;

  return (
    <div
      className="fixed inset-0 touch-none select-none overflow-hidden text-[var(--ink)]"
      style={{ background: "radial-gradient(120% 90% at 50% 35%, var(--surface) 0%, var(--bg) 75%)" }}
    >
      <Scene
        pieces={carrying?.build?.pieces ?? build.pieces}
        ghost={carrying ? carrying.ghost ?? null : ghost}
        marker={carrying ? null : marker}
        selected={carrying ? null : selected}
        lifted={carrying?.ids ?? null}
        bursts={bursts}
        handlers={handlers}
        onReady={onReady}
      />

      {/* top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-5">
        <Link href="/" className={`pointer-events-auto flex h-12 items-center gap-2 rounded-full pl-2 pr-3 sm:pr-4 ${glass}`} aria-label="Back to BamBot">
          <CaretLeft size={18} weight="bold" className="text-[var(--muted)]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/bambot-128.png" alt="" width={28} height={28} className="h-7 w-7" />
          <span className="hidden leading-tight sm:block">
            <span className="block text-[15px] font-semibold tracking-tight">Snack Builder</span>
            <span className="block text-xs text-[var(--muted)]">Bamba + Bissli. No crumbs.</span>
          </span>
        </Link>
        <div className={`pointer-events-auto flex items-center rounded-full p-1 ${glass}`}>
          <IconButton label="Undo" onClick={() => dispatch({ type: "undo" })} disabled={!hist.past.length}>
            <ArrowCounterClockwise size={20} />
          </IconButton>
          <IconButton label="Redo" onClick={() => dispatch({ type: "redo" })} disabled={!hist.future.length}>
            <ArrowClockwise size={20} />
          </IconButton>
          <IconButton
            label="Start over"
            onClick={() => loadBuild(starterBuild(), "Fresh plate. Undo brings your build back.")}
            disabled={build.pieces.length <= 1 && !build.spares.length}
          >
            <Broom size={20} />
          </IconButton>
          <IconButton
            label="Ideas"
            onClick={() => {
              setShareMenu(false);
              setMenu((m) => !m);
            }}
          >
            <Sparkle size={20} />
          </IconButton>
          <IconButton label="Take a photo" onClick={takePhoto} disabled={busy}>
            <Camera size={20} />
          </IconButton>
          <IconButton
            label="Share your build"
            onClick={() => {
              setMenu(false);
              setShareMenu((m) => !m);
            }}
          >
            <ShareNetwork size={20} />
          </IconButton>
        </div>
      </header>

      {/* ideas menu */}
      <AnimatePresence>
        {menu && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className={`absolute right-3 top-[72px] z-20 w-60 rounded-[20px] p-2 sm:right-5 sm:top-[84px] ${glass}`}
          >
            <p className="px-3 pb-1 pt-2 text-xs font-medium text-[var(--muted)]">Start from an idea</p>
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => loadBuild(t.make(), `Here's a ${t.name.toLowerCase()}. Undo brings your build back.`)}
                className="block w-full rounded-[14px] px-3 py-2.5 text-left text-[15px] font-medium hover:bg-[var(--surface-2)]"
              >
                {t.name}
              </button>
            ))}
            <div className="my-1 h-px bg-[var(--line)]" />
            <button
              type="button"
              onClick={() => loadBuild(starterBuild(), "Fresh plate. Undo brings your build back.")}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--surface-2)]"
            >
              <Broom size={18} /> Start over
            </button>
            <button
              type="button"
              onClick={() => setMute((m) => !m)}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--surface-2)]"
            >
              {muted ? <SpeakerSlash size={18} /> : <SpeakerHigh size={18} />} Sound {muted ? "off" : "on"}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={gravityOn}
              onClick={toggleGravity}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--surface-2)]"
            >
              {gravityOn ? <ArrowFatLinesDown size={18} /> : <Balloon size={18} />} Gravity {gravityOn ? "on" : "off"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* share menu */}
      <AnimatePresence>
        {shareMenu && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className={`absolute right-3 top-[72px] z-20 w-64 rounded-[20px] p-2 sm:right-5 sm:top-[84px] ${glass}`}
          >
            <p className="px-3 pb-1 pt-2 text-xs font-medium text-[var(--muted)]">Show it off. The link opens your build in 3D.</p>
            <button type="button" onClick={sharePhotoAndLink} disabled={busy} className={shareItem}>
              <ImageSquare size={18} /> Send photo + link
            </button>
            <button type="button" onClick={shareWhatsApp} className={shareItem}>
              <WhatsappLogo size={18} /> WhatsApp
            </button>
            <button
              type="button"
              onClick={() => {
                setShareMenu(false);
                if (!build.pieces.length) return say("Build something first!");
                copyLink();
              }}
              className={shareItem}
            >
              <LinkSimple size={18} /> Copy link
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* hint and messages */}
      <div className="pointer-events-none absolute inset-x-0 top-[76px] z-10 flex flex-col items-center gap-2 px-4 sm:top-24">
        <AnimatePresence mode="popLayout">
          {toast && (
            <motion.p
              key={toast.id}
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="max-w-sm rounded-[20px] bg-[var(--ink)] px-4 py-2.5 text-center text-sm font-medium text-[var(--bg)] shadow-lg"
            >
              {toast.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* bottom: the selected piece, then the tray */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:p-5">
        {!welcome && (!sel || carrying) && <p className="rounded-full bg-[var(--glass)] px-4 py-2 text-center text-[13px] text-[var(--muted)] backdrop-blur-xl">{hint}</p>}
        <AnimatePresence>
          {sel && (
            <motion.div
              key="panel"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2 }}
              className={`w-full max-w-md rounded-[20px] p-3 ${glass}`}
            >
              <div className="flex items-center justify-between gap-2 pl-1">
                <p className="text-[15px] font-semibold tracking-tight">
                  {NAMES[sel.kind]}
                  {isRod(sel.kind) && <span className="ml-2 text-xs font-normal text-[var(--muted)]">{toCm(sel.len).toFixed(1)} cm</span>}
                </p>
                <div className="flex items-center">
                  {sel.parent && !onRodHost && (
                    <>
                      <IconButton label="Lean left" onClick={() => commit(tilt(build, sel.id, viewDir(), -0.21), `tl${sel.id}`)}>
                        <ArrowArcLeft size={20} />
                      </IconButton>
                      <IconButton label="Lean right" onClick={() => commit(tilt(build, sel.id, viewDir(), 0.21), `tr${sel.id}`)}>
                        <ArrowArcRight size={20} />
                      </IconButton>
                    </>
                  )}
                  <IconButton label="Remove (and what's stuck on it)" onClick={removeSelected}>
                    <Trash size={20} />
                  </IconButton>
                  <IconButton label="Done" onClick={() => setSelected(null)}>
                    <X size={20} />
                  </IconButton>
                </div>
              </div>
              {range && sel.slide !== undefined && (
                <label className="mt-1 block px-1">
                  <span className="flex justify-between text-xs text-[var(--muted)]">
                    <span>{range.label}</span>
                    <span>{range.label === "Slide along" ? "" : sel.slide < range.min + (range.max - range.min) * 0.3 ? "Just in" : sel.slide > range.min + (range.max - range.min) * 0.75 ? "All the way" : "Snug"}</span>
                  </span>
                  <input
                    type="range"
                    min={range.min}
                    max={range.max}
                    step={0.01}
                    value={sel.slide}
                    aria-label={range.label}
                    onChange={(e) => commit(setSlide(build, sel.id, Number(e.target.value)), `sl${sel.id}`)}
                    className="mt-1 w-full accent-[var(--accent)]"
                  />
                </label>
              )}
              <label className="mt-1 block px-1">
                <span className="flex justify-between text-xs text-[var(--muted)]">
                  <span className="flex items-center gap-1">
                    <ArrowsClockwise size={13} />
                    {!sel.parent && subtree(build, sel.id).size > 1 ? "Turn the whole build" : sel.parent ? "Turn on its stick" : "Turn"}
                  </span>
                  <span className="tabular-nums">{turning?.deg ?? 0}°</span>
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={turning?.deg ?? 0}
                  aria-label="Turn, in degrees"
                  onChange={(e) => turnTo(Number(e.target.value))}
                  className="mt-1 w-full accent-[var(--accent)]"
                />
              </label>
            </motion.div>
          )}
        </AnimatePresence>

        <nav aria-label="Snacks and tools" className={`flex max-w-full touch-pan-x items-center gap-1 overflow-x-auto rounded-[28px] p-1.5 [scrollbar-width:none] ${glass}`}>
          <TrayButton active={tool.mode === "hand"} onClick={() => setTool({ mode: "hand" })} label="Select">
            <HandPointing size={24} />
          </TrayButton>
          <TrayButton active={tool.mode === "snap"} onClick={() => setTool({ mode: "snap" })} label="Snap">
            <Scissors size={24} />
          </TrayButton>
          <span className="mx-1 h-10 w-px shrink-0 bg-[var(--line)]" />
          {ITEMS.map((k) => (
            <TrayButton
              key={k}
              active={isAdd(k)}
              onClick={() => chooseItem({ kind: k })}
              onPointerDown={startFromTray({ kind: k })}
              label={SHORT[k]}
            >
              <Thumb kind={k} thumbs={thumbs} />
            </TrayButton>
          ))}
          {build.spares.length > 0 && <span className="mx-1 h-10 w-px shrink-0 bg-[var(--line)]" />}
          {build.spares.slice(-8).map((s) => (
            <TrayButton
              key={s.id}
              active={tool.mode === "add" && tool.item.spareId === s.id}
              onClick={() => chooseItem({ kind: s.kind, len: s.len, spareId: s.id })}
              onPointerDown={startFromTray({ kind: s.kind, len: s.len, spareId: s.id })}
              label={`${toCm(s.len).toFixed(1)} cm`}
            >
              <Thumb kind={s.kind} len={s.len} thumbs={thumbs} />
            </TrayButton>
          ))}
        </nav>
      </div>

      {/* hello */}
      <AnimatePresence>
        {welcome && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/25 p-5 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: 24, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              className="w-full max-w-sm rounded-[28px] bg-[var(--bg)] p-6 shadow-2xl"
            >
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--accent)]">Snack Builder</p>
              <h1 className="mt-2 text-[26px] font-semibold leading-[1.1] tracking-tight">Remember building animals out of Bamba and Bissli?</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-[var(--muted)]">Now you can do it without the crumbs on the couch.</p>
              <ol className="mt-5 space-y-3 text-[15px]">
                {[
                  "Pick a Bissli from the tray and tap a Bamba to push it in. Or drag it straight out of the tray.",
                  "Tap the end of a Bissli to put another Bamba on it.",
                  "Drag any piece to move it (on a phone, hold it first). Too long? Snap it.",
                ].map((s, i) => (
                  <li key={s} className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                      {i + 1}
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    loadBuild(starterBuild());
                    setTool({ mode: "add", item: { kind: "curly" } });
                  }}
                  className="h-12 rounded-full bg-[var(--accent)] text-[15px] font-semibold text-[var(--accent-ink)] transition active:scale-[0.98]"
                >
                  Start building
                </button>
                <button
                  type="button"
                  onClick={() => loadBuild(TEMPLATES[0].make(), "Here's a dog. Pull it apart, or make it yours.")}
                  className="h-12 rounded-full bg-[var(--surface-2)] text-[15px] font-semibold transition active:scale-[0.98]"
                >
                  Show me a dog
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
