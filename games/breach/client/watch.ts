import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { CELL, type Spot } from "../cave.ts";
import { BreachState, bagOf, type Fx, type PublicMap } from "../schema.ts";
import { bagSize, type Content } from "../spec.ts";
import { impact } from "./impact.ts";
import { dress, say, skinOf } from "./skins.ts";
import { initTones, setTones, tone } from "./sounds.ts";
import { BreachView, type Known } from "./view.ts";

const mode = (s: BreachState, c: Content) => c.modes[s.mode] ?? Object.values(c.modes)[0];

await broadcast<BreachState, Content, Fx>("breach", (canvas) => {
  // Before the wall falls even the lamps, carts and fallen bags could give away a plan.
  const view = new BreachView(canvas), empty = new BreachState();
  let incoming: Known | undefined, shown: Known | undefined, raw: Content | undefined, content: Content;
  let sealed = true, tremor = 0, end = 0, blow: (Spot & { time: number }) | undefined;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  return {
    highlight,
    record: state => state.open && !sealed && !!shown && shown === incoming,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound: initTones,
    extra(data) {
      const m = data as PublicMap;
      if ("wall" in m) {
        const cells = new Uint8Array(m.w * m.h).fill(CELL.UNKNOWN);
        for (const i of m.wall) cells[i] = CELL.WALL;
        incoming = { w: m.w, h: m.h, cells, rails: [] };
        sealed = true;
      } else if ("all" in m) {
        incoming = { w: m.w, h: m.h, cells: Uint8Array.from(m.all), rails: m.rails };
        sealed = false;
      } else if (incoming && !sealed) {
        for (const [n, i] of m.at.entries()) incoming.cells[i] = m.to[n];
        if (shown === incoming) view.changed(m.at);
      }
    },
    draw(state, c, focus, dt, now) {
      // The public map and the state patch can arrive on different frames.
      if (!incoming || state.open === sealed) return;
      if (raw !== c || shown !== incoming) {
        const reveal = state.open && shown?.cells.includes(CELL.WALL) && shown.w === incoming.w && shown.h === incoming.h;
        raw = c;
        content = dress(c);
        setTones(skinOf(c));
        view.shake = reduced ? 0 : c.view.main.shake;
        if (reveal && shown) {
          // Collapse the very stones that were on screen. Replacing the whole scene would lose them.
          impact({ k: "open" }, { view, state, content, known: shown, me: focus });
          shown.cells.set(incoming.cells);
          shown.rails = incoming.rails;
          view.changed([...shown.cells.keys()]);
          incoming = shown;
        } else {
          view.sweep();
          view.setMap(incoming, content.levels[state.level] ?? Object.values(content.levels)[0], content);
          end = tremor = 0; blow = undefined;
        }
        shown = incoming;
      }
      const { w, h } = incoming, t = now / 1000, prepare = mode(state, c).prepare;
      const since = state.phase === "playing" ? state.timer - prepare : -99, step = view.since + dt;
      view.since = Math.abs(step - since) < 0.3 ? step + (since - step) * 0.08 : since;
      view.strain = sealed ? Math.max(0, Math.min(1, 1 + since / 12)) : 0;
      if (view.strain > 0 && now > tremor) {
        tremor = now + 1900 - view.strain * 1350;
        view.fx.shake(0.18 + view.strain * 0.4); tone("rumble", 0.35 + view.strain * 0.5);
      }
      const p = state.players.get(focus);
      let at: Spot = { x: w / 2 + 0.6, y: h / 2 + (reduced ? 0 : Math.sin(t * 0.16) * h * 0.22) };
      view.pan = reduced ? 0 : sealed ? 0.9 + 0.26 * Math.sin(t * 0.24) : 0.18 * Math.sin(t * 0.34);
      view.zoom = c.view.main.zoom * (sealed ? 0.78 : 1);
      if (!sealed && p) {
        // Keep both sides of a duel in frame, and open out for a fast cart ride.
        let foe = p, near = 5;
        for (const q of state.players.values()) if (q.alive && q.inGame && q.team !== p.team) {
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < near) { foe = q; near = d; }
        }
        at = { x: p.x + (foe.x - p.x) * 0.36, y: p.y + (foe.y - p.y) * 0.36 };
        view.zoom *= p.riding ? 1.25 : near < 3 ? 0.8 : 1;
      }
      if (state.phase !== "results" || sealed) end = 0;
      else if (!end) {
        end = now + 900;
        if (blow && now - blow.time < 900) { view.last(blow.x, blow.y, 1.25); end += 2000; }
      }
      view.celebrate(end && now > end ? TEAM_NAMES.findIndex((n) => !!n && state.winner.startsWith(n)) : 0, state);
      view.update(sealed ? empty : state, "", (p) => p, dt, at, false, () => !sealed, (p) => Math.min(1, bagOf(p) / bagSize(c.world.main, p.pick)));
    },
    event(fx, state, _c, focus) {
      if (!state.open || sealed || !shown || shown !== incoming || fx.k === "open") return;
      if (fx.k === "ko") blow = { x: fx.x, y: fx.y, time: performance.now() };
      impact(fx, { view, state, content, known: shown, me: focus });
    },
    track: (state) => state.open && state.phase === "playing",
    score: (p, _id, state) => state.open ? p.kos : p.wins,
    label: (p, _id, state) => state.open ? p.kos + " KO" : p.wins + " W",
    team: (n, state) => state.teamWins[n] ?? 0,
    eligible: (p, _id, state) => !state.open || p.alive,
    remaining(state, c) {
      const { prepare, fight, collapse } = mode(state, c);
      return prepare + (state.open ? fight : 0) + (state.safe < 1 ? collapse : 0) - state.timer;
    },
    caption(state, c) {
      if (state.phase !== "playing") return "";
      if (!state.open) return say(skinOf(c), "Until the wall falls");
      return state.safe < 1 ? "Last stand" : "Until the last stand";
    },
    subject(fx, state) {
      if (!state.open) return;
      if (fx.k === "ko") return fx.by;
      if (fx.k === "rob") return fx.id;
      if (fx.k === "alarm" || fx.k === "core" || fx.k === "crack") {
        const at = view.coreAt(fx.team);
        if (!at) return;
        const distance = (p: Spot) => Math.hypot(at.x - p.x, at.y - p.y);
        return [...state.players].filter(([, p]) => p.inGame && p.alive).sort((a, b) => distance(a[1]) - distance(b[1]))[0]?.[0];
      }
    },
  };
});
