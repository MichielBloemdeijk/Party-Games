import { el, setText } from "../../../core/client/dom.ts";
import { hint, walkHint } from "../../../core/client/pad.ts";
import { TEAM_COLORS } from "../../../core/client/character.ts";
import type { Ground } from "../ground.ts";
import { binAhead } from "../getaway.ts";
import { canOpen, gateTime, inLane as linedUp, warningTime } from "../gates.ts";
import { lookout } from "../seats.ts";
import { cargoOf, type Car, type GateResult, type HeistState } from "../schema.ts";
import type { Content } from "../spec.ts";
import "./ride.css";

export const CREWS = ["", "Red", "Blue", "Green", "Yellow"];
export const amount = (n: number) => `$${Math.round(n * 10) / 10}k`;

/** Check the contents of any car, even when it isn't the one you started with. */
export class Trunk {
  private title = el("b");
  private people = el("p");
  private list = el("div", { className: "items" });
  private panel = el("section", { className: "hs-trunk", hidden: true },
    el("header", {}, this.title, el("button", { ariaLabel: "Close car contents", onclick: () => this.close() }, "×")),
    this.people, this.list);
  private last = "";
  car = 0;
  constructor() {
    this.panel.onpointerdown = e => e.stopPropagation();
    addEventListener("pointerdown", (e) => {
      if (this.car && !(e.target as Element).closest?.(".hs-car, .hs-trunk")) this.close();
    }, true);
    document.getElementById("hud")!.append(this.panel);
  }
  close(): void { this.car = 0; this.panel.hidden = true; }
  toggle(car: number): void { if (this.car === car) this.close(); else this.car = car; }
  update(s: HeistState, content: Content, visible: boolean): void {
    const c = s.cars[this.car - 1];
    if (!visible || !c) return this.close();
    this.panel.hidden = false;
    const riders = [...s.players].filter(([, p]) => p.inGame && (p.seat || p.bumper) === this.car);
    const names = riders.map(([id, p]) => `${p.name} · ${p.bumper ? "Bumper" : !c.duo ? "Seated" : lookout(c, id) ? "Lookout" : "Driver"}`).join("   /   ");
    const key = [this.car, c.cargo, c.total, c.gateCash, c.cleared, names, c.seats, c.duo].join("/");
    if (this.last === key) return;
    this.last = key;
    this.panel.style.setProperty("--paint", TEAM_COLORS[this.car]);
    setText(this.title, `${CREWS[this.car]} car · ${amount(c.total)}`);
    const used = riders.filter(([, p]) => p.seat).length;
    setText(this.people, `${used}/${c.seats} seats${c.duo ? " · Reserved" : ""}\n${names || "Board when the alarm rings"}`);
    const loot = cargoOf(c);
    this.list.replaceChildren(...loot.map(([kind, count, value]) => el("div", {},
      el("span", {}, `${count} × ${content.loot[kind]?.name ?? kind}`), el("b", {}, amount(value)))));
    if (c.gateCash) this.list.append(el("div", {}, el("span", {}, `Gate cash × ${c.cleared}`), el("b", {}, amount(c.gateCash))));
    if (!loot.length && !c.gateCash) this.list.append(el("small", {}, c.gone ? "Empty. Clear gates to earn cash!" : "Empty. Bring loot close to your car to load it."));
  }
}

/** At the car door the meter is the pull. On the road it is the distance to the police. */
export class RideHelp {
  private title = el("b"); private detail = el("span"); private count = el("small"); private fill = el("i");
  private meter = el("div", { className: "meter" }, this.fill);
  private panel = el("section", { className: "hs-ride", hidden: true },
    el("div", {}, this.title, this.count), this.detail, this.meter);
  constructor() { document.getElementById("hud")!.append(this.panel); }

  private outcome?: { result: GateResult; change: number; until: number };
  private savedUntil = 0;
  saved(): void { this.savedUntil = performance.now() + 900; }
  result(result: GateResult, change: number): void {
    this.outcome = { result, change, until: performance.now() + (result === "clear" ? 1150 : 1600) };
  }

  private show(title: string, detail: string, amount?: number, label = "", danger = false, signal = ""): void {
    this.panel.hidden = false;
    if (this.panel.dataset.signal !== signal) this.panel.dataset.signal = signal;
    this.panel.classList.toggle("danger", danger);
    setText(this.title, title); setText(this.detail, detail); setText(this.count, label);
    this.meter.hidden = amount === undefined;
    if (amount !== undefined) this.fill.style.width = `${Math.round(Math.max(0, Math.min(1, amount)) * 100)}%`;
  }

  update(s: HeistState, g: Ground, c: Content, me: string, visible: boolean, touch: boolean, primary: boolean): void {
    const p = s.players.get(me), n = p?.seat || p?.pulls || p?.bumper || 0;
    const car = s.cars[n - 1];
    if (!visible || !p?.inGame || !car || car.escaped || (s.stage !== "alarm" && s.stage !== "chase")) {
      this.panel.hidden = true;
      return;
    }
    const action = (label: string) => touch ? label : hint("Space");
    const secondary = (label: string) => touch ? label : hint("Shift");
    const steer = touch ? "Stick" : walkHint();
    const waiting = p.dashCd > 0 ? `${Math.ceil(p.dashCd)}s` : "";
    const parked = s.stage === "alarm" && !car.gone;
    if (parked) {
      if (car.duo) {
        const partner = [...s.players].find(([id, q]) => q.team === p.team && q.inGame && id !== me)?.[1];
        const job = car.driver === me ? "Driver" : "Lookout";
        const call = p.whistleCd > 0 ? "Cover sent" : `${action("Cover")} protects your partner`;
        const detail = partner && !partner.seat ? call
          : car.driver === me ? "Steer past bins on the road" : "Protect the loot on the road";
        return this.show(job, detail, undefined, partner?.seat ? "Both aboard" : car.depart ? "Go in " + car.depart.toFixed(1) + "s" : "Seat reserved");
      }
      const target = s.players.get(car.who);
      if (p.pulls) return this.show(`Pulling ${target?.name ?? "a rival"}`, `Hold ${action("Pull")} to take the seat`, car.tug, "Pull");
      const attacker = [...s.players.values()].find(q => q.pulls === n && !q.row);
      const kick = waiting ? `Kick in ${waiting}` : touch ? "Tap Kick" : `${secondary("Kick")} to kick`;
      if (target && attacker) {
        const who = target === p ? "you" : target.name;
        return this.show(`${attacker.name} is pulling ${who}`, target !== p ? kick :
          `${primary ? "Bracing" : `Hold ${action("Brace")} to resist`} · ${kick}`, car.tug, "Pull", true);
      }
      return this.show(primary ? "Braced" : "In the car", `Hold ${action("Brace")} to resist · ${kick}`, Math.min(1, p.belt), p.belt > 0.3 ? "Belt" : "Loose belt", p.belt <= 0.3);
    }
    if (p.bumper) {
      const block = waiting ? `Brace in ${waiting}` : `${action("Brace")} blocks one hit`;
      return this.show(performance.now() < this.savedUntil ? "Held on!" : "On the bumper", `${steer} to lean · ${p.guard > 0 ? "Braced" : block}`, undefined, `${Math.round(c.world.main.bumperShare * 100)}% share`);
    }
    const partner = lookout(car, me);
    const gap = car.gap / c.world.main.policeGap, cops = car.gap < 3;
    const driver = car.duo && !partner && [...s.players.values()].some(q => q !== p && q.seat === n);
    const time = gateTime(car), lane = linedUp(car), open = touch ? "Tap Open" : hint("Q") + " to open";
    const change = driver ? (touch ? "Tap Switch" : hint("Space") + " to switch") : steer + " to steer";
    const warning = binAhead(s, g.place, car, 1.15), saved = performance.now() < this.savedUntil;
    const guard = p.guard > 0 ? "Guard up" : waiting ? `Guard in ${waiting}` : touch ? "Tap Guard" : `${secondary("Guard")} to guard`;
    const toss = touch ? "Tap Throw" : `${action("Throw")} to throw`;
    if (car.lane && time <= warningTime(c.world.main)) {
      const now = canOpen(car, c.world.main);
      const signal = car.open && lane ? "clear" : now && !driver ? "open" : "aim";
      const title = !lane ? (partner ? "Driver lining up" : "Switch lanes") : car.open ? "Gate open!" : now ? (driver ? "Stay in lane" : "Open now!") : "Lined up";
      const detail = partner && warning ? `Bin! ${guard}${now ? " · " + open : ""}` :
        !lane ? (partner ? open + " once lined up" : change + " · Gold lane") :
        saved ? "Loot saved! Stay in lane" :
        car.open ? (partner ? toss + " at police" : "Stay on green") :
        driver ? "Lookout opens the gate" : now ? open + " · Gold lane" : "Get ready to open";
      const label = `Gate ${car.passed + 1} · ${Math.max(0, time).toFixed(1)}s`;
      return this.show(title, detail, time / warningTime(c.world.main), label, false, signal);
    }
    if (this.outcome && performance.now() < this.outcome.until) {
      const { result, change: cash } = this.outcome, clear = result === "clear";
      const price = cash ? (clear ? "+" : "−") + amount(Math.abs(cash)) : "No change";
      const lesson = result === "closed" ? (driver ? "Lookout opens" : open + " on cue") : "Stay on gold";
      const tip = warning ? "Bin! " + (partner ? guard : change) : !clear ? lesson : saved ? "Loot saved!" : partner ? toss + " at police" : "Dodge bins";
      const title = clear ? "Gate cleared!" : result === "closed" ? "Gate shut!" : "Wrong lane!";
      return this.show(title, `${car.cleared}/${car.passed} gates · ${tip}`, undefined, price, !clear, clear ? "clear" : "hit");
    }
    const protectedByMate = !partner && car.duo && [...s.players.values()].some(q => q.seat === n && q.guard > 0);
    const job = car.out && !car.gate ? "Final stretch!" : partner ? "Lookout" : protectedByMate ? "Driver · Guard up" : car.duo ? "Driver" : "At the wheel";
    const detail = partner ? `${toss} · ${guard}` : driver ? change + " · Dodge bins" : `${steer} to steer${p.can === "junk" ? ` · ${toss}` : " around bins"}`;
    this.show(warning ? (partner ? "Bin ahead!" : "Bin! Switch lanes") : saved ? "Loot saved!" : job,
      partner && warning ? guard + " · Protect the loot" : detail, gap, cops ? "Police close" : "Police gap", warning || cops);
  }
}
