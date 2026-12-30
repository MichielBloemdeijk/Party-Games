import { highlight } from "./highlight.ts";
import { DirectionalLight, HemisphereLight, Scene, Vector3 } from "three";
import { broadcast } from "../../../core/client/broadcast.ts";
import { software } from "../../../core/client/device.ts";
import { courseOf } from "../course.ts";
import { middle } from "../derby.ts";
import { C } from "../parts.ts";
import type { Fx, ShipState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { ChaseCamera, eligible, label, onScreen, subject } from "./television.ts";
import { DerbyView } from "./derby.ts";
import { FIRE } from "./kit.ts";
import { FarShip } from "./ship.ts";
import { ShipView } from "./view.ts";

await broadcast<ShipState, Content, Fx>("ship", canvas => {
  const view = new ShipView(canvas), chase = new ChaseCamera();
  view.setMobile(matchMedia("(pointer: coarse)").matches);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const aspect = () => Math.max(1, innerWidth) / Math.max(1, innerHeight);
  let derby: DerbyView | undefined;

  // This scene has no interiors, mailboxes, photo booths or home planets.
  const space = new Scene(), outside = new FarShip(), sun = new DirectionalLight("#ffe2b8", 3);
  sun.position.set(1, 0.8, 0.4);
  space.add(outside.obj, sun, new HemisphereLight("#cfd8ff", "#7a5a9c", software ? 2.6 : 1.2));
  space.environmentIntensity = 0.5;
  let pilot = "", t = 0, distance = 0;
  const center = new Vector3();
  return {
    highlight,
    record: s => s.derby === "race" || s.derby === "scrap",
    get camera() { return derby?.on ? derby.camera : view.camera; },
    get renderer() { return view.renderer; },
    visible: onScreen, subject, eligible,
    social: (s, c) => !s.derby && c.modes[s.mode]?.winBy === "none",
    track: s => s.phase !== "results",
    label(p, id, s, c) {
      return !s.derby && c.modes[s.mode]?.winBy === "kos" ? String(p.kos) : label(p, id, s);
    },
    remaining(s, c) {
      if (s.derby !== "race") return;
      const winner = [...s.pilots.values()].find(p => p.done && p.place === 1);
      if (winner) return Math.min(c.modes[s.mode]?.timeLimit || Infinity, winner.done + c.race.main.late) - s.timer;
    },
    private(s) {
      if (!s.derby && ![...s.players].some(([id, p]) => onScreen(p, id, s))) return "Waiting for a ship to watch";
    },
    // The pilot's official place includes race ties, late finishers and the Scrapyard survival bonus.
    score(p, id, s, c) {
      if (s.derby) return s.pilots.size + 1 - (s.pilots.get(id)?.place ?? 0);
      return c.modes[s.mode]?.winBy === "kos" ? p.kos : Number(!!s.ships.get(id)?.burn);
    },
    caption(s) {
      if (s.derby === "race") return courseOf(s.course).name;
      if (s.derby === "scrap") {
        const left = [...s.pilots.values()].filter(p => !p.pest).length;
        return `${left} ${left === 1 ? "ship" : "ships"} left`;
      }
      if (s.tourGoal) return `First to ${s.tourGoal} ${s.tourGoal === 1 ? "room" : "rooms"}`;
      return s.eve?.left ? "Party aboard!" : "";
    },
    pause() { view.hush(); },
    event(f, s) { if (s.derby) derby?.event(f); },
    draw(state, content, focus, dt, now) {
      view.pace(dt * 1000);
      if (state.derby && !derby) derby = new DerbyView({ view, me: "", state,
        watch: (camera, ships, dt) => chase.frame(state, ships, camera, dt, aspect(), still.matches) });
      chase.focus = focus;
      if (derby?.frame(content, now, dt, true)) return;

      // A pinned ship might have just opted out, before the next refresh of the camera list.
      const owner = state.players.get(focus), ship = state.ships.get(focus);
      if (!owner || !ship || !onScreen(owner, focus, state)) { view.renderer.clear(); return; }
      if (view.space.parent !== space) space.add(view.space);
      space.environment = view.scene.environment;
      view.sky(content.levels[state.level] ?? Object.values(content.levels)[0]);
      const camera = view.camera;
      const changed = pilot !== focus;
      if (changed) { pilot = focus; outside.check = 0; }
      t += dt; FIRE.value = t;
      outside.update(ship, view.colorOfShip(state, focus, ship), t, dt, true, undefined, owner.name);
      const [x, z] = middle(ship.rooms.values());
      let radius = 0;
      for (const r of ship.rooms.values()) radius = Math.max(radius, Math.hypot(r.x * C - x, r.y * C - z) + C);
      const k = changed ? 1 : 1 - Math.exp(-dt * 2);
      distance += (radius * 3.2 - distance) * k;
      const yaw = ship.a - outside.obj.rotation.y;
      outside.obj.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (changed ? 1 : 1 - Math.exp(-dt * 8));
      outside.obj.position.set(ship.x, 0, ship.y);
      center.set(x, 1, z).applyQuaternion(outside.obj.quaternion).add(outside.obj.position);
      camera.aspect = aspect(); camera.fov = 43;
      const angle = still.matches ? 0.82 : t * 0.16 + 0.82, d = distance / Math.min(1, camera.aspect);
      camera.position.set(Math.sin(angle) * d, 0.59 * d, Math.cos(angle) * d).add(center);
      camera.lookAt(center); camera.updateProjectionMatrix();
      view.heavens(dt, camera, space);
      view.renderer.render(space, camera);
    },
  };
});
