import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { MAX_TILES } from "../grid.ts";
import type { Fx, GameState } from "../schema.ts";
import { isFinale } from "../stakes.ts";
import type { Content } from "../spec.ts";
import { View } from "./view.ts";

await broadcast<GameState, Content, Fx>("crumble", (canvas) => {
  const view = new View(canvas);
  view.setMobile(matchMedia("(pointer: coarse)").matches);
  return {
    highlight,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    private(state, content) {
      // Showing either side's view would reveal their position to the other.
      if (content.modes[state.mode]?.sight && state.phase !== "results") return "The walls hide opponents. Follow the score here.";
    },
    draw(state, content, focus, dt) {
      const p = state.players.get(focus);
      if (!p || state.tiles.length < MAX_TILES) return;
      view.pace(dt * 1000);
      view.follow = focus;
      // Look down the barrel a little. Nobody has a crosshair or dash guide on TV.
      view.update(state, content, "", (q) => q, { x: p.x + 8 * Math.cos(p.aim), y: p.y + 8 * Math.sin(p.aim) }, dt);
    },
    event(fx, state, content, focus) { view.event(fx, state, content, focus); },
    pause() { view.wipe(); },
    eligible(p, _, state, content) {
      if (!p.alive || p.ghost) return false;
      if (state.phase !== "results" || state.winner === "Draw") return true;
      const side = content.modes[state.mode]?.teams >= 2 ? `${TEAM_NAMES[p.team]} team` : p.name;
      return state.winner.startsWith(`${side} wins the `);
    },
    subject(fx) {
      if (fx.k === "giant" || fx.k === "stomp" || (fx.k === "hit" && fx.off)) return fx.id;
      if (fx.k === "down" || fx.k === "fall") return fx.by;
    },
    score(p, _, state, content) {
      const m = content.modes[state.mode];
      if (m?.winBy === "last") return p.wins;
      // Fewer falls break a tie in solo KO Race.
      return p.kos - (m?.finale && m.teams < 2 ? p.falls / 65536 : 0);
    },
    label(p, _, state, content) { return String(content.modes[state.mode]?.winBy === "last" ? p.wins : p.kos); },
    team(team, state, content) {
      if (content.modes[state.mode]?.winBy === "last") return state.teamWins[team] ?? 0;
      let total = 0;
      for (const p of state.players.values()) if (p.inGame && p.team === team) total += p.kos;
      return total;
    },
    caption(state, content) {
      if (state.phase !== "playing") return "";
      const mode = content.modes[state.mode];
      if (isFinale(mode, state.timer)) return "Knockouts count twice";
      if (state.star < 0) return "Giant star incoming";
      if (mode?.winBy === "last" && !mode.respawn) {
        let left = 0;
        for (const p of state.players.values()) if (p.inGame && p.alive && !p.ghost) left++;
        return `${left} still standing`;
      }
      return "";
    },
  };
});
