// Takes only what the game uses out of the KayKit characters in art/kaykit, so they load fast on phones.
// Run: node scripts/pack-models.mjs
import fs from "node:fs";

const CLIPS = ["Idle", "Running_A", "Running_Strafe_Left", "Running_Strafe_Right", "Walking_Backwards", "2H_Ranged_Aiming", "2H_Ranged_Shoot", "2H_Ranged_Reload", "Dodge_Forward", "Jump_Idle", "Jump_Land", "Hit_A", "Throw", "Cheer"];
const KEEP = /_(ArmLeft|ArmRight|Body|LegLeft|LegRight|Cape|Hat|Helmet)$/;
const IK = /IK|control-/;

for (const name of ["Knight", "Barbarian", "Mage", "Rogue"]) {
  const file = fs.readFileSync(`art/kaykit/${name}.glb`), n = file.readUInt32LE(12);
  const g = JSON.parse(file.subarray(20, 20 + n)), bin = file.subarray(28 + n);
  const chunks = [], views = [], accessors = [], seen = new Map();
  let size = 0;
  const push = (buf, extra = {}) => {
    const pad = (4 - (buf.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, ...extra });
    chunks.push(buf, Buffer.alloc(pad));
    size += buf.length + pad;
    return views.length - 1;
  };
  const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
  const accessor = (i, target) => {
    if (seen.has(i)) return seen.get(i);
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], item = WIDTH[a.type] * BYTES[a.componentType], stride = v.byteStride ?? item;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = Buffer.alloc(a.count * item);
    for (let k = 0; k < a.count; k++) bin.copy(out, k * item, start + k * stride, start + k * stride + item);
    accessors.push({ ...a, bufferView: push(out, target ? { target } : {}), byteOffset: 0 });
    seen.set(i, accessors.length - 1);
    return accessors.length - 1;
  };

  // The animation is baked. Leave the IK controls out of the scene and the bone texture.
  // Node numbers change, but skin indices stay the same because the controls come last.
  const nodes = g.nodes.filter((node) => !IK.test(node.name));
  const index = (i) => nodes.indexOf(g.nodes[i]);
  const remap = (ids) => ids.map(index).filter((i) => i >= 0);
  for (const scene of g.scenes) scene.nodes = remap(scene.nodes);
  for (const node of g.nodes) {
    if (!node.children) continue;
    const children = remap(node.children);
    if (IK.test(node.name) && children.length) throw Error(`${name} needs a child of ${node.name}`);
    if (children.length) node.children = children;
    else delete node.children;
  }
  for (const skin of g.skins) {
    const joints = remap(skin.joints);
    if (joints.some((j, k) => j !== index(skin.joints[k]))) throw Error(`${name} needs new skin indices`);
    if (skin.skeleton !== undefined) {
      skin.skeleton = index(skin.skeleton);
      if (skin.skeleton < 0) throw Error(`${name} needs its skeleton root`);
    }
    skin.joints = joints;
    g.accessors[skin.inverseBindMatrices].count = joints.length;
  }

  const meshes = [];
  for (const node of nodes) {
    if (node.mesh === undefined) continue;
    if (!KEEP.test(node.name)) { delete node.mesh; delete node.skin; continue; }
    const m = g.meshes[node.mesh];
    meshes.push({ name: m.name, primitives: m.primitives.map((p) => ({ material: 0, indices: accessor(p.indices, 34963), attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, accessor(v, 34962)])) })) });
    node.mesh = meshes.length - 1;
  }
  const skins = g.skins.map((s) => ({ ...s, inverseBindMatrices: accessor(s.inverseBindMatrices) }));
  // All characters share one skeleton, so the animations are only needed once.
  const animations = name !== "Knight" ? undefined : g.animations.filter((a) => CLIPS.includes(a.name)).map((a) => {
    const samplers = [], channels = [];
    for (const c of a.channels) {
      const node = index(c.target.node);
      if (node < 0 || c.target.path === "scale") continue;
      const s = a.samplers[c.sampler];
      samplers.push({ ...s, input: accessor(s.input), output: accessor(s.output) });
      channels.push({ sampler: samplers.length - 1, target: { ...c.target, node } });
    }
    return { name: a.name, samplers, channels };
  });
  const img = g.images[0], iv = g.bufferViews[img.bufferView];
  const images = [{ mimeType: img.mimeType, bufferView: push(bin.subarray(iv.byteOffset ?? 0, (iv.byteOffset ?? 0) + iv.byteLength)) }];
  const out = { asset: g.asset, scene: g.scene, scenes: g.scenes, nodes, meshes, skins, ...(animations && { animations }), materials: g.materials, textures: g.textures, samplers: g.samplers, images, accessors, bufferViews: views, buffers: [{ byteLength: size }] };
  let json = Buffer.from(JSON.stringify(out));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size, 8);
  head.writeUInt32LE(json.length, 12); head.write("JSON", 16);
  mid.writeUInt32LE(size, 0); mid.write("BIN\0", 4);
  fs.writeFileSync(`public/models/${name.toLowerCase()}.glb`, Buffer.concat([head, json, mid, ...chunks]));
  console.log(name, meshes.length, "parts", animations?.length ?? 0, "clips", Math.round((28 + json.length + size) / 1024), "KB");
}
