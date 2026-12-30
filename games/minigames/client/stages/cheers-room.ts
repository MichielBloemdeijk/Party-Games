import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { layout, yard } from "../../pub-layout.ts";
import { G, drawn, dyed, mat, put, still } from "../shapes.ts";
import { barrel, brass, turned } from "./pub.ts";
import { crowd, type Person } from "./tavern.ts";

const walnut = surface("wood", { color: "#63352c", size: 0.26 });
const oak = surface("wood", { color: "#b86b3e", size: 0.23 });
const iron = mat("#2c2332", { metal: 0.45 });
const bulb = mat("#ffbd61", { glow: 2 });
const colors = solid({ vertexColors: true, roughness: 0.72 });
type Tables = ReturnType<typeof layout>["tables"];

/** Bake the table shadows and booth rugs into the planks. Clear wood between them leads back to the bar. */
function floor(root: THREE.Group, hx: number, hy: number, tables: Tables): void {
  const map = drawn(software ? 512 : 1024, (g, n) => {
    g.scale(n / 1024, n / 1024);
    let seed = 7;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    g.fillStyle = "#513029"; g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 52) {
      for (let x = -random() * 230; x < 1024;) {
        const w = 148 + random() * 146;
        g.fillStyle = ["#97593f", "#9d5c40", "#91533b", "#9e5e44"][Math.floor(random() * 4)];
        g.fillRect(x, y, w - 1.6, 50.2);
        g.fillStyle = "#ffc18052"; g.fillRect(x + 1, y + 1, w - 3, 1.8);
        for (let i = 0; i < 10; i++) {
          g.fillStyle = random() < 0.5 ? "#411b150f" : "#ffd58a12";
          g.fillRect(x + w * random() * 0.55, y + 5 + random() * 37, w * (0.12 + random() * 0.28), 1 + random() * 2);
        }
        for (const k of [8, 41]) { g.fillStyle = "#33151963"; g.fillRect(x + 5, y + k, 2, 3); }
        x += w;
      }
    }
    // Work in metres so the ends of the runners line up with the tables on every floor size.
    g.save();
    g.translate(512, 512); g.scale(512 / hx, 512 / hy);
    for (const t of tables) {
      g.save();
      g.translate(t.x, t.y);
      if (t.v > 1) {
        const side = t.v === 2, w = side ? 1.49 : 1.75, depth = side ? hx - Math.abs(t.x) : hy - t.y;
        if (side) g.rotate(-Math.sign(t.x) * Math.PI / 2);
        g.fillStyle = side ? "#67383a" : "#722d35";
        g.beginPath(); g.roundRect(-w, -1.17, 2 * w, depth + 1.9, 0.38); g.fill();
        g.strokeStyle = "#e9ab6a80";
        for (const d of [0.09, 0.23]) {
          g.lineWidth = d === 0.09 ? 0.035 : 0.018;
          g.beginPath(); g.roundRect(d - w, d - 1.17, 2 * (w - d), depth + 1.9, 0.38 - d); g.stroke();
        }
        g.fillStyle = "#ed9e5c25";
        for (let y = -0.78; y < depth; y += 0.34) for (let k = -3; k <= 3; k++) {
          const x = k * (w - 0.45) / 3;
          g.beginPath(); g.moveTo(x, y - 0.11); g.lineTo(x + 0.08, y);
          g.lineTo(x, y + 0.11); g.lineTo(x - 0.08, y); g.fill();
        }
      }
      const shade = g.createRadialGradient(0, 0, 0.48, 0, 0, 1.08);
      shade.addColorStop(0, "#290b19ac"); shade.addColorStop(1, "#2a071400");
      g.fillStyle = shade; g.fillRect(-1.1, -1.1, 2.2, 2.2);
      g.restore();
    }
    g.restore();
    const shade = g.createRadialGradient(512, 520, 195, 512, 520, 640);
    shade.addColorStop(0, "#ffbd6d10"); shade.addColorStop(1, "#230c1a91");
    g.fillStyle = shade; g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = "#e7a65a91"; g.lineWidth = 3; g.strokeRect(16, 16, 992, 982);
    g.fillStyle = "#17403f"; g.beginPath(); g.roundRect(29, -70, 966, 263, 21); g.fill();
    g.lineWidth = 2; g.beginPath(); g.roundRect(36, -70, 952, 251, 17); g.stroke();
  });
  const tile = put(root, G.plane, solid({ map, roughness: 0.78 }), 0, 0, 0, [hx * 2, 1, hy * 2], false);
  tile.userData.free = () => { map.dispose(); (tile.material as THREE.Material).dispose(); };
}

/** Backlit lettering, mounted just above the shelves behind the counter. */
function sign(root: THREE.Group, z: number): void {
  const map = drawn(512, (g) => {
    g.scale(1, 3);
    g.fillStyle = "#103033"; g.fillRect(0, 0, 512, 171);
    g.lineWidth = 5; g.strokeStyle = "#d18b4d"; g.strokeRect(7, 7, 498, 157);
    g.textAlign = "center"; g.font = "italic 900 126px Georgia, serif";
    g.shadowColor = "#ff844d"; g.shadowBlur = 20;
    g.fillStyle = "#ffe4a3"; g.fillText("Cheers", 256, 124, 456);
  });
  const plate = put(root, G.plane, new THREE.MeshBasicMaterial({ map }), 0, 2.71, z, [4.1, 1, 1.36], false);
  plate.rotation.x = 1.03;
  plate.userData.free = () => { map.dispose(); (plate.material as THREE.Material).dispose(); };
}

/** The bar ends at the north wall of the playable floor. Everything else stays outside it. */
export function furnish(root: THREE.Group, r: number): void {
  const { hx, hy } = yard(r), { tables } = layout(r), b = new THREE.Group(), lights = new Lamps(16);
  root.add(lights.obj); lights.obj.userData.free = () => lights.dispose();
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) =>
    put(b, dyed(G.box, color), colors, x, y, z, [w, h, d]);
  const guests: Person[] = [], back = -hy - 3.05;
  floor(root, hx, hy, tables); sign(root, back + 0.74);
  put(b, bevel(2 * hx + 4.6, 1, 2 * hy + 5.3, 0.16), walnut, 0, -0.54, -0.95);
  box(0, -0.75, 0, 100, 0.2, 100, "#221828");

  // Deep green panelling, warm shelves, and a continuous brass foot rail.
  box(0, 1.72, back, 2 * hx + 4.55, 3.6, 0.36, "#174440");
  box(0, 0.45, -hy - 0.65, 2 * hx + 0.28, 1, 1.3, "#48272c");
  put(b, bevel(2 * hx + 0.55, 0.24, 1.6, 0.09), oak, 0, 1, -hy - 0.62);
  for (const y of [0.27, 0.96]) put(b, G.tube, brass, 0, y, -hy + 0.2, [0.055, 2 * hx + 0.3, 0.055]).rotation.z = Math.PI / 2;
  for (let i = -8; i <= 8; i++) box(i * hx / 8, 0.46, -hy + 0.05, 0.14, 0.88, 0.15, "#9d593c");
  for (const y of [1.32, 2.27, 3.44]) put(b, bevel(2 * hx + 4.65, 0.16, 0.76), walnut, 0, y, back + 0.19);
  const bottle = turned("cheersBottle", [[0.001, 0], [0.13, 0], [0.13, 0.42], [0.06, 0.5], [0.06, 0.67], [0.001, 0.67]], 7);
  for (const side of [-1, 1]) {
    const shelf = hx - 2.65;
    const spacing = software ? 0.54 : 0.38;
    for (let i = 0; i < 2; i++) for (let k = 0; k < Math.floor(shelf / spacing); k++) {
      if ((k + i + side) % 6 === 4) continue;
      const x = side * (2.43 + k * spacing), y = 1.4 + i * 0.95, z = back + 0.34;
      const c = ["#2f8063", "#ac5931", "#336171", "#95424b"][(k + i) % 4];
      put(b, dyed(bottle, c), colors, x, y, z, [1, 0.88 + ((k + 2 * i) % 3) * 0.12, 1]);
      if (!software) put(b, dyed(G.tube, "#e5ba7b"), colors, x, y + 0.21, z, [0.134, 0.14, 0.134]);
    }
    for (const x of [side * 2.15, side * hx, side * (hx + 2.1)]) box(x, 1.7, back + 0.3, 0.24, 3.46, 0.48, "#70402d");
    for (const y of [0.71, 2.06]) {
      const cask = barrel(b, oak, iron);
      cask.position.set(side * (hx + 1.03), y, back + 1.32);
      cask.rotation.y = -Math.PI / 2; cask.scale.setScalar(0.69);
    }
    guests.push({ x: side * hx * 0.59, y: 0, z: -hy - 1.72, shirt: "#f7e3c9", cut: side < 0 ? 4 : 1, has: "beer" });
    for (const k of [0.48, 0.96]) {
      const x = side * hx * k, z = -hy - 1.1;
      put(b, G.tube, iron, x, 3.27, z, [0.031, 0.86, 0.031]);
      put(b, puck(0.17, 0.38, 0.025, 14, 0.5), brass, x, 2.91, z);
      put(b, G.low, bulb, x, 2.7, z, [0.36, 0.23, 0.36]);
      lights.add({ x, y: 2.5, z, color: "#ff963b", size: 1.34, pool: 3.8, floor: 1.16, power: 0.72 });
    }
  }

  // Only the two bigger sizes have booths. Seats and lights sit outside the walking area.
  for (const s of [-1, 1]) {
    put(b, bevel(0.27, 1.12, hy * 2 + 2.85), walnut, s * (hx + 1.82), 0.49, -0.17);
    box(s * (hx + 0.035), 0.035, 0, 0.07, 0.13, 2 * hy, "#aa623b");
  }
  for (const t of tables) if (t.v > 1) {
    const side = t.v === 2, turn = side ? -Math.sign(t.x) * Math.PI / 2 : Math.PI;
    const x = side ? Math.sign(t.x) * (hx + 0.78) : t.x, z = side ? t.y : hy + 0.75;
    const booth = new THREE.Group(), width = 1.1 * t.v + 0.5;
    b.add(booth); booth.position.set(x, 0, z); booth.rotation.y = turn;
    const leather = mat(side ? "#903041" : "#205354", { rough: 0.56 });
    put(booth, bevel(width + 0.2, 0.59, 1.44), walnut, 0, 0.26, 0);
    put(booth, bevel(width + 0.08, 1.12, 0.3, 0.09), leather, 0, 0.88, -0.52);
    put(booth, bevel(width + 0.09, 0.06, 0.31), brass, 0, 1.37, -0.52);
    for (let i = 0; i < t.v; i++) {
      const offset = (i - (t.v - 1) / 2) * 1.1;
      put(booth, bevel(1.07, 0.24, 1.04, 0.08), leather, offset, 0.59, 0.11);
      guests.push({
        x: x + offset * Math.cos(turn), y: 0.18, z: z - offset * Math.sin(turn),
        turn: turn - offset * 0.32, shirt: ["#45788c", "#b57343", "#734555", "#62977c"][(t.n + i) % 4],
        pose: "sit", has: i === 0 ? "beer" : "",
      });
    }
    for (const s of [-1, 1]) put(booth, bevel(0.28, 0.53, 1.12, 0.08), oak, s * (width / 2 - 0.1), 0.75, 0.08);
    const end = width / 2 - 0.1;
    put(booth, G.tube, brass, end, 1.12, 0, [0.09, 0.3, 0.09]);
    put(booth, G.low, bulb, end, 1.31, 0, 0.15);
    lights.add({ x: x + end * Math.cos(turn), y: 1.32, z: z - end * Math.sin(turn), color: "#ff9945", size: 1, pool: 3.25, power: 0.46 });
  }

  // Different landmarks at the sides of the room help you recognise each turn.
  for (const [s, depth] of [[-1, 0.68], [1, -0.13], [1, -0.68]]) {
    const x = s * (hx + 0.97), z = depth * hy;
    put(b, puck(0.56, 0.66, 0.045, 12, 0.41), walnut, x, 0.31, z);
    put(b, G.tube, brass, x, 0.59, z, [0.56, 0.055, 0.56]);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, tilt = i / 7 + 0.28;
      const leaf = put(b, dyed(G.low, i % 2 ? "#33745b" : "#65975e"), colors,
        x + Math.cos(a) * 0.32, 0.91, z + Math.sin(a) * 0.32, [0.09, 0.61, 0.21]);
      leaf.rotation.set(0, -a, -tilt, "YXZ");
    }
  }
  const cask = barrel(b, oak, iron);
  cask.position.set(-hx - 0.95, 0.68, -hy * 0.65);
  cask.scale.setScalar(0.62);
  root.add(still(b), crowd(guests, true).mesh);
}
