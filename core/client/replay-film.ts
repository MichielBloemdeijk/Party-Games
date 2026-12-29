import * as THREE from "three";
import { software } from "./device.ts";
import { Tape, playAt } from "./replay-tape.ts";

const target = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false });

/** Everything stays on the GPU. Sample the finished game only, before adding any replay, with no pixel reads or waits. */
export class ReplayFilm {
  readonly tape: Tape<THREE.WebGLRenderTarget>;
  private readonly pixels: number;
  private readonly size = new THREE.Vector2();
  private resolve: THREE.WebGLRenderTarget | null;
  private readonly screen = new THREE.Camera();
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { a: { value: null }, b: { value: null }, mixAt: { value: 0 }, box: { value: new THREE.Vector4() } },
    vertexShader: `varying vec2 v; uniform vec4 box;
      void main() { v = uv; gl_Position = vec4(position.xy * box.zw + box.xy, 0., 1.); }`,
    fragmentShader: `varying vec2 v; uniform sampler2D a, b; uniform float mixAt;
      void main() { gl_FragColor = vec4(mix(texture2D(a, v).rgb, texture2D(b, v).rgb, smoothstep(.16, .84, mixAt)), 1.); }`,
    toneMapped: false, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  }));
  readonly renderer: THREE.WebGLRenderer;
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const phone = matchMedia("(pointer: coarse)").matches;
    this.pixels = software ? 320 * 180 : phone ? 384 * 216 : 512 * 288;
    this.tape = new Tape(software ? 14 : phone ? 18 : 20);
    this.resolve = renderer.getContextAttributes().antialias ? target(1, 1) : null;
    this.quad.frustumCulled = false;
  }

  private take = (reuse?: THREE.WebGLRenderTarget) => {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext;
    const { x, y } = r.getDrawingBufferSize(this.size), scale = Math.min(1, Math.sqrt(this.pixels / (x * y)));
    const w = Math.max(1, Math.floor(x * scale)), h = Math.max(1, Math.floor(y * scale));
    const picture = reuse ?? target(w, h);
    picture.setSize(w, h);
    let source = null;
    // A multisampled canvas can only be copied at its own size, including on Low.
    if (this.resolve) {
      this.resolve.setSize(x, y); r.setRenderTarget(this.resolve);
      r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, x, y, 0, 0, x, y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      source = r.state.getBoundFramebuffer(gl.DRAW_FRAMEBUFFER);
    }
    r.setRenderTarget(picture);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
    gl.blitFramebuffer(0, 0, x, y, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    r.setRenderTarget(null);
    return picture;
  };
  record(time: number): boolean { return this.tape.record(time, this.take); }

  finish(): void {
    this.tape.finish(t => t.dispose());
    this.resolve?.dispose(); this.resolve = null;
  }

  /** Fit the original picture even if the viewer turns the phone after the shot. */
  draw(elapsed: number, tv: boolean, frame: HTMLElement): number | undefined {
    const show = this.tape.clip && playAt(this.tape.clip, elapsed);
    if (!show) return;
    const W = innerWidth, H = innerHeight, aspect = show.a.width / show.a.height;
    const w = Math.round(Math.min(W * (tv ? 0.36 : 1), H * (tv ? 0.38 : 1) * aspect)), h = Math.round(w / aspect);
    // Leave room for the remote in channels.css. On a phone its three buttons stack.
    const inset = parent === window || W >= 1200 ? 18 : W <= 540 && H >= 440 ? 154 : 80;
    const x = tv ? W - w - 18 : (W - w) / 2, y = tv ? inset : (H - h) / 2;
    const r = this.renderer, u = this.quad.material.uniforms, clear = r.autoClear;
    u.a.value = show.a.texture; u.b.value = show.b.texture; u.mixAt.value = show.mix;
    u.box.value.set((2 * x + w) / W - 1, (2 * y + h) / H - 1, w / W, h / H);
    if (tv) Object.assign(frame.style, { width: w + "px", height: h + "px", bottom: y + "px" });
    else if (x > 1 || y > 1) frame.style.setProperty("--bars", `${y}px ${x}px`);
    else frame.style.removeProperty("--bars");
    r.autoClear = !tv;
    r.render(this.quad, this.screen);
    r.autoClear = clear;
    return show.progress;
  }
  dispose(): void {
    this.tape.clear(t => t.dispose());
    this.resolve?.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose();
  }
}
