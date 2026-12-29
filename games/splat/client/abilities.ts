import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import { ABILITIES, abilityOf } from "../abilities.ts";
import type { PaintState, Player, Thing } from "../schema.ts";
import { TRICK, TRICK_COLOR } from "./tricks.ts";
import type { Place } from "./view.ts";

/** How high and wide the barrel is that somebody hides in. */
const DRUM = { r: 0.5, h: 1.5 };
interface Shown { obj: THREE.Group; own: THREE.Material[]; spin?: THREE.Object3D; x: number; y: number; z: number }

/** Draws abilities: what lies on the field, what they put into the world, and what people wear. */
export class AbilityView {
  private scene: THREE.Object3D;
  private loot = new Map<string, Shown>();
  private things = new Map<string, Shown>();
  private worn = new Map<string, Shown>();
  private geo = {
    ball: new THREE.SphereGeometry(1, 18, 12), disc: new THREE.CylinderGeometry(1, 1, 0.08, 24), flat: new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), cone: new THREE.ConeGeometry(1, 1, 10).rotateX(Math.PI / 2),
    drum: new THREE.CylinderGeometry(DRUM.r, DRUM.r, DRUM.h, 20).translate(0, DRUM.h / 2, 0), hoop: new THREE.CylinderGeometry(DRUM.r + 0.03, DRUM.r + 0.03, 0.08, 20), rope: new THREE.CylinderGeometry(0.03, 0.03, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5),
  };
  private icons: (THREE.SpriteMaterial | undefined)[] = [];
  private yellow = solid({ color: "#ffd23f", roughness: 0.35 }); private orange = solid({ color: "#ff8a2a", roughness: 0.4 }); private dark = solid({ color: "#20263a", roughness: 0.4 });
  private steel = solid({ color: "#7d879c", roughness: 0.4 }); private grey = solid({ color: "#4c5468", roughness: 0.5 }); private brown = solid({ color: "#b07a45", roughness: 0.7 });
  private skin = new THREE.MeshBasicMaterial({ color: "#c9f4ff", transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  private foam = new THREE.MeshBasicMaterial({ color: "#e9fbff", transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  private glass = solid({ color: "#eaf6ff", roughness: 0.05, metalness: 0.6, emissive: "#9fd8ff", emissiveIntensity: 0.35, side: THREE.DoubleSide });
  constructor(scene: THREE.Object3D) { this.scene = scene; }

  private part(to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: [number, number, number], size: [number, number, number] = [1, 1, 1], shadow = true): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    o.position.set(...at); o.scale.set(...size); o.castShadow = shadow && !software; to.add(o);
    return o;
  }
  /** The sign of an ability on a round badge, always facing you. */
  private icon(what: number): THREE.SpriteMaterial {
    let m = this.icons[what];
    if (m) return m;
    const a = abilityOf(what) ?? ABILITIES[0], c = document.createElement("canvas"), g = c.getContext("2d")!, map = new THREE.CanvasTexture(c), img = new Image(), N = (c.width = c.height = 128);
    map.colorSpace = THREE.SRGBColorSpace;
    g.fillStyle = "#1b2348"; g.beginPath(); g.arc(N / 2, N / 2, 63, 0, 7); g.fill(); g.fillStyle = TRICK_COLOR[a]; g.beginPath(); g.arc(N / 2, N / 2, 56, 0, 7); g.fill();
    img.onload = () => { g.drawImage(img, 28, 28, 72, 72); map.needsUpdate = true; };
    img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 24 24" fill="#1b2348" color="#1b2348">${TRICK[a]}</svg>`)}`;
    this.icons[what] = m = new THREE.SpriteMaterial({ map, transparent: true, fog: false });
    return m;
  }

  private build(t: Thing, color: string): Shown {
    const obj = new THREE.Group(), v: Shown = { obj, own: [], x: t.x, y: t.y, z: t.z };
    if (t.kind === "duck") {
      this.part(obj, this.geo.ball, this.yellow, [0, 0.32, 0], [0.34, 0.27, 0.44]); this.part(obj, this.geo.ball, this.yellow, [0, 0.72, 0.2], [0.24, 0.24, 0.24]); this.part(obj, this.geo.cone, this.orange, [0, 0.69, 0.47], [0.11, 0.05, 0.2]);
      this.part(obj, this.geo.cone, this.yellow, [0, 0.45, -0.42], [0.16, 0.12, -0.25]);
      for (const s of [-1, 1]) { this.part(obj, this.geo.ball, this.dark, [s * 0.13, 0.78, 0.38], [0.045, 0.055, 0.045], false); this.part(obj, this.geo.ball, this.yellow, [s * 0.32, 0.36, -0.04], [0.09, 0.17, 0.27]); }
      // Whose it is.
      const own = solid({ color, roughness: 0.3 }); v.own.push(own); this.part(obj, this.geo.disc, own, [0, 0.52, 0.16], [0.21, 0.9, 0.21]);
    } else if (t.kind === "boulder") {
      const own = solid({ color, roughness: 0.18 }), dots = solid({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45), roughness: 0.2 }), ball = new THREE.Group(); v.own.push(own, dots);
      this.part(ball, this.geo.ball, own, [0, 0, 0]);
      for (let i = 0; i < 9; i++) { const up = 1 - (i + 0.5) / 4.5, a = i * 2.4, r = Math.sqrt(1 - up * up); this.part(ball, this.geo.ball, dots, [Math.cos(a) * r * 0.86, up * 0.86, Math.sin(a) * r * 0.86], [0.2, 0.2, 0.2], false); }
      ball.scale.setScalar(t.r); ball.position.y = t.r; ball.rotation.order = "YXZ"; obj.add(ball); v.spin = ball;
    } else if (t.kind === "bubble") { const s = this.part(obj, this.geo.ball, this.skin, [0, 0, 0], [t.r, t.r, t.r], false); s.renderOrder = 3; v.spin = s; }
    else if (t.kind === "soap") {
      const s = this.part(obj, this.geo.flat, this.foam, [0, 0.05, 0], [t.r, 1, t.r], false); s.renderOrder = 2;
      for (let i = 0; i < 14; i++) { const a = i * 2.4, d = t.r * Math.sqrt((i + 0.5) / 14), k = 0.09 + (i % 4) * 0.045; this.part(obj, this.geo.ball, this.skin, [Math.cos(a) * d, k * 0.7, Math.sin(a) * d], [k, k, k], false); }
    } else {
      const own = this.brown.clone(); v.own.push(own); this.part(obj, this.geo.ball, own, [0, 0, 0], [0.3, 0.22, 0.24]);
      this.part(obj, this.geo.ball, this.dark, [0.12, 0.12, 0.15], [0.035, 0.035, 0.035], false); this.part(obj, this.geo.ball, this.dark, [-0.13, 0.05, 0.19], [0.035, 0.035, 0.035], false);
    }
    return v;
  }
  private drum(): Shown {
    const obj = new THREE.Group(); this.part(obj, this.geo.drum, this.steel, [0, 0, 0]);
    for (const y of [0.06, 0.5, 1, DRUM.h - 0.04]) this.part(obj, this.geo.hoop, this.grey, [0, y, 0]);
    return { obj, own: [], x: 0, y: 0, z: 0 };
  }

  /** `hide` is who looks through their own eyes. `puff` is a bit of smoke or steam. */
  update(state: Pick<PaintState, "loot" | "things" | "players">, dt: number, time: number, hide: string, pos: (id: string) => Place | null, puff: (x: number, y: number, z: number, color: string, a?: number) => void): void {
    const drop = (all: Map<string, Shown>, live: (id: string) => boolean) => { for (const [id, v] of all) if (!live(id)) { this.scene.remove(v.obj); for (const m of v.own) m.dispose(); all.delete(id); } };
    drop(this.loot, (id) => state.loot.has(id)); drop(this.things, (id) => state.things.has(id));
    for (const [id, l] of state.loot) {
      let v = this.loot.get(id);
      if (!v) {
        const obj = new THREE.Group(), icon = new THREE.Sprite(this.icon(l.what)), own = new THREE.MeshBasicMaterial({ color: TRICK_COLOR[abilityOf(l.what) ?? "swap"], transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
        icon.scale.setScalar(0.95); this.part(obj, this.geo.flat, own, [0, 0.04, 0], [0.62, 1, 0.62], false).renderOrder = 2; obj.add(icon);
        obj.position.set(l.x, l.z, l.y); this.scene.add(obj); this.loot.set(id, (v = { obj, own: [own], spin: icon, x: l.x, y: l.y, z: l.z }));
      }
      v.spin!.position.y = 1 + Math.sin(time * 2.6 + l.x) * 0.1;
      v.obj.visible = !(l.left > 0 && l.left < 4) || Math.sin(time * 14) > -0.3;
    }
    for (const [id, t] of state.things) {
      let v = this.things.get(id);
      if (!v) { this.things.set(id, (v = this.build(t, colorOf(state.players.get(t.owner))))); this.scene.add(v.obj); }
      const k = 1 - Math.exp(-16 * dt), far = Math.hypot(t.x - v.x, t.y - v.y) > 4, on = t.on ? pos(t.on) : null;
      v.x = far ? t.x : v.x + (t.x - v.x) * k; v.y = far ? t.y : v.y + (t.y - v.y) * k; v.z = far ? t.z : v.z + (t.z - v.z) * k;
      v.obj.position.set(v.x, v.z, v.y);
      if (t.kind === "duck") { v.obj.rotation.set(0, Math.PI / 2 - t.aim, Math.sin(time * 13) * 0.16); v.obj.position.y += Math.abs(Math.sin(time * 13)) * 0.07; if (t.left < 3) v.obj.scale.setScalar(1 + Math.sin(time * 24) * 0.08); }
      else if (t.kind === "boulder") { v.spin!.rotation.y = Math.PI / 2 - t.aim; v.spin!.rotation.x += (dt * 9) / t.r; }
      else if (t.kind === "bubble") { const s = t.r * (1 + Math.sin(time * 3) * 0.008) * Math.min(1, Math.max(0.05, t.left * 5)); v.spin!.scale.setScalar(s); v.obj.visible = t.left > 1.2 || Math.sin(time * 20) > -0.4; }
      else if (t.kind === "soap") v.obj.scale.setScalar(Math.min(1, Math.max(0.05, t.left)));
      else if (on) {
        // Above the head of whoever has it, hotter and hotter.
        const hot = Math.max(0, 1 - t.left / 10), beat = 0.5 + 0.5 * Math.sin(time * (6 + hot * 26)), m = v.own[0] as THREE.MeshLambertMaterial;
        v.obj.visible = t.on !== hide; v.obj.position.set(on.x, on.z + 2.15 + beat * 0.06, on.y); v.obj.rotation.y = time * 2; v.obj.scale.setScalar(1.25 + hot * 0.7 + beat * 0.15); m.emissive.set("#ff3a10"); m.emissiveIntensity = (0.2 + hot * 0.8) * beat;
        if (v.obj.visible && Math.random() < dt * 14) puff(on.x, on.y, on.z + 2.4, "#ffffff");
      }
    }
    const wears = (p: Player | undefined, id: string) => !!p?.alive && id !== hide;
    drop(this.worn, (key) => { const [what, id] = [key[0], key.slice(1)], p = state.players.get(id); return wears(p, id) || (what === "h" && !!p?.alive) ? (what === "b" ? p!.barrel > 0 : what === "m" ? p!.mirror > 0 : p!.hookT > 0) : false; });
    for (const [id, p] of state.players) {
      if (!p.alive) continue;
      const at = pos(id); if (!at) continue;
      const get = (what: string, make: () => Shown) => { let v = this.worn.get(what + id); if (!v) { this.worn.set(what + id, (v = make())); this.scene.add(v.obj); } return v; };
      if (p.barrel > 0 && id !== hide) { const v = get("b", () => this.drum()), moves = Math.hypot(at.x - v.x, at.y - v.y) > 0.004; v.x = at.x; v.y = at.y; v.obj.position.set(at.x, at.z, at.y); v.obj.rotation.z = moves ? Math.sin(time * 16) * 0.09 : 0; }
      if (p.mirror > 0 && id !== hide) { const v = get("m", () => { const obj = new THREE.Group(), d = this.part(obj, this.geo.disc, this.glass, [0, 0, 0], [0.75, 0.5, 0.75], false); d.rotation.x = Math.PI / 2; this.part(obj, this.geo.disc, this.yellow, [0, 0, -0.03], [0.82, 0.4, 0.82], false).rotation.x = Math.PI / 2; return { obj, own: [], x: 0, y: 0, z: 0 }; }); v.obj.position.set(at.x + Math.cos(at.aim) * 0.7, at.z + 0.95, at.y + Math.sin(at.aim) * 0.7); v.obj.rotation.y = Math.PI / 2 - at.aim; v.obj.scale.setScalar(p.mirror < 0.8 && Math.sin(time * 26) < 0 ? 0.85 : 1); }
      if (p.hookT > 0) { const v = get("h", () => { const obj = new THREE.Group(); this.part(obj, this.geo.rope, this.dark, [0, 0, 0], [1, 1, 1], false); return { obj, own: [], x: 0, y: 0, z: 0 }; }); v.obj.position.set(at.x, at.z + 0.95, at.y); const end = new THREE.Vector3(p.hookX, p.hookZ + 0.6, p.hookY); v.obj.lookAt(end); v.obj.scale.z = v.obj.position.distanceTo(end); }
      if (p.blow > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 50) puff(at.x + Math.cos(at.aim) * 0.8, at.y + Math.sin(at.aim) * 0.8, at.z + 1.1, "#e8f6ff", at.aim);
      if (p.spring > 0 && p.air > 0.1 && Math.random() < dt * 30) puff(at.x, at.y, at.z, "#54d6ff");
    }
  }
  /** One of everything, for PaintView.showRare. */
  static samples(): Pick<PaintState, "loot" | "things" | "players"> {
    const at = { x: 0, y: 0, z: 0 }, p = { ...at, alive: true, barrel: 1, mirror: 1, hookT: 1, hookX: 1, hookY: 0, hookZ: 1, blow: 0, spring: 0, color: 0, team: 0 };
    return { players: new Map([["?", p]]), loot: new Map(ABILITIES.map((_, i) => [String(i), { ...at, what: i + 1, left: 0 }])), things: new Map(["duck", "boulder", "bubble", "soap", "potato"].map((kind) => [kind, { ...at, kind, r: 1, aim: 0, left: 9, owner: "?", on: kind === "potato" ? "?" : "" }])) } as unknown as PaintState;
  }
}
