import { TEAM_COLORS, colorOf, teams } from "../../../core/client/character.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { eyeOf, tallness } from "../move.ts";
import type { Fx, PaintState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { HELD, REWARD_NAMES, ladder, magazineOf } from "../streaks.ts";
import type { NukeStage } from "./nuke.ts";
import { playTune } from "./sounds.ts";
import type { PaintView, Place } from "./view.ts";
import { el } from "../../../core/client/dom.ts";
import type { Slot } from "../../../core/shared/schema.ts";

const $ = (id: string) => document.getElementById(id)!;
const setText = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; };
const KEYS = ["LMB", "Q", "E", "Shift", "Ctrl", "Z", "X", "G"];

export class PaintHud {
  private plates = new Map<string, { root: HTMLElement; seen: boolean }>();
  /** Behind a wall. */
  hides(id: string): boolean { return !this.plates.get(id)?.seen; }
  private slots = KEYS.map((key) => {
    const name = el("b"), sub = el("span", {}, key), fill = el("u"), root = el("div", { className: "slot" }, name, sub, fill);
    $("slots").append(root);
    return { root, name, sub, fill };
  });
  private classKey = "";
  private scoreKey = "";
  private tick = 0;
  private killer = "";
  private outAt = 0;
  private frames = 0;
  private since = performance.now();
  private cross = $("cross");
  private health = $("health");
  private goggles = $("goggles");
  private hint = $("hint");

  private crouchKey = el("kbd", {}, "Ctrl");
  setCrouchKey(key: string): void { KEYS[4] = this.crouchKey.textContent = key; }

  constructor(onMenu: () => void) {
    const help = el("div");
    help.innerHTML = "<kbd>WASD</kbd> move · <kbd>Space</kbd> jump · <kbd id=crouchkey></kbd> crouch · <kbd>Shift</kbd> dash<br><kbd>LMB</kbd> shoot · <kbd>RMB</kbd> aim, then <kbd>Q</kbd> <kbd>E</kbd> lean · <kbd>R</kbd> reload<br><kbd>Q</kbd> grenade · <kbd>E</kbd> bunker<br><kbd>Z</kbd> <kbd>X</kbd> <kbd>G</kbd> streak rewards · <kbd>1-9</kbd> class · <kbd>V</kbd> camera · <kbd>F</kbd> framerate · <kbd>H</kbd> hide help";
    help.querySelector("#crouchkey")!.replaceWith(this.crouchKey);
    $("info").append(el("button", { onclick: onMenu }, "Menu (Esc)"), help);
  }
  /** Call every frame. Shows the average of the last half second. */
  countFrame(now: number, show: boolean): void {
    $("fps").hidden = !show;
    this.frames++;
    if (now - this.since < 500) return;
    setText($("fps"), `${Math.round((this.frames * 1000) / (now - this.since))} fps`);
    this.frames = 0;
    this.since = now;
  }
  private news(...what: (Node | string)[]): void {
    const line = el("div", {}, ...what);
    $("news").append(line);
    while ($("news").children.length > 3) $("news").firstChild!.remove();
    setTimeout(() => line.remove(), 3200);
  }

  private pings = new Map<string, { root: HTMLElement; x: number; y: number; z: number }>();
  private looked = -99;
  /** With a UAV you see where enemies were a moment ago, through walls. */
  private drawPings(state: PaintState, content: Content, me: string, view: PaintView, pos: (id: string, p: Player) => Place): void {
    const self = state.players.get(me), mate = (p: Player) => p === self || (teams.count > 0 && p.team === self?.team), S = content.streaks.main, now = performance.now() / 1000;
    const on = !!self?.alive && state.phase === "playing" && [...state.players.values()].some((p) => p.uav > 0 && mate(p));
    if (!on) this.looked = -99;
    else if (now - this.looked >= S.uavEvery) {
      this.looked = now;
      for (const v of this.pings.values()) v.root.remove();
      this.pings.clear();
      for (const [id, p] of state.players) if (p.alive && p.inGame && !mate(p)) {
        const at = pos(id, p), root = el("div", { className: "ping" });
        root.style.color = colorOf(p);
        $("plates").append(root);
        this.pings.set(id, { root, x: at.x, y: at.y, z: at.z + 0.9 });
      }
    }
    for (const [id, v] of this.pings) {
      if (!on) { v.root.remove(); this.pings.delete(id); continue; }
      const s = state.players.get(id)?.alive ? view.toScreen(v.x, v.y, v.z) : null;
      v.root.style.display = s ? "" : "none";
      if (s) v.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      v.root.style.opacity = String(Math.max(0.35, 1 - (now - this.looked) / Math.max(0.1, S.uavEvery)));
    }
    $("uav").hidden = !on;
  }

  private stage: NukeStage = "";
  private count = -1;
  /** The alarm, the flash and the paint on the screen. The rest is drawn in the world. */
  nuke(state: PaintState, content: Content, stage: NukeStage, soft: boolean, splat: HTMLCanvasElement[]): void {
    const delay = content.streaks.main.nukeDelay, left = Math.ceil(delay - state.nukeT), color = colorOf(state.players.get(state.nukeBy));
    if (stage === "falling" && left !== this.count) {
      if (left <= 5 && left > 0) playTune("alarm");
      if (left === 3 && this.stage === "falling") playTune("incoming");
      this.count = left;
    }
    if (stage === this.stage) return;
    const before = this.stage;
    this.stage = stage;
    document.body.classList.toggle("nuke", stage === "falling");
    document.body.classList.toggle("film", stage === "cloud" || stage === "winner");
    if (stage === "falling") playTune("siren");
    if (stage === "blast" && before === "falling") {
      playTune("nuke");
      const flash = el("div", { className: "flash" });
      flash.style.background = soft ? color : "#fff";
      flash.style.setProperty("--most", soft ? "0.35" : "1");
      $("hud").append(flash);
      setTimeout(() => flash.remove(), 2200);
      for (let i = 0; i < 26; i++) {
        const drip = el("div", { className: "drip" }), wide = 14 + Math.random() * 46;
        drip.style.cssText = `left:${(i / 26) * 100 + Math.random() * 3}%;width:${wide}px;background:${color};--long:${(6 + Math.random() * 22) * (0.5 + Math.abs(i - 12.5) / 8)}vh;animation-delay:${Math.random() * 0.7}s`;
        const blot = el("div", { className: "blot slow" }), size = 120 + Math.random() * 220;
        blot.style.cssText = `width:${size}px;height:${size}px;left:${Math.random() * 100}%;top:${Math.random() * 100}%;background:${color};mask-image:url(${splat[i % splat.length].toDataURL()});rotate:${Math.random() * 360}deg`;
        $("drips").append(drip, ...(i % 2 ? [blot] : []));
      }
    }
    if (stage === "winner" || !stage) $("drips").replaceChildren();
  }

  private streakKey = "";
  private drawStreak(state: PaintState, content: Content, self: Player | undefined): void {
    const mode = content.modes[state.mode], S = content.streaks.main, show = !!self?.inGame && S.on && !!mode?.streaks && state.phase !== "lobby", n = self?.streak ?? 0;
    $("streak").hidden = !show;
    const key = JSON.stringify([show, n, S]);
    if (!show || key === this.streakKey) return;
    this.streakKey = key;
    const all = ladder(S), next = all.find((r) => r.at > n);
    $("streak").replaceChildren(el("b", {}, n ? `${n} streak` : "Kill streak"), ...all.map((r) => el("div", { className: (r.at <= n ? "got" : r === next ? "next" : "") + (r.reward === "nuke" ? " big" : "") }, el("i", {}, String(r.at)), REWARD_NAMES[r.reward])));
  }

  toggleHelp(): void { $("info").hidden = !$("info").hidden; }

  update(state: PaintState, content: Content, me: string, view: PaintView, pos: (id: string, p: Player) => Place, pick: (cls: string) => void, needsClick: boolean): void {
    const self = state.players.get(me), mode = content.modes[state.mode], playing = state.phase === "playing";
    const out = self && !self.alive && playing;
    const plain = state.phase === "countdown" ? String(Math.max(1, Math.ceil(state.timer))) : state.phase === "results" ? state.winner : out ? (this.killer ? `Splatted by ${this.killer}` : "You're out") : "";
    const nuke = view.stage, by = state.players.get(state.nukeBy)?.name ?? "", fall = Math.ceil(content.streaks.main.nukeDelay - state.nukeT);
    const left = mode?.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : 0;
    const plainSub = state.phase === "countdown" ? `${mode?.name} · ${content.levels[state.level]?.name}` : out && !mode?.respawn ? (view.watching ? `Watching ${view.watching}` : "Back next round")
      : out && self.inGame && this.outAt ? `Back in ${Math.max(1, Math.ceil((mode.respawnDelay || content.world.main.respawnDelay) - (performance.now() - this.outAt) / 1000))}`
      : playing && left ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}` : "";
    const banner = nuke === "falling" ? (fall > 5 ? "NUKE INCOMING" : String(Math.max(1, fall))) : nuke === "winner" ? "NUKE VICTORY" : nuke ? "" : plain;
    const sub = nuke === "falling" ? (fall > 5 ? `Called in by ${by}` : "Seconds to impact") : nuke === "winner" ? (state.phase === "results" ? state.winner : `${by} wins... in a real match`) : nuke ? "" : plainSub;
    this.drawPings(state, content, me, view, pos);
    this.drawStreak(state, content, self);
    if ($("banner").dataset.k !== banner + sub) {
      $("banner").dataset.k = banner + sub;
      $("banner").replaceChildren(banner, el("small", {}, sub));
    }
    // The message about the hit can arrive before you are marked as out, so only clear it when you really come back.
    if (self?.alive) { if (this.outAt) this.killer = ""; this.outAt = 0; } else this.outAt ||= performance.now();
    this.hint.hidden = !needsClick;

    // Names: teammates always, others only when you can see them, so nobody is given away.
    const check = this.tick++ % 6 === 0;
    for (const [id, v] of this.plates) if (!state.players.has(id)) { v.root.remove(); this.plates.delete(id); }
    for (const [id, p] of state.players) {
      let v = this.plates.get(id);
      if (!v) {
        v = { root: el("div", { className: "plate" }, el("span"), el("i")), seen: false };
        $("plates").append(v.root);
        this.plates.set(id, v);
      }
      const at = pos(id, p), top = at.z + tallness(p), head = eyeOf({ ...at, duck: p.duck }), mate = teams.count > 0 && self?.team === p.team;
      if (check) v.seen = mate || view.sees(head.x, head.y, top - 0.2);
      const s = v.seen && p.alive && (id !== me || (view.third && !!self?.alive)) && state.phase !== "lobby" && self?.inGame ? view.toScreen(head.x, head.y, top + 0.3) : null;
      v.root.style.display = s ? "" : "none";
      if (!s) continue;
      v.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      setText(v.root.firstElementChild!, p.name);
      const bar = v.root.lastElementChild as HTMLElement;
      bar.hidden = !!mode?.oneHit; // health means nothing when every hit counts
      bar.style.setProperty("--hp", `${Math.round((p.hp / p.maxHp) * 100)}%`);
      bar.style.setProperty("--c", colorOf(p));
    }

    // Scores
    const rows = [...state.players.values()].filter((p) => p.inGame).sort((a, b) => b.wins - a.wins || b.kos - a.kos || a.falls - b.falls), n = teams.count;
    const key = rows.map((p) => [p.name, p.wins, p.kos, p.falls, p.alive, p.color, p.team, p.streak].join()).join("|") + state.mode + [...state.teamWins].join();
    if (key !== this.scoreKey) {
      this.scoreKey = key;
      const row = (color: string, name: string, score: string, cls = "") => { const dot = el("i"); dot.style.background = color; return el("div", { className: cls }, dot, el("span", {}, name), el("span", {}, score)); };
      const wins = (k: number) => `${k} ${k === 1 ? "win" : "wins"}`;
      $("scores").replaceChildren(
        ...Array.from({ length: n }, (_, i) => row(TEAM_COLORS[i + 1], `${TEAM_NAMES[i + 1]} team`, mode.winBy === "last" ? wins(state.teamWins[i + 1]) : String(rows.filter((p) => p.team === i + 1).reduce((t, p) => t + p.kos, 0)), "team")),
        ...rows.map((p) => row(colorOf(p), p.streak >= 5 ? `${p.name} 🔥${p.streak}` : p.name, mode?.winBy === "last" && !n ? wins(p.wins) : `${p.kos} / ${p.falls}`, p.alive ? "" : "out")));
    }

    const ck = Object.entries(content.classes).map(([k, c]) => k + c.name).join() + self?.cls;
    if (ck !== this.classKey) {
      this.classKey = ck;
      $("classes").replaceChildren(...Object.entries(content.classes).map(([id, c], i) => el("button", { className: id === self?.cls ? "on" : "", onclick: (e) => { pick(id); (e.currentTarget as HTMLElement).blur(); } }, `${i + 1}  ${c.name}`)));
    }

    this.cross.hidden = !self?.alive || state.phase === "lobby";
    this.health.hidden = this.cross.hidden || (!!mode?.oneHit && !(self!.shield > 0 && playing));
    if (!self) return;
    const C = content.classes[self.cls], cd = content.world.main.cooldownScale, w = content.weapons[self.a.weapon];
    this.cross.classList.toggle("scope", view.scoped);
    this.cross.classList.toggle("sights", view.aiming > 0.6 && !view.scoped && !view.third);
    this.cross.style.setProperty("--gap", `${Math.round(5 + (w?.spread ?? 0) * (1 - (1 - content.world.main.zoomSpread) * self.zoom) * 260 * view.zoom)}px`);
    const hp = self.hp / self.maxHp;
    this.health.style.setProperty("--hp", `${Math.round(hp * 100)}%`);
    this.health.classList.toggle("low", hp < 0.35);
    setText(this.health.firstElementChild!, self.shield > 0 && playing ? "Protected" : String(Math.ceil(self.hp)));
    const size = (i: number, g: Content["weapons"][string]) => (i ? g.magazine : magazineOf(self, g, content.weapons[self.b.weapon], content.streaks.main));
    const weapon = (i: number, s: Slot) => {
      const g = content.weapons[s.weapon];
      if (!g) return this.slot(i, "", 1, KEYS[i]);
      const fill = s.reload > 0 ? 1 - s.reload / Math.max(0.01, g.reload * cd * (self.boost ? content.streaks.main.dropReload : 1)) : g.magazine > 0 ? s.ammo / size(i, g) : 1 - s.cd / Math.max(0.01, cd / g.fireRate);
      this.slot(i, g.name, fill, s.reload > 0 ? "Reloading" : g.magazine > 0 ? `${s.ammo} / ${size(i, g)}` : i === 1 && self.extra ? "+1 extra" : KEYS[i], s.reload > 0 || (!g.magazine && s.cd > 0 && !(i === 1 && self.extra)));
    };
    weapon(0, self.a);
    weapon(1, self.b);
    this.slot(2, C?.barrierMax ? "Bunker" : "", 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd), "E", self.barrierCd > 0);
    this.slot(3, "Dash", 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd), "Shift", self.dashCd > 0);
    this.slot(4, "Crouch", self.duck, KEYS[4]);
    HELD.forEach((r, i) => { this.slot(5 + i, self.held & (1 << i) ? REWARD_NAMES[r] : "", 1, `Press ${KEYS[5 + i]}`); this.slots[5 + i].root.classList.add("reward"); });
    this.slots[4].root.classList.toggle("on", self.duck > 0.5);
  }

  private slot(i: number, name: string, fill: number, sub: string, wait = false): void {
    const s = this.slots[i];
    s.root.style.display = name ? "" : "none";
    setText(s.name, name);
    setText(s.sub, sub);
    s.root.classList.toggle("wait", wait);
    s.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, fill)).toFixed(3)})`;
  }

  event(f: Fx, state: PaintState, me: string, yaw: number, splat: HTMLCanvasElement[]): void {
    if (f.k === "hit" && f.by === me && f.id !== me) {
      this.cross.classList.remove("hit", "head");
      void this.cross.offsetWidth; // restarts the animation
      this.cross.classList.add("hit");
      if (f.head) this.cross.classList.add("head");
    }
    if (f.k === "hit" && f.id === me) {
      // Paint on your goggles, and an arrow to where it came from.
      const color = colorOf(state.players.get(f.by)), size = 90 + Math.min(200, f.damage * 2.5) + Math.random() * 60, blot = el("div", { className: "blot" });
      blot.style.cssText = `width:${size}px;height:${size}px;left:${Math.random() < 0.5 ? Math.random() * 28 : 66 + Math.random() * 28}%;top:${5 + Math.random() * 80}%;background:${color};mask-image:url(${splat[Math.floor(Math.random() * splat.length)].toDataURL()});rotate:${Math.random() * 360}deg`;
      const arrow = el("div", { className: "from" });
      arrow.style.cssText = `rotate:${f.a + Math.PI - yaw}rad;color:${color}`;
      this.goggles.append(blot, arrow);
      while (this.goggles.children.length > 16) this.goggles.firstChild!.remove();
      setTimeout(() => blot.remove(), 2600);
      setTimeout(() => arrow.remove(), 900);
    }
    const dot = (p?: Player) => { const b = el("b", {}, p?.name ?? "?"); b.style.color = colorOf(p); return b; };
    const actor = "id" in f ? state.players.get(f.id) : undefined, own = "id" in f && f.id === me;
    if (f.k === "streak") { this.news(dot(actor), f.left === 2 ? " is 2 splats from a NUKE!" : own ? `: ${f.n} streak!` : ` is on a ${f.n} streak`); if (f.left === 2) playTune("warning"); }
    if (f.k === "shutdown") this.news(dot(actor), ` ended a ${f.n} streak: +${f.bonus}`);
    if (f.k === "earned" && own) { this.news(`${REWARD_NAMES[f.r]} ready: `, el("kbd", {}, document.body.classList.contains("touch") ? "tap it" : `press ${KEYS[5 + HELD.indexOf(f.r as (typeof HELD)[number])]}`)); playTune("reward"); }
    if (f.k === "denied" && own) this.news("No room for it here");
    if (f.k === "pickup") this.news(dot(actor), f.id === f.by ? " opened their Paint Drop" : " stole a Paint Drop");
    // The small ones only matter to whoever called them.
    if (f.k === "called" && f.r !== "nuke" && (own || !["uav", "drop"].includes(f.r))) { this.news(dot(actor), ` called: ${REWARD_NAMES[f.r]}`); playTune(own ? "reward" : f.r === "strike" || f.r === "rain" ? "warning" : "tick", own ? 1 : 0.6); }
    if (f.k !== "out") return;
    const who = state.players.get(f.id), by = state.players.get(f.by);
    if (f.id === me) this.killer = by && f.by !== me ? by.name : "";
    const line = f.id === f.by || !by ? el("div", {}, dot(who), " splatted themselves") : el("div", {}, dot(by), " splatted ", dot(who));
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 4500);
  }
}
