import type { Content } from "../spec.ts";
import type { Fx, GameState, Player } from "../schema.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { TEAM_COLORS, colorOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import type { View } from "./view.ts";
import type { Slot } from "../../../core/shared/schema.ts";

export class Hud {
  private plates = new Map<string, HTMLElement>();
  private slots = ["LMB", "RMB / Q", "E", "Space"].map((key) => {
    const name = el("b"), fill = el("u"), root = el("div", { className: "slot" }, name, el("span", {}, key), fill);
    $("slots").append(root);
    return { root, name, fill, key: root.children[1] };
  });
  private slotKeys = ["LMB", "RMB / Q", "E", "Space"];
  private classKey = "";
  private scoreKey = "";

  constructor(onMenu: () => void) {
    const help = el("div");
    help.innerHTML = "<kbd>WASD</kbd> move · <kbd>Space</kbd> dash · <kbd>LMB</kbd> shoot · <kbd>RMB</kbd> second weapon<br><kbd>E</kbd> barrier · <kbd>R</kbd> reload · <kbd>1-9</kbd> class · <kbd>V</kbd> look · <kbd>H</kbd> hide help";
    $("info").append(el("button", { onclick: onMenu }, "Menu (Esc)"), help);
  }
  toggleHelp(): void { $("info").hidden = !$("info").hidden; }

  update(state: GameState, content: Content, me: string, view: View, pos: (p: Player) => { x: number; y: number }, pick: (cls: string) => void): void {
    const self = state.players.get(me), mode = content.modes[state.mode];
    const banner = state.phase === "countdown" ? String(Math.max(1, Math.ceil(state.timer))) : state.phase === "results" ? state.winner
      : self && !self.alive && !self.ghost && !mode?.respawn && state.phase === "playing" ? (self.falls ? "Knocked out" : "You're in next round") : "";
    const left = mode?.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : 0;
    const touching = document.body.classList.contains("touch");
    const sub = self?.ghost && state.phase === "playing" ? `You're a ghost! ${touching ? "Tap Boo" : "Click"} near someone to push them`
      : state.phase === "countdown" ? `${mode?.name} · ${content.levels[state.level]?.name}`
      : state.phase === "playing" && mode?.crumbleAfter && state.timer > mode.crumbleAfter ? "The edge is crumbling"
      : state.phase === "playing" && left ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}` : "";
    if ($("banner").dataset.k !== banner + sub) {
      $("banner").dataset.k = banner + sub;
      $("banner").classList.toggle("haunt", !!self?.ghost);
      $("banner").replaceChildren(banner, el("small", {}, sub));
    }

    // Name and damage above each player
    for (const [id, plate] of this.plates) if (!state.players.has(id)) { plate.remove(); this.plates.delete(id); }
    for (const [id, p] of state.players) {
      let plate = this.plates.get(id);
      if (!plate) {
        plate = el("div", { className: "plate" }, el("b"), el("i", { className: "life" }, el("u")), el("span"));
        $("plates").append(plate);
        this.plates.set(id, plate);
      }
      plate.style.display = ((p.alive && p.fall === 0) || p.ghost) && !view.hidden.has(id) ? "" : "none";
      plate.classList.toggle("ghost", p.ghost);
      const at = pos(p), s = view.toScreen(at.x, view.look.plate, at.y);
      plate.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      const heat = Math.min(1, p.dmg / 150);
      (plate.firstChild as HTMLElement).style.color = `hsl(${50 - 50 * heat} 100% ${92 - 30 * heat}%)`;
      setText(plate.firstElementChild!, state.phase === "lobby" || p.ghost || p.maxHp > 0 ? "" : `${Math.round(p.dmg)}%`);
      const life = plate.children[1] as HTMLElement, share = p.maxHp > 0 ? Math.max(0, p.hp / p.maxHp) : 0;
      life.hidden = state.phase === "lobby" || p.ghost || p.maxHp <= 0;
      (life.firstChild as HTMLElement).style.cssText = `transform: scaleX(${share.toFixed(3)}); background: hsl(${Math.round(share * 120)} 75% 52%)`;
      setText(plate.lastElementChild!, id === me && state.phase !== "lobby" ? "" : p.name);
    }

    // The edge of the screen glows when you are badly hurt.
    const hurt = self && self.alive && self.maxHp > 0 && state.phase !== "lobby" ? Math.max(0, 1 - self.hp / self.maxHp / 0.6) : 0;
    $("hurt").style.opacity = hurt.toFixed(2);

    // Scores
    const teamCount = mode?.teams >= 2 ? Math.floor(mode.teams) : 0;
    const rows = [...state.players.values()].filter((p) => p.inGame).sort((a, b) => b.wins - a.wins || b.kos - a.kos);
    const key = rows.map((p) => [p.name, p.wins, p.kos, p.falls, p.alive, p.color, p.team].join()).join("|") + state.mode + [...state.teamWins].join();
    if (key !== this.scoreKey) {
      this.scoreKey = key;
      const totals = Array.from({ length: teamCount }, (_, i) => {
        const dot = el("i"), team = rows.filter((p) => p.team === i + 1);
        dot.style.background = TEAM_COLORS[i + 1];
        const kos = team.reduce((n, p) => n + p.kos, 0);
        return el("div", { className: "team" }, dot, el("span", {}, `${TEAM_NAMES[i + 1]} team`), el("span", {}, mode.winBy === "last" ? `${state.teamWins[i + 1]} ${state.teamWins[i + 1] === 1 ? "win" : "wins"}` : `${kos} KO`));
      });
      $("scores").replaceChildren(...totals, ...rows.map((p) => {
        const dot = el("i");
        dot.style.background = colorOf(p);
        const score = mode?.winBy === "last" && !teamCount ? `${p.wins} ${p.wins === 1 ? "win" : "wins"}` : `${p.kos} KO / ${p.falls} ${mode?.health ? "out" : "falls"}`;
        return el("div", { className: p.alive ? "" : "out" }, dot, el("span", {}, p.name), el("span", {}, score));
      }));
    }

    // Classes
    const ck = Object.entries(content.classes).map(([k, c]) => k + c.name).join() + self?.cls;
    if (ck !== this.classKey) {
      this.classKey = ck;
      $("classes").replaceChildren(...Object.entries(content.classes).map(([id, c], i) =>
        el("button", { className: id === self?.cls ? "on" : "", onclick: (e) => { pick(id); (e.currentTarget as HTMLElement).blur(); } }, `${i + 1}  ${c.name}`)));
    }

    if (!self) return;
    if (self.ghost) {
      this.slot(0, "Boo!", 1 - self.dashCd / Math.max(0.01, content.world.main.ghostCooldown * content.world.main.cooldownScale), "LMB", self.dashCd > 0);
      for (const i of [1, 2, 3]) this.slot(i, "", 0, "");
      return;
    }
    const C = content.classes[self.cls], cd = content.world.main.cooldownScale;
    const weapon = (i: number, s: Slot | undefined) => {
      const w = content.weapons[s?.weapon ?? ""];
      if (!w || !s) return this.slot(i, "", 0, "");
      const wait = s.reload > 0 ? 1 - s.reload / Math.max(0.01, w.reload * cd) : w.magazine > 0 ? s.ammo / w.magazine : 1 - s.cd / Math.max(0.01, cd / w.fireRate);
      this.slot(i, w.name, wait, s.reload > 0 ? "Reloading" : w.magazine > 0 ? `${s.ammo} / ${w.magazine}` : this.slotKeys[i], s.reload > 0 || (!w.magazine && s.cd > 0));
    };
    weapon(0, self.a);
    weapon(1, self.b);
    this.slot(2, C?.barrierMax ? "Barrier" : "", 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd), "E", self.barrierCd > 0);
    this.slot(3, "Dash", 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd), "Space", self.dashCd > 0);
  }

  private slot(i: number, name: string, fill: number, sub: string, wait = false): void {
    const s = this.slots[i];
    s.root.hidden = !name;
    s.root.style.display = name ? "" : "none";
    setText(s.name, name);
    setText(s.key, sub);
    s.root.classList.toggle("wait", wait);
    s.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, fill)).toFixed(3)})`;
  }

  event(f: Fx, state: GameState): void {
    if (f.k !== "fall" && f.k !== "down") return;
    const who = state.players.get(f.id)?.name ?? "?", by = state.players.get(f.by)?.name;
    const line = el("div", {}, by && f.by !== f.id ? `${by} knocked out ${who}` : `${who} ${f.k === "fall" ? "fell" : "went out"}`);
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 4000);
  }
}
