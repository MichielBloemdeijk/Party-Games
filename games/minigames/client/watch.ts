import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { $, el } from "../../../core/client/dom.ts";
import { placeOf } from "../rules/chairs.ts";
import { LANDED } from "../rules/chute.ts";
import { ALBUM } from "../rules/photo.ts";
import { gateOf, sizeOf } from "../rules/tiles.ts";
import type { Fx, PartyState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { loadHeroes } from "./hero.ts";
import type { Place } from "./stage.ts";
import { LiftStage } from "./stages/lift.ts";
import { WISHES } from "./stages/photo.ts";
import { label, standing } from "./standings.ts";
import { RoundClock } from "./time.ts";
import { View } from "./view.ts";

// Keep stage instructions under the hidden player HUD. TV has its own clock and scores.
$("hud").append(el("div", { id: "gh" }));
await loadHeroes();
const highlights = new Set(["fly", "joust", "ate", "sling", "chain", "climb", "lap", "crash", "bull", "won", "blocked", "finish", "caught", "gotcha", "heart", "feast", "scorch", "saved", "top", "blame", "slap"]);

await broadcast<PartyState, Content, Fx>("minigames", (canvas) => {
  const watch = { focus: "" }, view = new View(canvas, watch);
  const clock = new RoundClock();
  view.setMobile(matchMedia("(pointer: coarse)").matches);
  const places = new WeakMap<Player, Place>();
  const pos = (_: string, p: Player) => places.get(p) ?? p;
  return {
    highlight,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    draw(state, content, focus, dt) {
      view.pace(dt * 1000);
      if (state.phase !== "playing") clock.reset();
      watch.focus = state.players.get(focus)?.ghost ? "" : focus;
      // Smooth between updates, but never animate through a warp, respawn or new jump.
      for (const p of state.players.values()) {
        const q = places.get(p);
        if (!q || !p.alive || Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 4) {
          places.set(p, { x: p.x, y: p.y, z: p.z, aim: p.aim });
        } else {
          const k = 1 - Math.exp(-32 * dt);
          q.x += (p.x - q.x) * k; q.y += (p.y - q.y) * k; q.z += (p.z - q.z) * k; q.aim = p.aim;
        }
      }
      // A stage treats the empty id as an event with no owner.
      view.update(state, content, "@tv", pos, dt, false);
    },
    event(fx, state) {
      if (fx.k === "do" && fx.what === "sudden") clock.extend(state.timer, fx.n);
      view.event(fx);
    },
    pause() { clock.reset(); },
    remaining(state, content) {
      const game = content.modes[state.mode]?.game;
      if (game === "date") return Math.max(0, state.clock);
      if (game === "tiles") {
        const size = sizeOf(state), gate = gateOf(state);
        if (size && size.z > 0) return size.z;
        if (gate && gate.v < content.tiles.main.gate) return gate.v;
      }
      if (game === "chairs") for (const t of state.things.values()) if (t.kind === "flag") return Math.max(0, t.v - state.timer);
      return clock.remaining(state, content);
    },
    score(p, _, state, content) { return standing(p, content.modes[state.mode]?.game); },
    label(p, _, state, content) { return label(p, content.modes[state.mode]?.game, state.clock); },
    eligible(p, _, state, content) {
      if (p.place) return p.place === 1;
      if (!p.alive || p.ghost) return false;
      const game = content.modes[state.mode]?.game;
      if (game === "chairs") return !placeOf(p.tag);
      if (game === "tiles") return p.hold !== "done";
      if (game === "chute") return p.tag < LANDED;
      return true;
    },
    subject(fx) {
      if (fx.k === "out") return fx.by;
      if (fx.k === "greet" || fx.k === "do" && highlights.has(fx.what)) return fx.id;
    },
    caption(state, content) {
      if (state.phase !== "playing") return "";
      switch (content.modes[state.mode]?.game) {
        case "magnets": return state.beat >= content.magnets.main.rings ? "Last floor" : "";
        case "chute": return `Jump ${state.beat + 1} of ${content.chute.main.jumps}`;
        case "cheers": {
          if (state.clock <= 0) return "Cheers!";
          const left = Math.ceil(state.clock);
          return state.beat + 1 >= content.cheers.main.toasts ? `Double points · ${left}s left` : `Taps change in ${left}s`;
        }
        case "lift": return view.stage instanceof LiftStage ? view.stage.caption : "";
        case "photo": {
          if (state.clock <= ALBUM) return "The album";
          const count = content.photo.main.photos;
          const photo = state.beat < count ? `Photo ${state.beat + 1} of ${count}` : "Extra photo";
          for (const t of state.things.values()) if (t.kind === "frame" && WISHES[t.v]) return `${photo} · ${WISHES[t.v].shout}`;
          return photo;
        }
        default: return "";
      }
    },
  };
});
