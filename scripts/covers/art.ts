import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { Actor, type Doing } from "../../core/client/actor.ts";
import { loadModels, ModernBody } from "../../core/client/models.ts";
import { still } from "../../core/client/portraits.ts";
import { rim } from "../../core/client/shade.ts";
import { glowMat, toys, type Dyes } from "../../core/client/toys.ts";
import type { GunLook } from "../../core/client/look.ts";

/** Somebody or something in front of the picture of the game. The ground is at y 0, and x runs from -3.3 to 3.3. */
export interface Extra { at: [x: number, y: number, z: number]; size?: number; turn?: [x: number, y: number, z: number];
  /** One of the shared outfits, in a colour, doing something. */ skin?: string; color?: string; doing?: Doing; /** Seconds into it. */ when?: number; run?: number; gun?: Partial<GunLook>;
  /** Or a model: the file, its name, and its colours. */ toy?: [file: string, name: string, dyes?: Dyes];
  /** Or something that a game makes in code: its file, the function, and what to give it. */ own?: [file: string, name: string, ...args: unknown[]] }
export interface Art { /** The colours of the light from behind and of the burst. */ glow: string; dark: string; /** Which part of the picture of the game: its middle (0..1) and how much closer. */ crop?: [x: number, y: number, zoom: number]; cast: Extra[]; confetti?: string[]; rays?: number }

const W = 1280, H = 800;
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** Makes the picture on the box: the game itself behind, and its heroes large in front. Returns a JPEG as a data address. */
export async function compose(shot: string, art: Art): Promise<string> {
  const game = await load(shot); await loadModels();
  const files = new Set(art.cast.flatMap((c) => (c.toy ? [c.toy[0]] : []))); await Promise.all([...files].map((f) => new Promise<void>((ok) => toys(f).whenReady(ok))));
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = c.getContext("2d")!, [cx, cy, zoom] = art.crop ?? [0.5, 0.5, 1];
  // ---- the game, a bit softer to the bottom, where the heroes stand
  const k = Math.max(W / game.width, H / game.height) * zoom, w = game.width * k, h = game.height * k, x = Math.min(0, Math.max(W - w, W / 2 - cx * w)), y = Math.min(0, Math.max(H - h, H / 2 - cy * h));
  g.filter = "saturate(1.25) contrast(1.06) brightness(1.06)"; g.drawImage(game, x, y, w, h); g.filter = "none";
  const soft = Object.assign(document.createElement("canvas"), { width: W, height: H }), s = soft.getContext("2d")!; s.filter = "blur(9px) saturate(1.3)"; s.drawImage(game, x, y, w, h); s.filter = "none"; s.globalCompositeOperation = "destination-in"; const fade = s.createLinearGradient(0, H * 0.42, 0, H * 0.86); fade.addColorStop(0, "#0000"); fade.addColorStop(1, "#000"); s.fillStyle = fade; s.fillRect(0, 0, W, H); g.drawImage(soft, 0, 0);
  // ---- light that bursts out behind them
  g.globalCompositeOperation = "screen"; const mid = [W * 0.5, H * 0.62] as const, r = g.createRadialGradient(...mid, 20, ...mid, W * 0.56); r.addColorStop(0, art.glow); r.addColorStop(0.35, `${art.glow}88`); r.addColorStop(1, "#0000"); g.fillStyle = r; g.fillRect(0, 0, W, H);
  g.globalAlpha = art.rays ?? 0.16; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + 0.1; g.fillStyle = i % 2 ? "#ffffff" : art.glow; g.beginPath(); g.moveTo(...mid); g.lineTo(mid[0] + Math.cos(a) * W, mid[1] + Math.sin(a) * W); g.lineTo(mid[0] + Math.cos(a + 0.13) * W, mid[1] + Math.sin(a + 0.13) * W); g.fill(); } g.globalAlpha = 1;
  g.globalCompositeOperation = "multiply"; const v = g.createRadialGradient(W / 2, H * 0.48, W * 0.3, W / 2, H * 0.5, W * 0.72); v.addColorStop(0, "#fff"); v.addColorStop(1, art.dark); g.fillStyle = v; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over";

  // ---- the heroes
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(19.5, W / H, 0.1, 100);
  renderer.setPixelRatio(2); renderer.setSize(W, H, false); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  camera.position.set(0, 0.7, 12); camera.lookAt(0, 1.62, 0); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
  const key = new THREE.DirectionalLight("#fff1da", 3.2), back = new THREE.DirectionalLight(art.glow, 6), side = new THREE.DirectionalLight(art.glow, 3.5); key.position.set(-4, 7, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4 }); key.shadow.radius = 5; key.shadow.bias = -0.0008; back.position.set(4, 5, -6); side.position.set(-6, 2, -4);
  scene.add(key, back, side, new THREE.HemisphereLight("#dfe6ff", art.dark, 0.9));
  const blank = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([n, f]) => [n, f.def]));
  for (const e of art.cast) {
    let o: THREE.Object3D | null = null;
    if (e.toy) { o = toys(e.toy[0]).make(e.toy[1], e.toy[2] ?? [], true); if (!o) console.warn(`There is no ${e.toy[1]} in ${e.toy[0]}`); }
    else if (e.own) { const [file, name, ...args] = e.own, all = (await import(/* @vite-ignore */ file)) as Record<string, (...a: unknown[]) => THREE.Object3D>; o = all[name](...args); }
    else {
      const skin = { ...blank, ...(SKINS as Record<string, Partial<SkinDef>>)[e.skin ?? "rookie"] } as SkinDef;
      if (e.gun || e.run) {
        const b = new ModernBody(e.color!, skin), aim = Math.PI / 2 - (e.turn?.[1] ?? 0), gun = e.gun ? { color: e.color!, blastRadius: 0, pellets: 1, range: 14, fireRate: 4, ...e.gun } : undefined;
        for (let i = 0; i < 30 + (e.when ?? 0) * 60; i++) b.pose({ ...still, dt: 1 / 60, aim, vx: Math.cos(aim) * (e.run ?? 0), vy: Math.sin(aim) * (e.run ?? 0), bare: !gun, weapon: gun, air: e.doing === "jump" || undefined });
        b.obj.traverse((m) => { if (m instanceof THREE.Mesh) for (const t of [m.material].flat()) rim(t, 0.8); }); o = new THREE.Group(); o.add(b.obj);
      } else { const a = new Actor(e.color!, skin); a.face = e.turn?.[1] ?? 0; for (let i = 0; i < 40; i++) a.update(1 / 60, i / 30); a.do(e.doing ?? ""); for (let t = 0; t < (e.when ?? 0.4); t += 1 / 60) a.update(1 / 60, t * 1.9); o = a.obj; }
      e.turn = [e.turn?.[0] ?? 0, 0, e.turn?.[2] ?? 0];
    }
    if (!o) continue; o.position.set(...e.at); o.scale.setScalar(e.size ?? 1); if (e.turn) o.rotation.set(...e.turn, "YXZ"); o.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = m.material !== glowMat; }); scene.add(o);
  }
  if (art.confetti) { let n = 7; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.2), new THREE.MeshStandardMaterial({ color: art.confetti[i % art.confetti.length], side: THREE.DoubleSide, roughness: 0.5 })); m.position.set((rnd() - 0.5) * 12, rnd() * 5.4 - 0.6, rnd() * 6 - 3); m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); scene.add(m); } }
  renderer.render(scene, camera);
  // A soft shadow lifts them off the picture.
  g.save(); g.shadowColor = art.dark; g.shadowBlur = 34; g.shadowOffsetY = 10; g.drawImage(renderer.domElement, 0, 0, W, H); g.restore();
  const end = g.createLinearGradient(0, H * 0.7, 0, H); end.addColorStop(0, "#0000"); end.addColorStop(1, `${art.dark}b0`); g.fillStyle = end; g.fillRect(0, 0, W, H);
  renderer.dispose(); renderer.forceContextLoss();
  const small = Object.assign(document.createElement("canvas"), { width: 960, height: 600 }), t = small.getContext("2d")!; t.imageSmoothingQuality = "high"; t.drawImage(c, 0, 0, 960, 600);
  return small.toDataURL("image/jpeg", 0.86);
}
