import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import type { Light } from "./kit.ts";

const COLORS = ["#ff5f5f", "#4cc9f0", "#ffd166", "#6fe38c", "#c77dff", "#ff9f1c", "#ff7ab4", "#2ec4b6", "#f2f4ff", "#5c7cfa"];
/** How near you have to be before the people in front are real shapes, and how many of them at most. */
const NEAR = software ? 17 : 27, MOST = software ? 60 : 130;
interface One { x: number; y: number; z: number; size: number; color?: string; close?: boolean; flag?: boolean }

/** A crowd that jumps and waves: everybody is one flat piece that turns towards you, with a helmet, a visor and eyes like the characters of all games. Whoever sits in front and is near becomes a real shape. Three draw calls at most. */
export class People {
  private all: One[] = []; private rnd = dice(77);
  get many(): number { return this.all.length; }
  add(x: number, y: number, z: number, size = 1, o: { color?: string; close?: boolean; flag?: boolean } = {}): void { this.all.push({ x, y, z, size, ...o }); }
  mesh(light: Light, airy: number, colors = COLORS): THREE.Object3D | null {
    const n = this.many; if (!n) return null; const out = new THREE.Group();
    const at = new Float32Array(n * 4), tint = new Float32Array(n * 3), more = new Float32Array(n * 3), c = new THREE.Color(), lit = [0, 0, 0], box = new THREE.Box3(), v = new THREE.Vector3(), eye = { value: new THREE.Vector3(0, -999, 0) };
    this.all.forEach((q, i) => { light.on(q.x, q.y + 1, q.z, 0, 0.3, 0, lit, 0); c.set(q.color ?? colors[Math.floor(this.rnd() * colors.length)]); at.set([q.x, q.y, q.z, q.size], i * 4); tint.set([c.r * (airy + lit[0] * 0.8), c.g * (airy + lit[1] * 0.8), c.b * (airy + lit[2] * 0.8)], i * 3); more.set([this.rnd(), this.rnd(), q.close ? 1 : 0], i * 3); box.expandByPoint(v.set(q.x, q.y, q.z)); });
    const g = new THREE.InstancedBufferGeometry(), I = (a: Float32Array, w: number) => new THREE.InstancedBufferAttribute(a, w);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("at", I(at, 4)); g.setAttribute("tint", I(tint, 3)); g.setAttribute("more", I(more, 3)); g.instanceCount = n; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const JUMP = "float near = smoothstep(75., 25., distance(at.xyz, cameraPosition)), t = time * (6.5 + more.y * 3.) + more.x * 40.; wave = step(.45, more.y) * (.35 + .65 * near); vec3 p = at.xyz; p.y += abs(sin(t)) * (.05 + .22 * near * step(.3, more.x));";
    const m = new THREE.ShaderMaterial({ fog: true, alphaToCoverage: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute vec4 at; attribute vec3 tint, more; uniform float time; uniform vec3 eye; varying vec2 q; varying vec3 c; varying float wave, who;
        #include <fog_pars_vertex>
        void main() { q = position.xy; c = tint; who = more.x; ${JUMP}
          float size = at.w * (more.z > .5 && distance(at.xyz, eye) < ${(NEAR - 2).toFixed(1)} ? 0. : 1.);
          vec2 d = normalize(cameraPosition.xz - p.xz); p += vec3(d.y, 0., -d.x) * (q.x * 1.25 + sin(t * .5) * .05 * q.y) * size; p.y += q.y * 1.42 * size; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float time; varying vec2 q; varying vec3 c; varying float wave, who;
        #include <fog_pars_fragment>
        float ball(vec2 p, vec2 r) { return (length(p / r) - 1.) * min(r.x, r.y); }
        void main() { vec2 p = vec2(q.x * 1.25, q.y * 1.42); float e = max(fwidth(p.x), fwidth(p.y)) * .8 + .001;
          float head = ball(p - vec2(0., .93), vec2(.27, .27)), body = ball(p - vec2(0., .4), vec2(.25, .4)), s = sin(time * 9. + who * 40.) * .16 * wave, d = min(head, body);
          for (int i = 0; i < 2; i++) { float w = i == 0 ? -1. : 1.; vec2 a = vec2(w * .2, .56), b = mix(vec2(w * .36, .22), vec2(w * (.36 + s * w), 1.12), wave > .1 && fract(who * 7. + float(i) * .5) > .3 ? 1. : 0.), pa = p - a, ba = b - a; d = min(d, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - .065); }
          float on = smoothstep(e, -e, d); if (on < .04) discard;
          vec3 k = c * (.6 + .5 * smoothstep(0., 1.2, p.y)); k = mix(k * .78, k * 1.12, smoothstep(.02, -.02, head)); k = mix(k, vec3(.012, .012, .03), smoothstep(e, -e, ball(p - vec2(.02, .9), vec2(.2, .13)))); vec2 y = vec2(abs(p.x - .04) - .065, p.y - .91); k = mix(k, vec3(.9) * max(.35, dot(c, vec3(.4))), smoothstep(e, -e, ball(y, vec2(.024, .055))));
          gl_FragColor = vec4(k, on);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` });
    m.uniforms.time = clock; m.uniforms.eye = eye; const flat = new THREE.Mesh(g, m); out.add(flat);

    // The ones in front as real shapes: one list of places that is filled again when you have moved.
    const close = this.all.map((_, i) => i).filter((i) => more[i * 3 + 2]), room = Math.min(MOST, close.length);
    if (room) {
      const s = body(), a = I(new Float32Array(room * 4), 4), b = I(new Float32Array(room * 3), 3), e = I(new Float32Array(room * 3), 3); s.setAttribute("at", a); s.setAttribute("tint", b); s.setAttribute("more", e); s.instanceCount = 0;
      const r = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
        vertexShader: `attribute vec4 at; attribute vec3 tint, more; attribute float part; uniform float time; varying vec3 c, n_, h; varying float part_;
          #include <fog_pars_vertex>
          void main() { float wave; ${JUMP} vec3 o = position, n = normal; part_ = part; h = position - vec3(0., .98, 0.);
            if (abs(part) > .5 && part < 1.5) { float up = step(.45, more.y) * step(.3, fract(more.x * 7. + (part > 0. ? .5 : 0.))), a = mix(.55, 2.65 + sin(time * 9. + more.x * 40.) * .3, up) * part, co = cos(a), si = sin(a); o -= vec3(0., .62, 0.); o = vec3(o.x * co - o.y * si, o.x * si + o.y * co, o.z) + vec3(part * .2, .62, 0.); n = vec3(n.x * co - n.y * si, n.x * si + n.y * co, n.z); }
            vec2 d = normalize(cameraPosition.xz - p.xz); vec3 side = vec3(d.y, 0., -d.x), front = vec3(d.x, 0., d.y); p += (side * o.x + vec3(0., o.y, 0.) + front * o.z) * at.w; n_ = vec3(n.x, n.y, n.z); c = tint; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `varying vec3 c, n_, h; varying float part_;
          #include <fog_pars_fragment>
          float ball(vec2 p, vec2 r) { return (length(p / r) - 1.) * min(r.x, r.y); }
          void main() { vec3 n = normalize(n_), k = c * (.52 + .42 * n.y + .3 * max(0., n.z) + .12 * n.x);
            if (part_ > 1.5) { k *= 1.12; if (h.z > 0.) { float e = fwidth(h.x) + .002; k = mix(k, vec3(.012, .012, .03) + .12 * pow(max(0., n.y * .7 + n.x * .4), 6.), smoothstep(e, -e, ball(h.xy - vec2(0., -.03), vec2(.215, .135)))); k = mix(k, vec3(.9) * max(.35, dot(c, vec3(.4))), smoothstep(e, -e, ball(vec2(abs(h.x) - .07, h.y + .02), vec2(.026, .058)))); } }
            gl_FragColor = vec4(k, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }` });
      r.uniforms.time = clock; const real = new THREE.Mesh(s, r); real.frustumCulled = false; real.visible = false; out.add(real); const last = new THREE.Vector3(1e6, 0, 0);
      flat.onBeforeRender = (_r, _s, camera) => {
        const p = camera.position; if (p.distanceToSquared(last) < 1) return; last.copy(p); eye.value.copy(p); let k = 0;
        for (const i of close) { const x = at[i * 4] - p.x, y = at[i * 4 + 1] - p.y, z = at[i * 4 + 2] - p.z; if (x * x + y * y + z * z > NEAR * NEAR) continue; for (let j = 0; j < 4; j++) a.array[k * 4 + j] = at[i * 4 + j]; for (let j = 0; j < 3; j++) { b.array[k * 3 + j] = tint[i * 3 + j]; e.array[k * 3 + j] = more[i * 3 + j]; } if (++k === room) break; }
        s.instanceCount = k; real.visible = k > 0; a.needsUpdate = b.needsUpdate = e.needsUpdate = true;
      };
    }
    // A few of them wave a flag.
    const flags = this.all.filter((q) => q.flag);
    if (flags.length) {
      const f = new THREE.InstancedBufferGeometry(), pos: number[] = [], index: number[] = [], N = 4; for (let i = 0; i <= N; i++) pos.push(i / N, 0, 0, i / N, 1, 0); for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1); pos.push(-0.04, -1.6, 0, 0, -1.6, 0, 0, 1.05, 0, -0.04, 1.05, 0); const o = (N + 1) * 2; index.push(o, o + 1, o + 2, o, o + 2, o + 3);
      f.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); f.setIndex(index); f.instanceCount = flags.length; f.boundingSphere = g.boundingSphere;
      const a = new Float32Array(flags.length * 4), b = new Float32Array(flags.length * 3); flags.forEach((q, i) => { light.on(q.x, q.y + 2, q.z, 0, 0.3, 0, lit, 0); c.set(q.color ?? "#ffffff"); a.set([q.x, q.y + 2, q.z, this.rnd() * 9], i * 4); b.set([c.r * (airy + 0.2 + lit[0]), c.g * (airy + 0.2 + lit[1]), c.b * (airy + 0.2 + lit[2])], i * 3); }); f.setAttribute("at", I(a, 4)); f.setAttribute("tint", I(b, 3));
      const w = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
        vertexShader: `attribute vec4 at; attribute vec3 tint; uniform float time; varying vec3 c; varying vec2 q;
          #include <fog_pars_vertex>
          void main() { float t = time * 3.4 + at.w, lean = sin(t * .8) * .35, x = max(0., position.x); q = position.xy; vec2 d = normalize(cameraPosition.xz - at.xz); vec3 side = vec3(d.y, 0., -d.x); float u = position.x * 1.15, y = position.y * .75 + sin(t * 2. - x * 4.) * .1 * x; vec3 p = at.xyz + side * (u * cos(lean) - y * sin(lean)) + vec3(0., u * sin(lean) + y * cos(lean), 0.); c = tint * (position.x < 0. ? .5 : .8 + .35 * sin(t * 2. - x * 4. + 1.)); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `varying vec3 c; varying vec2 q;
          #include <fog_pars_fragment>
          void main() { vec3 k = c; if (q.x > .02 && q.y < 1.01) k = mix(k, vec3(.85) * max(.3, dot(c, vec3(.5))), step(abs(q.y - .5), .16)); gl_FragColor = vec4(k, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }` });
      w.uniforms.time = clock; out.add(new THREE.Mesh(f, w));
    }
    return out;
  }
}

/** One of them: a body, a round helmet and two arms. `part` says what it is: 0 the body, -1 and 1 the arms, 2 the head. About 150 triangles. */
function body(): THREE.InstancedBufferGeometry {
  const at: number[] = [], up: number[] = [], part: number[] = [], index: number[] = [];
  const lathe = (line: [number, number][], sides: number, what: number, x = 0) => { const first = at.length / 3, w = sides + 1; line.forEach(([r, y], j) => { const [r0, y0] = line[Math.max(0, j - 1)], [r1, y1] = line[Math.min(line.length - 1, j + 1)], l = Math.hypot(r1 - r0, y1 - y0) || 1; for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); at.push(x + c * r, y, s * r); up.push((c * (y1 - y0)) / l, (r0 - r1) / l, (s * (y1 - y0)) / l); part.push(what); } }); for (let j = 0; j + 1 < line.length; j++) for (let i = 0; i < sides; i++) { const q = first + j * w + i; index.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } };
  lathe([[0.2, 0.05], [0.27, 0.3], [0.22, 0.66], [0.08, 0.76]], 7, 0); lathe([[0, 0.7], [0.18, 0.76], [0.28, 0.98], [0.19, 1.19], [0, 1.26]], 10, 2); for (const e of [-1, 1]) lathe([[0.075, 0.62], [0.065, 0.22], [0, 0.16]], 4, e);
  const g = new THREE.InstancedBufferGeometry(), F = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w); g.setAttribute("position", F(at, 3)); g.setAttribute("normal", F(up, 3)); g.setAttribute("part", F(part, 1)); g.setIndex(index); return g;
}
