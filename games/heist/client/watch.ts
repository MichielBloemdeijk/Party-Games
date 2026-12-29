import { broadcast } from "../../../core/client/broadcast.ts";
import { DOOR } from "../place.ts";
import { better, type Fx, type HeistState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { FloorPlan } from "./floor.ts";
import { hear } from "./hearing.ts";
import { loadHeroes } from "./hero.ts";
import { initTones } from "./sounds.ts";
import { View } from "./view.ts";

const money = (n: number) => "$" + Math.round(n) + "k";
// The cars belong to the crews. At payday the money is divided up and the race is individual.
const hauling = (s: HeistState) => s.phase === "playing" && s.stage !== "tally";
const stage: Record<string, string> = { plan: "Planning", quiet: "Alarm in", alarm: "Doors shut in", door: "Doors shut", chase: "Getaway", tally: "Payday" };

await loadHeroes();
await broadcast<HeistState, Content, Fx>("heist", (canvas) => {
  const view = new View(canvas), floor = new FloorPlan();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  view.spectator = true;
  let door = "";

  return {
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound: initTones,
    draw(state, c, focus, dt) {
      const ground = floor.build(state);
      if (!ground) return;
      // Stay with the same crew all the way through the scene at the car door.
      if (state.stage !== "door") door = "";
      else if (!state.players.get(door)?.inGame) door = focus;
      const p = state.players.get(focus), mode = c.modes[state.mode] ?? Object.values(c.modes)[0];
      const wide = state.phase !== "playing" || state.stage === "plan" || state.stage === "tally";
      const clock = state.stage === "quiet" ? mode.quiet - state.clock : 0;
      view.kinds = c.loot;
      view.shake = reduced ? 0 : c.view.main.shake;
      view.zoom = c.view.main.zoom * (p?.cuffs || p?.busy ? 0.62 : state.stage === "quiet" ? 0.8 : 1);
      view.update(state, c, ground, state.place, door || focus, (_id, p) => p, dt, wide, clock);
    },
    event(fx, state, c, focus) {
      view.event(fx, focus, state);
      hear(fx, state, focus, c, view);
    },
    track: (s) => s.phase === "playing" && ["quiet", "alarm", "chase"].includes(s.stage),
    group: (p, _id, state) => hauling(state) ? p.team : 0,
    team: (n, state) => Math.round(state.cars[n - 1]?.total ?? 0),
    score(p, _id, state) {
      if (hauling(state)) return state.cars[p.team - 1]?.total ?? 0;
      // The payout board breaks ties by loot carried, seat and falls, just like the players' board.
      return [...state.players.values()].filter((q) => q.inGame && better(p, q) < 0).length;
    },
    label: (p) => money(p.kos),
    eligible: (p, _id, state) => p.alive && (state.stage !== "chase" || !!(p.seat || p.bumper)),
    caption(s) {
      if (s.phase !== "playing") return "";
      const title = stage[s.stage] ?? "";
      const time = s.stage === "quiet" || s.stage === "alarm" ? " " + Math.ceil(s.clock) + "s" : "";
      return title + time + (hauling(s) ? " · Car loot ($k)" : "");
    },
    subject(fx, state) {
      switch (fx.k) {
        case "caught": case "pull": case "sit": case "kick": case "cling": case "heave": case "shortcut":
          return fx.id;
        case "open": case "steal": case "load": case "prize": {
          if (fx.k === "open" && fx.n !== DOOR.VAULT) return;
          // These events identify an object or car. Follow the closest person at that spot.
          const distance = (p: Player) => Math.hypot(p.x - fx.x, p.y - fx.y);
          return [...state.players].filter(([, p]) => p.inGame && p.alive).sort((a, b) => distance(a[1]) - distance(b[1]))[0]?.[0];
        }
      }
    },
  };
});
