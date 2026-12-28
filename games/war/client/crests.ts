import * as THREE from "three";
import { stock } from "./armada.ts";
import { SHAPES, nr } from "./emblems.ts";

/** The emblems on the land of everybody, on the outside of their home. */
export class Crests {
  readonly mesh: THREE.Mesh; private fill: ReturnType<typeof stock>; private key = "";
  constructor() {
    const S = 128, c = document.createElement("canvas"); c.width = S * 4; c.height = S * 3; const x = c.getContext("2d")!; x.fillStyle = "#fff";
    SHAPES.forEach((d, i) => { x.setTransform(S / 30, 0, 0, S / 30, (i % 4) * S + S * 0.1, Math.floor(i / 4) * S + S * 0.1); x.fill(new Path2D(d), "evenodd"); });
    const map = new THREE.CanvasTexture(c), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); map.anisotropy = 4;
    g.index = flat.index; for (const k of ["position", "uv"]) g.setAttribute(k, flat.getAttribute(k)); this.fill = stock(g, SHAPES.length, ["at", "tint"]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { map: { value: map }, k: { value: 1 } },
      vertexShader: "attribute vec4 at; attribute vec4 tint; varying vec2 u; varying vec3 c; varying float d; void main() { u = (vec2(mod(tint.a, 4.), 2. - floor(tint.a / 4.)) + uv) / vec2(4., 3.); c = tint.rgb; vec4 m = modelViewMatrix * vec4(at.xyz + position * at.w, 1.); d = length(m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; uniform float k; varying vec2 u; varying vec3 c; varying float d; void main() { gl_FragColor = vec4(c * texture2D(map, u).a * .5 * k * smoothstep(22., 48., d), 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }
  set(all: { x: number; z: number; color: string }[]): void {
    const key = JSON.stringify(all); if (key === this.key) return; this.key = key; const c = new THREE.Color();
    this.fill([all.flatMap((o) => { const d = Math.hypot(o.x, o.z) || 1; return [o.x * (1 + 5.4 / d), -2.5, o.z * (1 + 5.4 / d), 4.2]; }), all.flatMap((o) => [...c.set(o.color).toArray(), nr(o.color)])]); this.mesh.visible = all.length > 0;
  }
  update(show: number): void { (this.mesh.material as THREE.ShaderMaterial).uniforms.k.value = show; }
}
