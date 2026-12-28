import * as THREE from "three";
import { TEAM_COLORS } from "../../../core/client/character.ts";
import { software, solid } from "../../../core/client/device.ts";
import type { Flag, PaintState, Tag, Zone } from "../schema.ts";
import type { Place } from "./view.ts";

const NOBODY = "#f4f1ea", DOTS = 40;
interface ZoneMesh { obj: THREE.Group; dots: THREE.InstancedMesh; wall: THREE.MeshBasicMaterial; floor: THREE.MeshBasicMaterial; key: string }
interface FlagMesh { obj: THREE.Group; cloth: THREE.Mesh; base: THREE.Mesh }

/** Draws what a mode is about: checkpoints with a ring of paint, flags, and the blots that somebody left behind. */
export class ObjectiveView {
  private scene: THREE.Object3D;
  private zones = new Map<string, ZoneMesh>();
  private flags = new Map<string, FlagMesh>();
  private tags = new Map<string, { obj: THREE.Group; mat: THREE.Material }>();
  private dot = new THREE.SphereGeometry(1, 10, 7);
  private pole = new THREE.CylinderGeometry(0.045, 0.045, 2.3, 8).translate(0, 1.15, 0);
  private knob = new THREE.SphereGeometry(0.09, 10, 8);
  private cloth = new THREE.PlaneGeometry(1.05, 0.68, 8, 1).translate(0.55, 1.9, 0);
  private foot = new THREE.CylinderGeometry(0.5, 0.62, 0.16, 20).translate(0, 0.08, 0);
  private coin = new THREE.CylinderGeometry(0.3, 0.3, 0.09, 20).rotateX(Math.PI / 2);
  private wood = solid({ color: "#e8e2d4", roughness: 0.5 });
  private fade: THREE.Texture;
  private o = new THREE.Object3D(); private c = new THREE.Color();

  constructor(scene: THREE.Object3D) {
    this.scene = scene;
    const c = document.createElement("canvas"); c.width = 4; c.height = 64;
    const g = c.getContext("2d")!, a = g.createLinearGradient(0, 0, 0, 64); a.addColorStop(0, "#ffffff00"); a.addColorStop(1, "#ffffffff"); g.fillStyle = a; g.fillRect(0, 0, 4, 64);
    this.fade = new THREE.CanvasTexture(c);
  }
  private color(team: number): string { return team ? TEAM_COLORS[team] ?? NOBODY : NOBODY; }

  private zone(z: Zone): ZoneMesh {
    const obj = new THREE.Group(), dots = new THREE.InstancedMesh(this.dot, solid({ color: "#ffffff", roughness: 0.2 }), DOTS);
    const wall = new THREE.MeshBasicMaterial({ map: this.fade, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, fog: false }), floor = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, 1.3, 40, 1, true).translate(0, 0.65, 0), wall), disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 40).rotateX(-Math.PI / 2), floor);
    disc.position.y = 0.04; ring.renderOrder = 3; disc.renderOrder = 2;
    for (let i = 0; i < DOTS; i++) {
      // Blots of paint, no two the same.
      const a = (i / DOTS) * Math.PI * 2, s = 0.17 + ((i * 7) % 5) * 0.022;
      this.o.position.set(Math.cos(a) * z.r, 0.03, Math.sin(a) * z.r); this.o.scale.set(s * 1.25, s * 0.42, s * 1.25); this.o.rotation.set(0, i, 0); this.o.updateMatrix(); dots.setMatrixAt(i, this.o.matrix); dots.setColorAt(i, this.c.set(NOBODY));
    }
    obj.add(dots, ring, disc); obj.position.set(z.x, z.z, z.y);
    return { obj, dots, wall, floor, key: "" };
  }
  private flag(team: number): FlagMesh {
    const obj = new THREE.Group(), own = solid({ color: this.color(team), roughness: 0.55, side: THREE.DoubleSide }), cloth = new THREE.Mesh(this.cloth.clone(), own), pole = new THREE.Mesh(this.pole, this.wood), knob = new THREE.Mesh(this.knob, own), base = new THREE.Mesh(this.foot, own);
    knob.position.y = 2.32;
    for (const m of [cloth, pole, base]) m.castShadow = !software;
    obj.add(pole, knob, cloth);
    return { obj, cloth, base };
  }
  private tag(team: number): { obj: THREE.Group; mat: THREE.Material } {
    const obj = new THREE.Group(), mat = solid({ color: this.color(team), roughness: 0.18 }), coin = new THREE.Mesh(this.coin, mat), rim = new THREE.Mesh(this.coin, this.wood);
    rim.scale.set(1.18, 1.18, 0.6); coin.castShadow = !software;
    obj.add(rim, coin);
    // A splash: a few drops around it.
    for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(this.dot, mat), a = i * 1.2566 + 0.3; d.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0); d.scale.setScalar(0.07 + (i % 3) * 0.02); obj.add(d); }
    return { obj, mat };
  }

  update(state: Pick<PaintState, "zones" | "flags" | "tags" | "players">, time: number, hide: string, pos: ((id: string) => Place | null)): void {
    const drop = <T extends { obj: THREE.Object3D }>(all: Map<string, T>, live: { has(id: string): boolean }, gone: (v: T) => void) => { for (const [id, v] of all) if (!live.has(id)) { this.scene.remove(v.obj); gone(v); all.delete(id); } };
    drop(this.zones, state.zones, (v) => { v.dots.dispose(); v.wall.dispose(); v.floor.dispose(); });
    drop(this.flags, state.flags, (v) => { this.scene.remove(v.base); v.cloth.geometry.dispose(); (v.cloth.material as THREE.Material).dispose(); });
    drop(this.tags, state.tags, (v) => v.mat.dispose());

    for (const [id, z] of state.zones as Iterable<[string, Zone]>) {
      let v = this.zones.get(id);
      if (!v) { this.zones.set(id, (v = this.zone(z))); this.scene.add(v.obj); }
      v.obj.position.set(z.x, z.z, z.y);
      v.obj.visible = z.on;
      if (!z.on) continue;
      const done = Math.round(z.take * DOTS), key = `${z.team},${z.by},${done}`;
      if (key !== v.key) {
        v.key = key;
        for (let i = 0; i < DOTS; i++) v.dots.setColorAt(i, this.c.set(i < done ? this.color(z.by) : this.color(z.team)));
        v.dots.instanceColor!.needsUpdate = true;
        v.wall.color.set(this.color(z.team)); v.floor.color.set(this.color(z.team));
      }
      v.wall.opacity = z.fight ? 0.45 + 0.3 * Math.sin(time * 12) : 0.45; v.floor.opacity = z.team ? 0.24 : 0.12;
    }

    for (const [id, f] of state.flags as Iterable<[string, Flag]>) {
      let v = this.flags.get(id);
      if (!v) { this.flags.set(id, (v = this.flag(Number(id)))); this.scene.add(v.obj, v.base); }
      const by = f.by ? pos(f.by) : null;
      if (f.home) v.base.position.set(f.x, f.z, f.y);
      // On the back of whoever has it. You don't see it in your own hands, but the screen tells you.
      v.obj.visible = f.by !== hide || !hide;
      if (by) { v.obj.position.set(by.x - Math.cos(by.aim) * 0.3, by.z + 0.35, by.y - Math.sin(by.aim) * 0.3); v.obj.rotation.set(0, -by.aim + Math.PI, 0); }
      else { v.obj.position.set(f.x, f.z, f.y); v.obj.rotation.set(0, 0.4, f.home ? 0 : 0.35); }
      const p = v.cloth.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(time * 7 - x * 5) * 0.12 * x); }
      p.needsUpdate = true;
    }

    for (const [id, t] of state.tags as Iterable<[string, Tag]>) {
      let v = this.tags.get(id);
      if (!v) { this.tags.set(id, (v = this.tag(t.team))); this.scene.add(v.obj); }
      v.obj.position.set(t.x, t.z + 0.75 + Math.sin(time * 3 + t.x) * 0.08, t.y); v.obj.rotation.y = time * 2.4;
      v.obj.visible = t.left > 4 || Math.sin(time * 14) > -0.3;
    }
  }
  /** One of everything, for PaintView.showRare. */
  static samples(): Pick<PaintState, "zones" | "flags" | "tags" | "players"> {
    const at = { x: 0, y: 0, z: 0 };
    return { players: new Map(), zones: new Map([["A", { ...at, r: 2, team: 1, by: 2, take: 0.5, on: true, fight: false }]]), flags: new Map([["1", { ...at, home: true, by: "", left: 0 }]]), tags: new Map([["g", { ...at, team: 1, owner: "", left: 9 }]]) } as unknown as PaintState;
  }
}
/** The colour that belongs to a checkpoint, for the screen. */
export const zoneColor = (team: number): string => (team ? TEAM_COLORS[team] ?? NOBODY : NOBODY);
