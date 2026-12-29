import { highlight } from "./highlight.ts";
import { Vector3 } from "three";
import { broadcast } from "../../../core/client/broadcast.ts";
import { noGraphics } from "../../../core/client/device.ts";
import { LIT, STOP, type BusState, type Fx } from "../schema.ts";
import { rideLength, ridesIn } from "../sim.ts";
import type { Content } from "../spec.ts";
import { loadHeroes } from "./hero.ts";
import { initTones, tone } from "./sounds.ts";
import { View, type Place } from "./view.ts";

if (!noGraphics) await loadHeroes();
await broadcast<BusState, Content, Fx>("walk", (canvas) => {
  const view = new View(canvas), riders = new Map<string, Place>(), calm = matchMedia("(prefers-reduced-motion: reduce)");
  view.setMobile(matchMedia("(pointer: coarse)").matches);
  let seed = -1, motor = 0, focus = "";
  const point = new Vector3(), aim = new Vector3(), direction = new Vector3();
  // Follow in the bus's own coordinates so bends in the road never pull the camera off a rider.
  view.frameBus = (state, content, dt) => {
    const cam = view.camera, p = state.players.get(focus), at = riders.get(focus);
    const live = state.phase === "playing" && !state.pause, follow = live && p?.alive && at;
    // A TV opened mid-stop has missed the bell. Read the brakes from the same clock as the bus.
    const brake = live && state.what === STOP && state.time - state.since >= content.bell.main.warn - 0.15;
    const lit = state.what === LIT;
    const x = brake ? state.long * 0.45 : follow ? follow.x * (lit ? 0.35 : 1) : 0;
    const y = !brake && follow ? follow.y : 0;
    const k = 1 - Math.exp(-dt * (brake ? 6 : 3.2));
    point.x += (x - point.x) * k; point.z += (y - point.z) * k;
    const zoom = calm.matches || !live || lit ? 1 : brake ? 0.91 : p?.seat || p?.pull ? 1.28 : 1.12;
    cam.zoom += (zoom - cam.zoom) * k;
    cam.updateProjectionMatrix();
    // Keep the horizon and the bus's own tilt and impact reactions. Lead the riders through the windscreen.
    const target = view.place(point.x, point.z, 1);
    cam.getWorldDirection(direction);
    aim.copy(target).sub(cam.position);
    const depth = aim.dot(direction);
    aim.copy(cam.position).addScaledVector(direction, depth).lerp(target, calm.matches ? 0.2 : 0.62);
    cam.lookAt(aim); cam.updateMatrixWorld();
  };
  return {
    highlight,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound: initTones,
    pause() { seed = -1; },
    draw(state, content, id, dt) {
      focus = id;
      if (state.seed !== seed) { seed = state.seed; riders.clear(); point.set(0, 0, 0); view.camera.zoom = 1; motor = 0; }
      // Smooth the received steps, but never drag a rider across the bus after a jump back in.
      for (const [id, p] of state.players) {
        if (!p.inGame) continue;
        const q = riders.get(id);
        if (!q) riders.set(id, { x: p.x, y: p.y, aim: p.aim, z: 0 });
        else {
          const k = p.seat || Math.hypot(q.x - p.x, q.y - p.y) > 3 ? 1 : 1 - Math.exp(-dt * 22);
          q.x += (p.x - q.x) * k; q.y += (p.y - q.y) * k; q.aim = p.aim;
        }
      }
      view.pace(dt * 1000);
      // A spectator has no character, outline, local grip hints or vibration.
      view.update(state, content, "watch", id => riders.get(id)!, null, dt);
      if (state.phase !== "results" && (motor -= dt) <= 0) {
        motor = 0.2 - Math.min(0.12, view.speed * 0.005);
        tone("motor", view.speed > 1 ? 0.14 + view.speed * 0.008 : 0.06);
      }
    },
    event(f) {
      view.event(f);
      if (f.k === "lit") tone("lit", 0.6);
    },
    // Official places include the time at the wheel when points are tied.
    score(p) { return p.kos + (p.place ? 1 / (1 + p.place) : 0); },
    team(team, state) {
      let total = 0;
      for (const p of state.players.values()) if (p.inGame && p.team === team) total += p.kos;
      return total;
    },
    label(p) { return String(p.kos); },
    eligible(p, _id, state) { return state.phase === "results" ? p.place === 1 : p.alive; },
    remaining(state, content) {
      if (state.pause > 0) return state.pause;
      const mode = content.modes[state.mode];
      if (mode) return rideLength(mode) - state.time;
    },
    caption(state, content) {
      if (state.pause > 0 && state.time > 0) return "Next ride";
      if (state.what === STOP) return state.last ? "Last stop" : "Stopping!";
      if (state.what === LIT) return "Button lit";
      const mode = content.modes[state.mode];
      return mode ? `Ride ${state.ride + 1}/${ridesIn(mode)}` : "";
    },
    subject(f) {
      if (f.k === "ding" || f.k === "seat" || f.k === "hat" || f.k === "swing") return f.id;
      if (f.k === "out") return f.by;
    },
  };
});
