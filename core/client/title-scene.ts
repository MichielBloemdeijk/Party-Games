import * as THREE from "three";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { Actor, type Doing } from "./actor.ts";
import { COLORS } from "./character.ts";
import { Dressing, type Coat, type Tab, type Touched } from "./dressing.ts";
import { menuSounds, tune } from "./menu-sounds.ts";
import { loadModels } from "./models.ts";
import { LANE, PartyPlanet, round, type Place } from "./party-planet.ts";
import { MACHINE, SHOTS, furnish, parts, type Shown } from "./places.ts";

const HOME: Place[] = ["sign", "party", "war", "arcade", "ship", "mirror"];
/** Next to the machine, where you choose a game. */
const BESIDE: [x: number, y: number, z: number, face: number] = [-1.02, 0.26, 1.5, 0.3];
/** Where you stand at every place, and which way you look: from the left (-1) to the right. */
const STAND: Record<Place, [x: number, y: number, z: number, face: number]> = { sign: [0, -0.09, 1.7, 0], party: [-1.75, 0.34, 1.7, 0.18], war: [-1.12, 0.27, -2.2, 1.0], arcade: [-1.55, 0.26, 1.75, 0.35], ship: [-1.9, 0.26, 1.9, 0.3], mirror: [0, 0.43, 0.35, 0], lobby: [0, 0.26, 1, 0] };
const wide = (s: Partial<SkinDef>) => ({ ...Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def])), ...s }) as SkinDef;
/** Next to letters as high as a house everybody is a bit bigger. */
const BIG = 1.32;
/** On an upright phone you stand close by in front of the name, where there is room. */
const CLOSE = 3.1, tall = () => innerHeight > innerWidth, NEAR: [number, number, number, number] = [0, round(0, 10.7), 10.7, 0];
/** A phone or a small tablet gets a lighter picture. */
export const handheld = (): boolean => matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 700;

interface Friend { a: Actor; seat: number; mood: Doing; wait: number; x: number; z: number }
/** Everything behind the title and the main menu: the planet, you, and some friends around the name of the game. */
export class TitleScene {
  readonly world: PartyPlanet;
  private hero: Actor | null = null; private room: Dressing;
  /** Close to the machines, to choose a game. */ private close = false; /** Somebody dragged the machines on, or touched one: this many from the one in front. */ onMachine: (steps: number, go: boolean) => void = () => {}; private shown: Shown | null = null;
  /** Somebody touched a pot of paint, or themselves in front of the mirror. */ onTouch: (t: Touched) => void = () => {};
  private friends: Friend[] = [];
  private last = 0; private look = { color: COLORS[0], skin: wide({}) };
  private ray = new THREE.Raycaster();
  private busy = 0; private thumps = 0;
  /** Very close to your own face, for choosing clothes. */
  private arrive: (() => void) | null = null;
  ready: Promise<void>;

  constructor(canvas: HTMLCanvasElement, start: Place) {
    const w = (this.world = new PartyPlanet(canvas, HOME, start)); furnish(w, HOME); this.room = new Dressing(w); this.aim(); w.cut();
    this.ready = loadModels().then(() => { this.people(); });
    const logo = parts.logo!;
    logo.onLand = (x, y, last) => { menuSounds.thump(this.thumps++ % 10, last); if (w.place !== "sign") return; w.puffs.add(x, y, 0.3, last ? 12 : 7, last ? 2.2 : 1.7, "#ffe9c4"); w.effects.shake(last ? 0.42 : 0.16); this.friends.forEach((f) => { if (Math.abs(f.a.obj.position.x - x) < 3) f.a.poke(6); }); };
    let from: number | null = null;
    canvas.addEventListener("pointerdown", (e) => { from = e.clientX; this.dragged = 0; if (!this.close) this.tap(e.clientX, e.clientY); });
    addEventListener("pointermove", (e) => { if (from === null) return; this.room.spin += (e.clientX - from) * 0.013; if (this.close) { parts.arcade!.drag((e.clientX - from) / innerWidth * 2.6); this.dragged += Math.abs(e.clientX - from); } from = e.clientX; });
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, (e) => { if (from !== null && this.close) this.let(e as PointerEvent); from = null; });
    addEventListener("resize", () => { this.aim(); w.cut(); });
  }
  private people(): void {
    const w = this.world, all = Object.values(SKINS).map(wide), used = COLORS.indexOf(this.look.color), bright = COLORS.filter((c, i) => i !== used && !["#a1887f", "#dce775", "#f1f3f8"].includes(c)), color = (i: number) => bright[(Math.max(0, used) + i) % bright.length];
    this.hero = new Actor(this.look.color, this.look.skin); w.scene.add(this.hero.obj);
    this.room.enter(this.look.color, this.look.skin, this.hero);
    // Who sits on the letters, and who dances in front of them.
    const who: [seat: number, skin: number, x: number, z: number, mood: Doing][] = [[2, 4, -0.1, 0, "sit"], [3, 9, 0.15, 0, "sit"], [-1, 2, -5.0, 1.6, "groove"], [-1, 7, -2.6, 2.3, "groove"], [-1, 10, 2.7, 2.2, "groove"], [-1, 6, 5.0, 1.5, "groove"]];
    who.forEach(([seat, skin, x, z, mood], i) => { const a = new Actor(color(i), all[skin % all.length]); a.obj.scale.setScalar(BIG); a.obj.position.set(x, seat < 0 ? round(x, z) : 0, z); a.face = -x * 0.05; a.do(mood); w.site("sign").root.add(a.obj); this.friends.push({ a, seat, mood, wait: 2 + i * 1.3, x, z }); });
    this.stand();
  }
  wear(color: string, skin: SkinDef): void {
    this.look = { color, skin }; this.world.paint.color.set(color);
    this.room.wear(color, skin, this.world.place === "mirror" && !this.world.moving);
  }
  private dragged = 0;
  /** After a swipe the nearest machine comes to the front. A tap brings the one you touched, or starts it. */
  private let(e: PointerEvent): void {
    if (this.dragged > 12) { this.onMachine(parts.arcade!.dragged(), false); return; }
    this.ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), this.world.camera);
    const steps = parts.arcade!.hit(this.ray.ray); if (steps !== null) this.onMachine(steps, !steps);
  }
  /** Comes close to the machines, or goes back. */
  browse(on: boolean): void { this.close = on; if (!on) parts.arcade!.rest(); this.world.ease = 4; this.aim(); if (this.world.place === "arcade") this.stand(); }
  /** Brings a game of this list to the front. */
  pick(list: readonly Shown[], i: number, at = false): void { const other = list[i] !== this.shown; this.shown = list[i]; parts.arcade!.show(list, i, at); if (other && this.hero && this.close && !this.busy) { this.hero.poke(4); this.hero.do((["jump", "cheer", "wave", "spin"] as const)[i % 4]); } }
  /** What you are choosing in the dressing room. */
  choose(tab: Tab, coat: Coat): void { this.room.choose(tab, coat); this.world.ease = 5; this.aim(); }
  /** The name falls out of the sky. */
  open(): void { this.thumps = 0; parts.logo!.reset(); }
  /** Somebody pressed start. */
  start(): void {
    const w = this.world; menuSounds.start(); parts.logo!.bounce(6.5); w.effects.shake(0.3);
    for (const x of [-5, 0, 5]) w.effects.confetti(x, 3.5, 2.4, 50, { speed: 7, up: 8 });
    for (const f of this.friends) f.a.do(f.seat < 0 ? "jump" : "sit"); this.hero?.do("jump");
  }
  /** Goes to a place. `then` happens when you are there. */
  to(place: Place, then?: () => void, jump = false): void {
    const w = this.world, way = place === w.place ? 0 : w.go(place, jump); this.aim(); this.arrive = then ?? null; this.room.spin = 0;
    if (!way || jump) { this.stand(); if (!w.moving) { this.arrive?.(); this.arrive = null; } if (jump) w.cut(); return; }
    menuSounds.roll(); this.hero?.do(""); this.busy = 0.01; w.ease = 3.2;
  }
  private stand(): void { if (!this.hero) return; const [x, y, z, face] = this.world.place === "sign" && tall() ? NEAR : this.close && this.world.place === "arcade" ? BESIDE : STAND[this.world.place]; this.hero.obj.position.set(x, y, z); this.hero.face = face; this.hero.goal = null; }
  aim(): void { if (this.world.place === "sign") this.stand(); const tallNow = innerHeight > innerWidth; if (this.close && this.world.place === "arcade") { this.world.shot = tallNow ? MACHINE.tall : MACHINE.wide; return; }
    this.world.shot = this.world.place === "mirror" ? this.room.shot() : innerHeight > innerWidth ? SHOTS[this.world.place].tall : SHOTS[this.world.place].wide; }
  private tap(x: number, y: number): void {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.world.camera);
    if (this.world.place === "mirror") { if (!this.world.moving) this.onTouch(this.room.touch(this.ray.ray)); return; }
    const hit = (a: Actor) => { const p = a.obj.getWorldPosition(new THREE.Vector3()); p.y += 0.8; return this.ray.ray.distanceToPoint(p) < 0.75; };
    const f = this.world.place === "sign" ? this.friends.find((q) => hit(q.a)) : undefined;
    if (f) { f.a.poke(9); f.a.do(f.seat < 0 ? "jump" : "sit"); menuSounds.boing(); f.wait = 1.5; return; }
    if (this.hero && hit(this.hero)) { this.hero.poke(8); this.hero.do("jump"); menuSounds.boing(); return; }
    if (this.world.place === "war" && this.ray.ray.distanceToPoint(new THREE.Vector3(0.2, 2.35, -1.4)) < 1.5) { parts.war!.hop(); menuSounds.boing(); return; }
    if (this.world.place === "ship" && this.ray.ray.distanceToPoint(new THREE.Vector3(1, 2.2, -1)) < 1.9) { parts.ship!.hop(); menuSounds.boing(); return; }
    if (this.world.place === "sign" && this.ray.intersectObject(parts.logo!.obj, true).length) { parts.logo!.bounce(3); menuSounds.thump(6); }
  }

  draw(): void {
    const now = performance.now() / 1000, dt = Math.min(0.05, this.last ? now - this.last : 0.016), w = this.world, h = this.hero; this.last = now;
    const beat = tune.beat() ?? w.beat;
    if (h) {
      h.obj.scale.setScalar(h.obj.scale.x + ((w.place === "sign" ? (tall() ? CLOSE : BIG) : 1) - h.obj.scale.x) * (1 - Math.exp(-dt * 6)));
      if (this.busy) {
        // The ground comes by below your feet.
        this.busy += dt; h.roll = w.moving ? Math.sign(w.speed || 1) * Math.min(4.6, 2 + Math.abs(w.speed) * 3) : 0;
        // They run in front of everything that stands there, and walk to their own spot when the planet has nearly stopped.
        const [x, y, z] = STAND[w.place], near = w.left < 0.16, k = 1 - Math.exp(-dt * (near ? 6 : 9)), at = h.obj.position, lane = w.site("sign").root.visible && w.off("sign") < 0.5 ? 3.5 : LANE;
        at.x += (x - at.x) * k * 0.6; at.z += ((near ? z : Math.max(z, lane)) - at.z) * k; const low = near ? y : w.footing(at.x, at.z); at.y += (low - at.y) * (1 - Math.exp(-dt * 16));
        if (!w.moving && this.busy > 0.35) { this.busy = 0; h.roll = 0; this.stand(); h.poke(7); h.do(w.place === "mirror" ? "look" : w.place === "war" ? "lean" : "wave"); if (w.place === "war") parts.war!.hop(); if (w.place === "ship") parts.ship!.hop(); w.puffs.add(h.obj.position.x, h.obj.position.y, h.obj.position.z, 6, 0.8); this.arrive?.(); this.arrive = null; }
      } else if (!h.doing && Math.random() < dt * 0.22) h.do(w.place === "war" ? "lean" : w.place === "party" ? "dance" : w.place === "mirror" ? "look" : (["look", "wave", "jump"] as const)[Math.floor(Math.random() * 3)]);
      if (w.place === "mirror") this.room.update(dt, beat, false);
      h.update(dt, beat);
    }
    if (w.site("sign").root.visible) for (const f of this.friends) {
      if (f.seat >= 0) { const s = parts.logo!.seat(f.seat); f.a.obj.position.set(s.x + f.x, s.y - 0.14, -0.62); f.a.obj.rotation.z = s.turn * 0.6; }
      f.wait -= dt; if (f.wait < 0) { f.wait = 3 + Math.random() * 6; if (f.seat < 0) f.a.do((["dance", "wave", "jump", "spin", "dance", "cheer"] as const)[Math.floor(Math.random() * 6)]); }
      if (!f.a.doing) f.a.do(f.mood);
      f.a.update(dt, beat);
    }
    w.draw(dt, handheld());
  }
}
