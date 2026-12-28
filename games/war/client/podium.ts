import * as THREE from "three";
import { ModernBody } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

export interface Platform {
  slot: HTMLElement;
  people: { color: string; skin: SkinDef }[];
  gold: boolean;
}

/** A flared band with six points, a rolled edge and a cut stone in front. */
function crown(gold: boolean) {
  const shape = new THREE.CylinderGeometry(0.35, 0.24, 0.32, 12, 1, true);
  const p = shape.getAttribute("position");
  for (let i = 1; i < 12; i += 2) p.setY(i, -0.035);
  shape.computeVertexNormals();
  const metal = new THREE.MeshLambertMaterial({ color: gold ? "#ffb538" : "#62caff", flatShading: true, side: THREE.DoubleSide });
  const piece = new THREE.Mesh(shape, metal);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.034, 6, 24), new THREE.MeshLambertMaterial({ color: gold ? "#fff3a7" : "#c2ffff" }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.14;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.081), new THREE.MeshPhongMaterial({ color: gold ? "#ef3667" : "#8358ff", flatShading: true }));
  gem.position.set(0, -0.052, 0.3);
  piece.add(rim, gem);
  return piece;
}

function rays(gold: boolean) {
  const light = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: new THREE.Color(gold ? "#ffac74" : "#72b7ff") } },
    vertexShader: "varying vec2 p; void main(){p = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);}",
    fragmentShader: `varying vec2 p;
      uniform vec3 tint;
      void main(){
        float r = length(p) * 2.;
        float a = atan(p.y, p.x);
        float beam = smoothstep(.5,.8,cos(a * 18. + sin(a * 6.) * .45));
        float fade = 1. - smoothstep(.06,1.,r);
        gl_FragColor = vec4(tint, fade * fade * (.23 + .20 * beam));
      }`,
  }));
  light.position.set(0, 0.85, -0.65);
  return light;
}

/** One camera for the winners. Match the platforms to the gaps in the score sheet. */
export class Podium {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(14, 1, 0.1, 80);
  private places: { slot: HTMLElement; group: THREE.Group; bodies: ModernBody[] }[] = [];
  private crowns: THREE.Mesh[] = [];
  private lights: THREE.Mesh[] = [];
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
      const glow = rays(gold);
      this.lights.push(glow);
      group.add(glow);
      group.rotation.x = 0.21;
      const bodies = people.map(({ color, skin }, i) => {
        const body = new ModernBody(color, skin), x = (i - (people.length - 1) / 2) * 1.49;
        body.obj.position.x = x;
        // Leave the weapon on the battlefield.
        const hand = body.obj.getObjectByName("handslotr");
        if (hand) hand.visible = false;
        disk(0.56, 0.008, 0.01, "#241d3f", x);
        const prize = crown(gold);
        prize.position.x = x;
        this.crowns.push(prize);
        group.add(body.obj, prize);
        return body;
      });
      this.scene.add(group);
      this.places.push({ slot, group, bodies });
    }
  }

  draw(dt: number, renderer: THREE.WebGLRenderer, sky: THREE.Scene["background"]): void {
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
    for (const glow of this.lights) glow.rotation.z = t * 0.09;
    for (const prize of this.crowns) {
      const drop = Math.max(0, 1 - t * 1.6);
      prize.position.y = 2.01 + 0.045 * Math.cos(3 * t) + drop * drop * 3;
      prize.rotation.y = Math.sin(t * 2) * 0.24 + drop * Math.PI * 2;
      prize.rotation.z = Math.cos(t * 2) * 0.08;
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
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const { bodies, group } of this.places) for (const body of bodies) { group.remove(body.obj); body.dispose(); }
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.confetti.dispose();
  }
}
