import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { Effects, Ribbon } from "../../../core/client/effects.ts";
import type { Free } from "../../../core/client/game-hud.ts";
import { Marks } from "../../../core/client/marks.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { HEX_FLOOR, TILE } from "../../../core/shared/floor.ts";
import { hanging, holds, knotOf, matesOf, tied, type Point } from "../group.ts";
import type { ElasticState, Fx, Player } from "../schema.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import type { Content } from "../spec.ts";
import { BandsView, DANGLE } from "./bands.ts";
import { rescueStep } from "./rescue.ts";
import type { BandShot } from "./shot.ts";
import { Stage } from "./stage.ts";
import { band } from "./sounds.ts";

/** From above a hat is most of what you see, so it is always a lighter shade of the team and never the colour of another one. */
const PALE = 0.5, dressed = new Map<string, SkinDef>();
export function teamSkin(content: Content, p: Player): SkinDef {
  const key = p.skin + colorOf(p), old = dressed.get(key), skin = skinOf(content, p); if (old && old.hat === skin.hat && old.suit === skin.suit) return old;
  const mine = { ...skin, accent: `#${new THREE.Color(colorOf(p)).lerp(new THREE.Color("#ffffff"), PALE).getHexString()}` }; dressed.set(key, mine); return mine;
}

interface Actor { body: ModernBody; suit: Welded; ribbon: Ribbon; speed: number; spot: THREE.Mesh; key: string; aim: number; flash: number; x: number; y: number; alive: boolean; /** How far below the floor. */ low: number }
export type Pos = (p: Player) => Point & { aim: number };

/** Decides what is where on the screen. It only reads the state of the game and never changes it. */
export class View {
  readonly stage: Stage;
  readonly fx: Effects;
  readonly bands: BandsView;
  private actors = new Map<string, Actor>();
  private focus = new THREE.Vector3();
  /** TV frames the entire band. The normal camera stays with the player. */
  shot: BandShot | null = null;
  /** The camera is there at once. */
  private cut = false;
  /** In practice everything happens in one spot, so the camera stays close to it. */
  near = false;
  private levelKey = "";
  private floorColor = "#8fa8c8";
  private spot = new THREE.CircleGeometry(0.52, 18).rotateX(-Math.PI / 2);
  private marks: Marks;
  /** The HUD and the arrow use the same predicted landing spots. */
  stepBack: Point | null = null;
  private intro = new THREE.Vector3();
  free: Free | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas);
    this.fx = new Effects(this.stage.scene);
    this.bands = new BandsView(this.stage.scene);
    this.marks = new Marks(this.stage.scene);
    this.stage.floor.onDrop = (x, y) => this.fx.burst(x, -0.4, y, 5, this.floorColor, { speed: 3, up: 1, size: 0.22 });
  }

  /** `overview` shows the whole level, for the menu. */
  update(state: ElasticState, content: Content, me: string, pos: Pos, heading: Point, dt: number, overview: boolean): void {
    const level = content.levels[state.level], key = `${level?.floorColor}|${level?.skyColor}|${level?.rings}`;
    if (level && key !== this.levelKey) { this.levelKey = key; this.floorColor = level.floorColor; this.stage.level(level); }
    this.fx.amount = content.view.main.particles;
    this.stage.floor.update(HEX_FLOOR, state.tiles as unknown as ArrayLike<number>, dt);
    this.drawPlayers(state, content, me, pos, dt);
    this.bands.update(state, overview ? undefined : content.modes[state.mode], pos, me);
    this.fx.update(dt);
    this.moveCamera(state, content, me, pos, heading, dt, overview);
    this.stage.render(dt, state.tiles);
  }

  private moveCamera(state: ElasticState, content: Content, me: string, pos: Pos, heading: Point, dt: number, overview: boolean): void {
    if (this.shot) {
      const { x, y, height, back, lift, turn } = this.shot;
      this.focus.set(x, height, y);
      return this.stage.aim(x, y, height, back, lift, turn);
    }
    const V = content.view.main, self = state.players.get(me), aspect = innerWidth / Math.max(1, innerHeight);
    // On upright phones, move back so that the view is still wide enough.
    let x = 0, y = 0, height = V.height * Math.min(1.55, Math.max(0.82, 0.73 / aspect));
    if (overview) {
      // Fit the whole level between the menu panels.
      let r = 4;
      HEX_FLOOR.tiles.forEach((t, i) => { if (state.tiles[i] !== TILE.GONE) r = Math.max(r, Math.hypot(t.x, t.y) + 1); });
      const middle = innerWidth <= 860 ? 1 : Math.max(0.3, (innerWidth - 640) / innerWidth);
      height = r * Math.min(5, Math.max(2.7, 2.35 / (aspect * middle)));
    } else if (self && tied(self)) {
      const p = pos(self), mates = matesOf<Player>(state.players as never, me, content.modes[state.mode]?.groupSize ?? 2).map(([, q]) => q).filter(tied);
      if (mates.length) { const c = knotOf(mates.map(pos)); x = p.x + (c.x - p.x) * V.partner; y = p.y + (c.y - p.y) * V.partner; }
      else { x = p.x + heading.x * 5 * V.lookAhead; y = p.y + heading.y * 5 * V.lookAhead; }
      // Look a little further into the arena near the rim, without losing either end of the band.
      const centre = this.near ? 1 : Math.max(0.72, 1 - 4 / Math.max(1, Math.hypot(x, y)));
      x *= 1 - (1 - centre) * Math.min(1, aspect * 0.7);
      y *= 1 - (1 - centre) * 0.55;
      // The others stand in front of you, below where it says that you got it.
      if (this.near) y -= 2;
      if (state.phase === "countdown" && this.free) { x = p.x; y = p.y; }
    } else if (self && !self.alive) height *= 1.25;
    else { x = this.focus.x; y = this.focus.z; }
    const k = this.cut ? 1 : 1 - Math.exp(-V.follow * (overview ? 0.35 : self?.alive ? 1 : 0.25) * dt);
    this.cut = false;
    this.focus.x += (x - this.focus.x) * k;
    this.focus.z += (y - this.focus.z) * k;
    this.focus.y += (height - this.focus.y) * k;
    // A close-up of your own character alongside the card, easing out in time for GO.
    const intro = this.intro, free = state.phase === "countdown" && !overview ? this.free : null;
    if (free) intro.set(free.x + free.w / 2 - 0.5, free.y + free.h / 2 - 0.5, Math.min(1, free.h / 0.37));
    else intro.multiplyScalar(Math.exp(-dt * 6));
    const { camera } = this.stage;
    if (intro.z > 0.001) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * intro.x, -innerHeight * intro.y, innerWidth, innerHeight);
    else if (camera.view?.enabled) camera.clearViewOffset();
    const shake = this.fx.trauma ** 2 * 0.8 * V.shake, t = performance.now() / 1000;
    this.stage.aim(this.focus.x + Math.sin(t * 61) * shake, this.focus.z + Math.cos(t * 53) * shake, this.focus.y * (1 - 0.85 * intro.z), V.tilt * (this.focus.y / V.height) * (1 - 0.56 * intro.z), intro.z);
  }

  /** Everybody goes at once, because the next picture is of another game: practice, or the match after it. */
  wipe(): void {
    for (const a of this.actors.values()) this.drop(a);
    this.actors.clear(); this.fx.trauma = 0; this.cut = true;
  }
  private drop(a: Actor): void { this.stage.scene.remove(a.body.obj); a.ribbon.dispose(); a.suit.dispose(); a.body.dispose(); }
  private drawPlayers(state: ElasticState, content: Content, me: string, pos: Pos, dt: number): void {
    const mine = state.players.get(me)?.team;
    for (const [id, a] of this.actors) if (!state.players.has(id)) { this.drop(a); this.actors.delete(id); }
    for (const [id, p] of state.players) {
      let a = this.actors.get(id);
      const skin = teamSkin(content, p), key = colorOf(p) + JSON.stringify(skin);
      if (a?.key !== key) {
        if (a) this.drop(a);
        const body = new ModernBody(colorOf(p), skin), spot = new THREE.Mesh(this.spot, this.stage.blob);
        const suit = weld(body.obj, (part) => {
          const material = part.material as THREE.MeshStandardMaterial, c = material.color.getHexString();
          if (part instanceof THREE.SkinnedMesh) return CLOTH;
          if (material.emissive?.getHexString() === "dff6ff") return EYE;
          if (c === "0b0e1a") return GLASS;
          if (c === "262d42") return DARK;
          return material.map || material.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
        }, { own: colorOf(p) });
        const ribbon = new Ribbon(colorOf(p), 0.56, 14);
        ribbon.strength = 0;
        this.stage.scene.add(ribbon.obj);
        spot.position.set(0, 0.025, 0);
        body.obj.add(spot);
        a = { body, suit, ribbon, speed: 0, spot, key, aim: a?.aim ?? p.aim, flash: 0, x: a?.x ?? p.x, y: a?.y ?? p.y, alive: a?.alive ?? false, low: a?.low ?? 0 };
        this.stage.scene.add(body.obj);
        this.actors.set(id, a);
      }
      const { body } = a, spawned = p.alive && !a.alive;
      body.obj.visible = a.alive = p.alive;
      if (!p.alive) { a.speed = a.ribbon.strength = 0; continue; }
      const at = pos(p);
      if (spawned) { body.act("spawn"); a.x = at.x; a.y = at.y; a.low = 0; }
      const vx = (at.x - a.x) / Math.max(dt, 1e-3), vy = (at.y - a.y) / Math.max(dt, 1e-3), turn = Math.atan2(Math.sin(at.aim - a.aim), Math.cos(at.aim - a.aim));
      a.x = at.x; a.y = at.y;
      a.aim += id === me ? turn : turn * Math.min(1, dt * 18);
      a.flash = Math.max(0, a.flash - dt * 6);

      const size = content.world.main.playerRadius / 0.5, yanked = p.yankT > 0, low = hanging(p);
      a.low = Math.max(0, a.low + ((low ? DANGLE : 0) - a.low) * Math.min(1, dt * 14) - (low ? 0 : dt * 0.5));
      body.obj.position.set(at.x, p.fall > 0 ? 0 : -a.low, at.y);
      a.spot.visible = p.fall === 0 && a.low < 0.2;
      a.spot.scale.setScalar(size);
      a.suit.simple(innerWidth < 920 && !this.free);
      a.suit.through.visible = low;
      a.suit.flash.value = a.flash;
      a.suit.edge.value = p.shield > 0 ? 0.65 + 0.25 * Math.cos(p.shield * 10) : 0;
      body.pose({ dt, vx, vy, aim: this.free ? Math.PI / 2 : a.aim, bare: true, air: low, dashing: yanked, dashDir: Math.atan2(p.yankY, p.yankX), fall: p.fall, flash: a.flash, kick: 0, size: size * 1.13, reloading: false, cheer: state.phase === "results" });
      if (yanked && !a.speed) a.ribbon.cut();
      a.speed = yanked ? 1 : Math.max(0, a.speed - dt * 5);
      a.ribbon.strength = a.speed;
      if (a.speed) a.ribbon.add(a.x, 0.62, a.y);
      if (low && p.team === mine) {
        this.marks.spot(a.x, a.y, 1.12, "#ff362b", p.hang / (content.modes[state.mode]?.hangTime ?? 3), { width: 0.16 });
      } else if (holds(p) && p.team === mine) {
        this.marks.ring(at.x, at.y, 0.79 * size, id === me ? "#fff" : colorOf(p), { width: id === me ? 0.17 : 0.1 });
      } else if (holds(p)) {
        // The others stand on their own colour too, so that you never have to guess from a hat.
        this.marks.ring(at.x, at.y, 0.7 * size, colorOf(p), { width: 0.13 });
      }
    }
    const self = state.players.get(me), mode = content.modes[state.mode];
    this.stepBack = null;
    if (!this.shot && mode && self && holds(self) && state.phase === "playing") {
      const low = matesOf<Player>(state.players, me, mode.groupSize).map(([, p]) => p).filter(hanging);
      if (low.length && (this.near || low.every((p) => p.hang > self.dashCd))) {
        const from = pos(self);
        this.stepBack = rescueStep(from, low.map(pos), (x, y) => state.tiles[HEX_FLOOR.at(x, y)] < TILE.FALLING, content.world.main.playerRadius);
        if (this.stepBack) this.marks.line(from.x, from.y, this.stepBack.x, this.stepBack.y, "#71ffe0", { width: 0.32 });
      }
    }
    this.marks.draw();
  }

  /** Particles, shake and sound for something that just happened. */
  event(f: Fx, state: ElasticState, me: string): void {
    const a = this.actors.get(f.id), at = f.k === "hit" ? f : { x: a?.x ?? 0, y: a?.y ?? 0 }, F = this.fx, mine = f.id === me;
    const near = Math.max(0, 1 - Math.hypot(at.x - this.focus.x, at.y - this.focus.z) / 26);
    switch (f.k) {
      case "hit":
        if (a) { a.flash = 1; if (f.power > 0.8) a.body.act("hit"); }
        F.burst(at.x, 0.7, at.y, 4 + f.power * 3, colorOf(state.players.get(f.id)), { a: f.a, cone: 1.6, speed: 5 + f.power * 2 });
        F.star(at.x, 1, at.y, 1.15);
        if (mine) F.shake(Math.min(0.7, 0.12 + f.power * 0.09));
        else if (f.by === me) F.shake(Math.min(0.35, f.power * 0.06));
        band("hit", mine || f.by === me ? 1 : near * 0.6, f.power);
        break;
      case "yank": {
        a?.body.act("throw");
        F.ring(at.x, at.y, 1.65, colorOf(state.players.get(f.id)), 0.29);
        for (const to of f.to) {
          const b = this.actors.get(to);
          // Lines along the band, towards the one who pulls.
          if (b) for (let i = 1; i < 8; i++) F.burst(b.x + ((at.x - b.x) * i) / 8, 0.6, b.y + ((at.y - b.y) * i) / 8, 1, "#ffffff", { a: Math.atan2(at.y - b.y, at.x - b.x), cone: 0.3, speed: 6, up: 0.8, life: 0.25, size: 0.16 });
        }
        band("yank", mine || f.to.includes(me) ? 1 : near * 0.6);
        break;
      }
      case "save": {
        for (const id of f.who) {
          const partner = this.actors.get(id);
          if (partner) F.confetti(partner.x, 1, partner.y, 15);
        }
        band("save", mine || f.who.includes(me) ? 1 : near * 0.6);
        break;
      }
      case "fall": if (mine) { F.shake(0.4); play("down"); } play("fall", mine ? 1 : near); break;
      case "out": if (f.by && state.players.get(f.by)?.team === state.players.get(me)?.team) play("ko"); break;
    }
  }
}
