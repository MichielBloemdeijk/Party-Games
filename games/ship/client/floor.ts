import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { LAMPS } from "./craft.ts";

// What stands on a floor makes it dark: right under it, and in the shadow that the lamps throw behind it.
// The whole ship is seen once from above as heights, and from that one picture come all shadows of everything that stands still.
// People and loose things are drawn over it again and again, as soft spots.

const lite = matchMedia("(pointer: coarse)").matches, SIZE = lite ? 512 : 1024, TOP = 1.9, LAMP = 2.25;
const SCREEN = "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const target = (size: number, depth: boolean) => new THREE.WebGLRenderTarget(size, size, { depthBuffer: depth, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
/** Something that moves: where, how wide, how high above the floor, and how tall. */
export interface Shade { x: number; z: number; r: number; up: number; tall: number }
const MANY = 40;

export class FloorShade {
  private high = target(SIZE, true); private raw = target(SIZE, false); private still = target(SIZE, false); private moving = target(lite ? 256 : 512, false);
  private stage = new THREE.Scene();
  private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, TOP);
  private flat = new THREE.Camera();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private heights = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "varying float h; void main() { vec4 w = vec4(position, 1.);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nw = modelMatrix * w; h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: `varying float h; void main() { gl_FragColor = vec4(gl_FrontFacing ? clamp(h / 2., 0., 1.) : 1., 0., 0., 1.); }`, toneMapped: false });
  private cast = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { H: { value: null }, way: LAMPS.way, S: { value: new THREE.Vector2() } }, vertexShader: SCREEN, fragmentShader: `varying vec2 u; uniform sampler2D H, way; uniform vec2 S;
    float at(vec2 p) { vec2 q = p / S; return texture2D(H, vec2(q.x, 1. - q.y)).r * 2.; }
    void main() { vec2 p = u * S; float a = 0., b = 0.;
      for (int i = 0; i < 12; i++) { float t = float(i) * .5236; vec2 d = vec2(cos(t), sin(t)); a += smoothstep(.05, .2, at(p + d * (i % 2 == 0 ? .035 : .075))); b += smoothstep(.05, .3, at(p + d * (i % 2 == 0 ? .16 : .28))); }
      vec2 to = (texture2D(way, u).xy - .5) * 8.; float s = 0.;
      for (int i = 1; i <= ${lite ? 26 : 44}; i++) { float t = float(i) / ${lite ? 26 : 44}. * .88; s = max(s, smoothstep(0., .1 + .5 * t, at(p + to * t) - ${LAMP} * t - .03)); }
      gl_FragColor = vec4(min(1., a / 12. * .62 + b / 12. * .5), s, 0., 1.); }` });
  private soften = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { T: { value: null }, S: { value: new THREE.Vector2() } }, vertexShader: SCREEN, fragmentShader: `varying vec2 u; uniform sampler2D T; uniform vec2 S; void main() { vec4 c = texture2D(T, u) * 2.; float n = 2.; for (int i = 0; i < 16; i++) { float t = float(i) * .3927, k = i % 2 == 0 ? .045 : .09; c += texture2D(T, u + vec2(cos(t), sin(t)) * k / S); n += 1.; } gl_FragColor = c / n; }` });
  private spots: THREE.InstancedMesh;
  private box = new THREE.Vector4();
  constructor() {
    this.stage.overrideMaterial = this.heights; this.stage.matrixWorldAutoUpdate = true; this.eye.up.set(0, 0, -1);
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.spots = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { box: { value: this.box } }, side: THREE.DoubleSide,
      vertexShader: `varying vec2 v; varying vec3 k; uniform vec4 box; void main() { v = position.xz; k = instanceColor; vec4 w = instanceMatrix * vec4(position, 1.); gl_Position = vec4((w.xz - box.xy) * box.zw * 2. - 1., 0., 1.); }`,
      fragmentShader: `varying vec2 v; varying vec3 k; void main() { float d = length(v); gl_FragColor = vec4(k.r * (1. - smoothstep(.25, 1., d)), k.g * (1. - smoothstep(.45, 1., d)) * (1. - .55 * smoothstep(-.8, 1., v.x)), 0., 1.); }` }), MANY);
    this.spots.setColorAt(0, new THREE.Color()); this.spots.frustumCulled = false; this.spots.count = 0;
  }
  /** Looks at the whole ship from above, and works out where it is dark. */
  bake(r: THREE.WebGLRenderer, ship: THREE.Object3D): void {
    if (software) return;
    const b = LAMPS.box.value, w = 1 / b.z, d = 1 / b.w, parent = ship.parent, pos = ship.position.clone(), turn = ship.quaternion.clone(), off: THREE.Object3D[] = [], old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    ship.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!o.visible || !m) return; if (Array.isArray(m) || m.transparent || m.blending === THREE.AdditiveBlending || !m.colorWrite || !(o as THREE.Mesh).isMesh) { off.push(o); o.visible = false; } });
    this.stage.add(ship); ship.position.set(0, 0, 0); ship.quaternion.identity(); const seen = ship.visible; ship.visible = true;
    Object.assign(this.eye, { left: -w / 2, right: w / 2, top: d / 2, bottom: -d / 2 }); this.eye.updateProjectionMatrix(); this.eye.position.set(b.x + w / 2, TOP, b.y + d / 2); this.eye.lookAt(b.x + w / 2, 0, b.y + d / 2); this.eye.updateMatrixWorld();
    r.shadowMap.autoUpdate = false; r.setClearColor(0, 1); r.setRenderTarget(this.high); r.clear(); r.render(this.stage, this.eye);
    this.cast.uniforms.H.value = this.high.texture; this.cast.uniforms.S.value.set(w, d); this.quad.material = this.cast; r.setRenderTarget(this.raw); r.render(this.quad, this.flat);
    this.soften.uniforms.T.value = this.raw.texture; this.soften.uniforms.S.value.set(w, d); this.quad.material = this.soften; r.setRenderTarget(this.still); r.render(this.quad, this.flat);
    r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; r.setClearColor(clear, alpha); ship.visible = seen; ship.position.copy(pos); ship.quaternion.copy(turn); for (const o of off) o.visible = true;
    if (parent) parent.add(ship); ship.updateMatrixWorld(true);
    LAMPS.foot.value = this.still.texture;
  }
  private o = new THREE.Object3D(); private c = new THREE.Color();
  /** Everything that moves. `toward` says where the light comes from there. */
  move(r: THREE.WebGLRenderer, list: readonly Shade[], toward: (x: number, z: number, to: THREE.Vector2) => THREE.Vector2): void {
    if (software) return;
    let n = 0; const to = new THREE.Vector2(), o = this.o;
    for (const s of list) {
      if (n > MANY - 2 || s.up > 2) continue;
      const far = Math.max(0, 1 - s.up / 1.6), wide = s.r * (1 + s.up * 0.5);
      o.position.set(s.x, 0, s.z); o.rotation.set(0, 0, 0); o.scale.set(wide * 1.5, 1, wide * 1.5); o.updateMatrix(); this.spots.setMatrixAt(n, o.matrix); this.spots.setColorAt(n++, this.c.setRGB(0.95 * far * far, 0, 0));
      // Away from the lamp, and longer when the lamp is further away.
      toward(s.x, s.z, to); const l = to.length(), long = Math.min(1.7, (s.tall * l) / Math.max(0.6, LAMP - s.tall * 0.75)) * 0.5 + wide * 0.7, a = Math.atan2(-to.y, -to.x), push = long - wide * 0.8 + (s.up * l) / LAMP;
      o.position.set(s.x + Math.cos(a) * push, 0, s.z + Math.sin(a) * push); o.rotation.y = -a; o.scale.set(long, 1, wide * 1.25); o.updateMatrix(); this.spots.setMatrixAt(n, o.matrix); this.spots.setColorAt(n++, this.c.setRGB(0, 0.9 * far, 0));
    }
    this.spots.count = n; this.spots.instanceMatrix.needsUpdate = true; this.spots.instanceColor!.needsUpdate = true; this.box.copy(LAMPS.box.value);
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.shadowMap.autoUpdate = false; r.setClearColor(0, 1); r.setRenderTarget(this.moving); r.clear(); if (n) r.render(this.spots, this.flat); r.setRenderTarget(old); r.setClearColor(clear, alpha); r.shadowMap.autoUpdate = auto;
    LAMPS.move.value = this.moving.texture;
  }
}
