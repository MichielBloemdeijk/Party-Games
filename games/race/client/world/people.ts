import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import type { Light } from "./kit.ts";

/** A crowd that jumps and waves: everybody is one flat piece that turns towards you, with a helmet, a visor and eyes like the characters of all games. One draw call. */
export class People {
  private at: number[] = []; private rnd = dice(77);
  get many(): number { return this.at.length / 4; }
  add(x: number, y: number, z: number, size = 1): void { this.at.push(x, y, z, size); }
  mesh(light: Light, airy: number, colors = ["#ff5f5f", "#4cc9f0", "#ffd166", "#6fe38c", "#c77dff", "#ff9f1c", "#ff7ab4", "#2ec4b6", "#f2f4ff", "#5c7cfa"]): THREE.Mesh | null {
    const n = this.many; if (!n) return null;
    const g = new THREE.InstancedBufferGeometry(), tint = new Float32Array(n * 3), more = new Float32Array(n * 2), c = new THREE.Color(), lit = [0, 0, 0], box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const [x, y, z] = this.at.slice(i * 4, i * 4 + 3); light.on(x, y + 1, z, 0, 0.3, 0, lit, 0); c.set(colors[Math.floor(this.rnd() * colors.length)]); tint.set([c.r * (airy + lit[0] * 0.8), c.g * (airy + lit[1] * 0.8), c.b * (airy + lit[2] * 0.8)], i * 3); more.set([this.rnd(), this.rnd()], i * 2); box.expandByPoint(v.set(x, y, z)); }
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(this.at), 4)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 3)); g.setAttribute("more", new THREE.InstancedBufferAttribute(more, 2)); g.instanceCount = n; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.ShaderMaterial({ fog: true, alphaToCoverage: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute vec4 at; attribute vec3 tint; attribute vec2 more; uniform float time; varying vec2 q; varying vec3 c; varying float wave, who;
        #include <fog_pars_vertex>
        void main() { q = position.xy; c = tint; who = more.x; float near = smoothstep(75., 25., distance(at.xyz, cameraPosition)), t = time * (6.5 + more.y * 3.) + more.x * 40.; wave = step(.45, more.y) * (.35 + .65 * near); vec3 p = at.xyz; p.y += abs(sin(t)) * (.06 + .3 * near * step(.3, more.x));
          vec2 d = normalize(cameraPosition.xz - p.xz); p += vec3(d.y, 0., -d.x) * (q.x * 1.25 + sin(t * .5) * .05 * q.y) * at.w; p.y += q.y * 1.42 * at.w; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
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
    m.uniforms.time = clock; return new THREE.Mesh(g, m);
  }
}
