import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { hanging, matesOf, strandsOf, tension, tied, type Point, type Strand } from "../group.ts";
import type { ElasticState, Player } from "../schema.ts";
import type { ModeDef } from "../spec.ts";

const PARTS = 24;
export const DANGLE = 1.3;
const HOLD = 0.72;

/** A single ribbon with dark edges, team rubber and a running highlight when it can sweep. */
function strip() {
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array((PARTS + 1) * 6), 3), index: number[] = [], uv: number[] = [];
  pos.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i <= PARTS; i++) {
    const a = i * 2;
    uv.push(i / PARTS, -1, i / PARTS, 1);
    if (i < PARTS) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute("position", pos); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index);
  const uniforms = { team: { value: new THREE.Color() }, heat: { value: 0 }, time: { value: 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec2 v; uniform vec3 team; uniform float heat, time;
      void main() {
        float w = abs(v.y), edge = min(.27, fwidth(v.y));
        vec3 c = team * (.74 + .44 * smoothstep(-.5, .15, v.y));
        float shine = smoothstep(.47 + edge, .16, w) * (.85 + .15 * cos(v.x * 23. - time * 10.));
        c += vec3(.24 * smoothstep(.16, .01, abs(v.y - .38))) + shine * heat;
        gl_FragColor = vec4(mix(c, vec3(.01, .008, .04), smoothstep(.66 - edge, .8 + edge, w)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, pos, uniforms };
}

export class BandsView {
  private strips = new Map<string, ReturnType<typeof strip>>();
  private knots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.33 }), 12);
  private m = new THREE.Matrix4();
  private color = new THREE.Color();
  private scene: THREE.Scene;
  sweeping = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.knots.frustumCulled = false;
    scene.add(this.knots);
  }

  update(state: ElasticState, mode: ModeDef | undefined, pos: (p: Player) => Point, me: string): void {
    const keys = new Set<string>(), now = performance.now() / 1000;
    this.sweeping = false; this.knots.count = 0;
    if (mode) for (const [id, p] of state.players) {
      if (!tied(p)) continue;
      const mates = matesOf<Player>(state.players as never, id, mode.groupSize).filter(([, q]) => tied(q));
      if (mates.some(([other]) => other < id)) continue;
      const all = [p, ...mates.map(([, q]) => q)], height = (q: Player) => hanging(q) ? HOLD - DANGLE : HOLD;
      const knot = all.reduce((n, q) => n + height(q), 0) / all.length, strands = strandsOf(all, pos);
      // A dangling or mid-yank partner disables every sweep, including the other arms of a trio.
      const mine = p.team === state.players.get(me)?.team, canSweep = state.phase === "playing" && all.every((q) => !hanging(q) && q.yankT <= 0);
      if (all.length === 3) {
        const { b } = strands[0], k = this.knots.count++;
        this.knots.setMatrixAt(k, this.m.makeTranslation(b.x, knot, b.y));
        this.knots.setColorAt(k, this.color.set(colorOf(p)));
      }
      strands.forEach((s, i) => {
        const key = `${id} ${i}`, hot = canSweep && tension(s, mode) > 0;
        if (hot && mine) this.sweeping = true;
        keys.add(key);
        this.draw(key, s, height(s.from), s.to ? height(s.to) : knot, mode, now, hot, mine);
      });
    }
    if (this.knots.count) this.knots.instanceMatrix.needsUpdate = this.knots.instanceColor!.needsUpdate = true;
    for (const [key, { mesh }] of this.strips) if (!keys.has(key)) {
      this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); this.strips.delete(key);
    }
  }

  private draw(key: string, s: Strand<Player>, ha: number, hb: number, mode: ModeDef, now: number, hot: boolean, mine: boolean): void {
    let line = this.strips.get(key);
    if (!line) { line = strip(); this.strips.set(key, line); this.scene.add(line.mesh); }
    const { mesh, pos, uniforms } = line, { a, b } = s, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const low = hanging(s.from) || (!!s.to && hanging(s.to)), stretch = Math.max(0, Math.min(1, tension(s, mode)));
    const wave = low || hot ? 0 : Math.min(d * 0.11, Math.max(0, mode.bandLength * s.part - d) * 0.21), width = low ? 0.18 : hot ? 0.24 - 0.04 * stretch : 0.115;
    uniforms.team.value.set(low && mine ? "#ff4023" : colorOf(s.from));
    uniforms.heat.value = hot ? 1.35 + stretch : low && mine ? 0.5 + 0.3 * Math.sin(now * 10) : 0;
    uniforms.time.value = now;
    mesh.material.depthTest = mesh.material.depthWrite = !low;
    for (let i = 0; i <= PARTS; i++) {
      const t = i / PARTS, end = Math.sin(t * Math.PI), off = end * wave * Math.sin(t * Math.PI * 2 + now * 2.5);
      const x = a.x + dx * t - uy * off, y = a.y + dy * t + ux * off, h = ha + (hb - ha) * t - wave * end;
      pos.setXYZ(i * 2, x - uy * width, h, y + ux * width); pos.setXYZ(i * 2 + 1, x + uy * width, h, y - ux * width);
    }
    pos.needsUpdate = true;
  }
}
