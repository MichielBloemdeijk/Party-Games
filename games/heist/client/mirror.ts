import * as THREE from "three";

/** What wet streets and polished floors mirror: everything on layer 1, drawn again from below the floor, small and soft. */
export class Mirror {
  readonly map = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  readonly at = { value: new THREE.Matrix4() };
  readonly texture = { value: this.map.texture };
  /** 0 when nothing is drawn, so that floors only shine by themselves. */
  readonly on = { value: 0 };
  private eye = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4(); private to = new THREE.Vector3();
  constructor() { this.eye.layers.set(1); this.map.texture.minFilter = this.map.texture.magFilter = THREE.LinearFilter; }

  resize(w: number, h: number): void { const W = Math.max(4, Math.round(w)), H = Math.max(4, Math.round(h)); if (this.map.width !== W || this.map.height !== H) this.map.setSize(W, H); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, back: THREE.Color): void {
    const e = this.eye, m = camera.matrixWorld.elements;
    camera.updateMatrixWorld();
    // The camera, turned upside down below the floor.
    e.position.set(m[12], -m[13], m[14]);
    this.to.set(m[12] - m[8], -(m[13] - m[9]), m[14] - m[10]);
    e.up.set(m[4], -m[5], m[6]); e.lookAt(this.to);
    e.near = camera.near; e.far = camera.far; e.updateMatrixWorld(); e.projectionMatrix.copy(camera.projectionMatrix);
    this.at.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    // Nothing below the floor.
    this.plane.setComponents(0, 1, 0, 0.02).applyMatrix4(e.matrixWorldInverse);
    const c = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), P = e.projectionMatrix.elements, q = this.q;
    q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, sky = scene.background;
    r.shadowMap.autoUpdate = false; scene.background = back; r.setRenderTarget(this.map); r.clear(); r.render(scene, e);
    r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; scene.background = sky; this.on.value = 1;
  }
  dispose(): void { this.map.dispose(); }
}
