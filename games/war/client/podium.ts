import * as THREE from "three";
import { ModernBody } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import type { Looks } from "../../../core/client/looks/index.ts";

export interface Platform {
  slot: HTMLElement;
  people: { color: string; skin: SkinDef }[];
  gold: boolean;
}

/** One camera for the winners. Match the platforms to the gaps in the score sheet. */
export class Podium {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(14, 1, 0.1, 80);
  private places: { slot: HTMLElement; group: THREE.Group; bodies: ModernBody[] }[] = [];
  private confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.105, 0.18), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 74);
  private bit = new THREE.Object3D();
  private time = 0;
  private width = 0;
  private height = 0;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(teams: Platform[]) {
    const key = new THREE.DirectionalLight("#fff5d5", 3), rim = new THREE.DirectionalLight("#acdfff", 3.2);
    key.position.set(-5, 9, 8);
    rim.position.set(3, 5, -6);
    this.scene.add(key, rim, new THREE.HemisphereLight("#f0eaff", "#69519e", 1.8), this.confetti);
    this.camera.position.z = 32;
    this.confetti.frustumCulled = false;
    const paint = ["#ffbf43", "#ff7179", "#76f5ff", "#fff3c1", "#b58aff"];
    for (let i = 0; i < this.confetti.count; i++) this.confetti.setColorAt(i, new THREE.Color(paint[i % paint.length]));
    for (const { slot, people, gold } of teams) {
      const group = new THREE.Group(), r = people.length > 1 ? 1.74 : 1.22;
      const disk = (radius: number, y: number, depth: number, color: string, x = 0) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.97, depth, 48), new THREE.MeshLambertMaterial({ color }));
        mesh.position.set(x, y, 0);
        group.add(mesh);
      };
      disk(r * 0.92, -0.23, 0.16, "#443464");
      disk(r, -0.13, 0.17, gold ? "#e59420" : "#3889cb");
      disk(r, -0.045, 0.06, gold ? "#ffed8e" : "#9bffff");
      disk(r * 0.91, -0.02, 0.05, "#4e4472");
      group.rotation.x = 0.21;
      const bodies = people.map(({ color, skin }, i) => {
        const body = new ModernBody(color, skin), x = (i - (people.length - 1) / 2) * 1.49;
        body.obj.position.x = x;
        // Leave the weapon on the battlefield.
        const hand = body.obj.getObjectByName("handslotr");
        if (hand) hand.visible = false;
        disk(0.56, 0.008, 0.01, "#241d3f", x);
        group.add(body.obj);
        return body;
      });
      this.scene.add(group);
      this.places.push({ slot, group, bodies });
    }
  }

  draw(dt: number, renderer: THREE.WebGLRenderer, looks: Looks, sky: THREE.Scene["background"]): void {
    this.time += dt;
    const t = this.still ? 1 : this.time, h = this.camera.position.z * 2 * Math.tan(this.camera.fov * Math.PI / 360);
    if (innerWidth !== this.width || innerHeight !== this.height) {
      this.width = innerWidth; this.height = innerHeight;
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      const unit = h / innerHeight;
      for (const { slot, group, bodies } of this.places) {
        const box = slot.getBoundingClientRect();
        const scale = Math.min(box.height / 2.98, box.width / (bodies.length === 2 ? 3.9 : 2.8));
        group.scale.setScalar(unit * scale);
        group.position.set((box.left + box.width / 2 - innerWidth / 2) * unit, (innerHeight / 2 - box.top - box.height / 2 - scale * 0.87) * unit, 0);
      }
    }
    for (const { bodies } of this.places) for (const [i, body] of bodies.entries()) {
      body.pose({ dt: this.still && this.time > 0.45 ? 0 : dt, vx: 0, vy: 0, aim: Math.PI / 2 + 0.16 * Math.sin(t * 2 + i * 3), dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: true, weapon: undefined, size: 1 });
    }
    for (let i = 0; i < this.confetti.count; i++) {
      const a = i * 73, fall = (i * 0.352 + t * (0.13 + (i % 7) * 0.014)) % 1;
      this.bit.position.set(((i * 0.618 % 1) - 0.5) * h * this.camera.aspect * 1.16 + 0.33 * Math.sin(a + t * 2), (0.5 - fall) * h * 1.2, -2);
      this.bit.rotation.set(a + 4 * t, i + t * 2, i + Math.cos(a) * t * 3);
      this.bit.updateMatrix();
      this.confetti.setMatrixAt(i, this.bit.matrix);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
    this.scene.background = sky;
    looks.use("war");
    if (!looks.render(this.scene, this.camera, { sky: "#261f50" })) renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const { bodies, group } of this.places) for (const body of bodies) { group.remove(body.obj); body.dispose(); }
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.confetti.dispose();
  }
}
