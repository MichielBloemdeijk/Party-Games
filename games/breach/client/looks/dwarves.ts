import * as THREE from "three";
import { TAU, ball, bead, block, box, can, cone, dome, drop, gemShape, glow, hoop, bit, cap, stick, keg, log, trunk, many, mesh, moves, slab, some, type Look, type Three } from "./shapes.ts";

const WOOD = "#8f5f36", DARK = "#54371f", IRON = "#8b95a5", STEEL = "#c3ccd8", GOLD = "#ffc03d", SKIN = "#f0b083", LEATHER = "#5a3823", LAMP = "#ffe2a0", CUT = "#d9ab74";
const metal = { metalness: 0.75, roughness: 0.36 }, shiny = { metalness: 0.9, roughness: 0.24 }, rough = { roughness: 0.95 };
/** Beards that people really have, so that the own colour of a player stays the coat, the helmet band and the rings. */
const HAIR = ["#e8762c", "#f1c453", "#8a4a24", "#efe9dd", "#c4552a", "#3f2c26", "#d9a066", "#b7b2ad"];

export const dwarves: Look = {
  cut: { sharp: 1, ledge: 0.075, layers: 1, rough: 1, worn: "#ffdcae" },
  ore: { iron: [0.36, 0], gem: [0.12, 0.12], wood: [0, 0], chest: [0, 0], stone: [0.62, 0] },
  shapes: {
    keg: () => many(keg),
    log: () => many((g) => { mesh(g, trunk, "#ffffff", [0, 0, 0], [0.5, 0.5, 1], { ...rough, vertexColors: true }); for (const s of [-1, 1]) mesh(g, box, "#2a1a10", [s * 0.09, 0.13, s * 0.507], [0.05, 0.62, 0.02], rough, [0, 0, -s * 0.6]); mesh(g, stick, "#d8c4ae", [0.24, 0.4, 0.14], [0.1, 0.3, 0.1], rough, [0.5, 0, -0.5]); }),
    nugget: () => many((g) => { mesh(g, block, "#ffffff", [0, 0, 0], [1, 0.8, 0.9], { metalness: 0.55, roughness: 0.35 }, [0.3, 0.5, 0.2]); mesh(g, block, "#ffffff", [0.42, -0.1, 0.24], [0.6, 0.5, 0.6], { metalness: 0.55, roughness: 0.35 }, [0.9, 0.2, 0.6]); mesh(g, block, "#ffd9b8", [-0.34, 0.12, -0.2], [0.5, 0.5, 0.5], { metalness: 0.55, roughness: 0.3 }, [0.2, 0.9, 0.3]); }),
    crystal: () => many((g) => {
      const c = (at: Three, w: number, h: number, turn: Three) => { const m = mesh(g, crystal, "#ffffff", at, [w, h, w], { roughness: 0.12, metalness: 0.1, emissive: "#ffffff", emissiveIntensity: 0.1, vertexColors: true }, turn); return m; };
      c([0, 0, 0], 0.34, 1.05, [0, 0.3, 0]); c([0.2, -0.05, 0.12], 0.22, 0.72, [0.5, 0, -0.55]); c([-0.22, -0.05, 0.05], 0.24, 0.62, [0.1, 1, 0.6]); c([0.02, -0.05, -0.2], 0.18, 0.5, [-0.7, 0, 0.1]); c([-0.08, -0.05, 0.24], 0.15, 0.42, [0.8, 0, 0.3]);
    }),
    chest: () => many((g) => {
      mesh(g, block, "#8a5a30", [0, 0.2, 0], [0.78, 0.42, 0.56], rough); mesh(g, log, "#9b6838", [0, 0.4, 0], [0.28, 0.24, 0.78], rough, [0, Math.PI / 2, 0]);
      for (const x of [-0.29, 0.29]) { mesh(g, block, GOLD, [x, 0.21, 0], [0.09, 0.46, 0.6], shiny); mesh(g, log, GOLD, [x, 0.4, 0], [0.3, 0.26, 0.09], shiny, [0, Math.PI / 2, 0]); }
      mesh(g, block, GOLD, [0, 0.36, 0.29], [0.18, 0.2, 0.07], shiny); mesh(g, bead, "#3a2410", [0, 0.35, 0.33], [0.03, 0.04, 0.02]); mesh(g, block, LAMP, [0, 0.4, 0], [0.76, 0.03, 0.585], glow("#ffb52e", 1.6));
    }),
  },
  block({ i, x, y, high, kind, rock, color, open, shade }, put) {
    const A = some(i), B = some(i + 40), side = (n: number, out: number): [number, number] => [x + [out, 0, -out, 0][n], y + [0, out, 0, -out][n]];
    if (kind === "wood") {
      // Old trunks lie in the rock, and their sawn ends look out.
      const turn = open[0] || open[2] ? Math.PI / 2 : 0;
      // Each trunk has a length and a thickness of its own.
      const trunk = (much: number, out: number, up: number, thick: number, n: number) => { const long = [0.82, 1.08, 1.34][Math.floor(some(i * 3 + n) * 3)], slide = (some(i * 5 + n) - 0.5) * 0.14; put("log", shade(color, much), x - out * Math.cos(turn) + slide * Math.sin(turn), up, y + out * Math.sin(turn) + slide * Math.cos(turn), thick, thick, long, 0, turn + (some(i + n * 9) - 0.5) * 0.16, some(i * 7 + n) * TAU); };
      trunk(0.4, 0.24, high * 0.5, 0.4 + A * 0.12, 1); trunk(0.3, -0.22, high * 0.48, 0.44 + B * 0.1, 2); trunk(0.48, (A - 0.5) * 0.16, high * 0.5 + 0.35, 0.34 + B * 0.1, 3);
    } else if (kind === "iron") {
      const c = shade(color, 0.8).lerp(GREY, 0.3);
      put("nugget", c, x + (A - 0.5) * 0.4, high * 0.97, y + (B - 0.5) * 0.4, 0.3, 0.3, 0.3, A * 3, B * 6);
      put("nugget", c, x - (A - 0.5) * 0.6, high * 0.95, y - (B - 0.5) * 0.5, 0.18, 0.18, 0.18, B * 3, A * 6);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.44), w = (A - 0.5) * 0.5; put("nugget", c, a + (n % 2 ? w : 0), high * 0.55, b + (n % 2 ? 0 : w), 0.28, 0.28, 0.28, A * 6, B * 6); put("nugget", c, a - (n % 2 ? w : 0), high * 0.25, b - (n % 2 ? 0 : w), 0.18, 0.18, 0.18, B * 6, A * 6); }
    } else if (kind === "gem") {
      const c = shade(color, 1);
      put("crystal", c, x + (A - 0.5) * 0.24, high * 0.9, y + (B - 0.5) * 0.24, 0.62, 0.62 + A * 0.25, 0.62, 0, B * TAU);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.36), w = (A - 0.5) * 0.36; put("crystal", c, a + (n % 2 ? w : 0), high * (0.34 + B * 0.2), b + (n % 2 ? 0 : w), 0.42, 0.46, 0.42, n === 1 ? 1.15 : n === 3 ? -1.15 : 0, B * 3, n === 0 ? -1.15 : n === 2 ? 1.15 : 0); }
    } else if (kind === "chest") put("chest", WHITE, x, high * 0.72, y, 1, 1, 1, 0, (A - 0.5) * 0.5);
    else if (kind === "keg") put("keg", WHITE, x, 0.02, y, 1.02, 1.02, 1.02, 0, some(i) * 6);
    void rock;
  },
  shine: { keg: { color: "#ff5a30", r: 2.1, power: 0.55, flicker: 0.12 }, gem: { color: "", r: 2.5, power: 0.55, flicker: 0.2 }, chest: { color: "#ffc04a", r: 1.8, power: 0.7, flicker: 0.1 } },

  character(coat, own) {
    const body = new THREE.Group(), arm = new THREE.Group(), other = new THREE.Group(), head = new THREE.Group(), bag = new THREE.Group(), pick = new THREE.Group(), sword = new THREE.Group(), bow = new THREE.Group(), feet = [new THREE.Group(), new THREE.Group()];
    let seed = 7; for (const c of own) seed = (seed * 31 + c.charCodeAt(0)) % 997;
    const hair = HAIR[seed % HAIR.length], hair2 = `#${new THREE.Color(hair).multiplyScalar(0.72).getHexString()}`, dark = `#${new THREE.Color(coat).multiplyScalar(0.55).getHexString()}`;
    // Boots with a cuff and an iron toe.
    feet.forEach((f, i) => { f.position.set(0.03, 0.08, i ? 0.13 : -0.13); mesh(f, slab, LEATHER, [0.03, 0, 0], [0.27, 0.17, 0.17], rough); mesh(f, slab, IRON, [0.13, -0.005, 0], [0.1, 0.13, 0.175], metal); mesh(f, can, "#7b5233", [-0.02, 0.1, 0], [0.095, 0.07, 0.095], rough); });
    // A barrel of a body, in the colour of the clan.
    mesh(body, ball, coat, [-0.01, 0.39, 0], [0.255, 0.25, 0.3], { roughness: 0.85 }); mesh(body, can, dark, [-0.01, 0.23, 0], [0.24, 0.12, 0.285], { roughness: 0.9 });
    mesh(body, can, LEATHER, [-0.01, 0.31, 0], [0.262, 0.075, 0.306], { roughness: 0.6 }); mesh(body, block, GOLD, [0.25, 0.31, 0], [0.05, 0.12, 0.15], shiny); mesh(body, block, LEATHER, [0.268, 0.31, 0], [0.03, 0.055, 0.075]);
    const collar = mesh(body, hoop, own, [-0.02, 0.56, 0], [0.19, 0.3, 0.215], { roughness: 0.8 }); void collar;
    const plates = [mesh(body, ball, STEEL, [0, 0.42, 0], [0.272, 0.22, 0.315], metal), ...[-1, 1].flatMap((s) => [mesh(body, dome, STEEL, [-0.02, 0.5, s * 0.27], [0.15, 0.14, 0.14], metal, [s * 0.5, 0, 0]), mesh(body, bead, GOLD, [-0.02, 0.62, s * 0.33], [0.04, 0.04, 0.04], shiny)])];
    // The head hangs from the neck: mostly nose, beard and helmet.
    head.position.set(0, 0.6, 0); body.add(head);
    mesh(head, ball, SKIN, [0.02, 0.1, 0], [0.2, 0.19, 0.21]); mesh(head, ball, "#e8925f", [0.24, 0.095, 0], [0.095, 0.082, 0.092], { roughness: 0.6 });
    for (const s of [-1, 1]) {
      mesh(head, bead, "#ffffff", [0.18, 0.155, s * 0.088], [0.045, 0.058, 0.052]); mesh(head, bead, "#1a1210", [0.215, 0.155, s * 0.08], [0.022, 0.036, 0.03], { roughness: 0.2 });
      mesh(head, slab, hair, [0.185, 0.225, s * 0.095], [0.08, 0.055, 0.14], rough, [s * -0.25, 0, 0]); mesh(head, ball, SKIN, [0.0, 0.1, s * 0.215], [0.05, 0.06, 0.035]);
      // Moustache and two braids with a ring in the player's own colour.
      mesh(head, drop, hair, [0.255, 0.06, s * 0.035], [0.12, 0.27, 0.12], rough, [s * 0.95, 0, 0.35]); mesh(head, drop, hair2, [0.17, -0.02, s * 0.15], [0.13, 0.36, 0.13], rough, [s * 0.12, 0, 0.18]);
      mesh(head, hoop, GOLD, [0.215, -0.23, s * 0.18], [0.035, 0.07, 0.035], shiny); mesh(head, bead, hair, [0.225, -0.285, s * 0.185], [0.04, 0.05, 0.04], rough);
    }
    mesh(head, drop, hair, [0.17, 0.05, 0], [0.36, 0.56, 0.46], rough, [0, 0, 0.5]); mesh(head, drop, hair2, [0.24, 0.0, 0], [0.2, 0.5, 0.22], rough, [0, 0, 0.55]); mesh(head, hoop, own, [0.4, -0.2, 0], [0.055, 0.13, 0.06], { roughness: 0.4, metalness: 0.4 });
    mesh(head, ball, hair2, [-0.1, 0.03, 0], [0.13, 0.16, 0.19], rough);
    // The helmet: steel, a band in the colour of the clan and a lamp that gives light.
    const helmet = new THREE.Group(); helmet.position.set(-0.045, 0.02, 0); helmet.rotation.z = 0.3; head.add(helmet);
    const shell = mesh(helmet, dome, coat, [-0.01, 0.16, 0], [0.245, 0.27, 0.25], { metalness: 0.35, roughness: 0.42 }), brim = mesh(helmet, hoop, IRON, [-0.01, 0.17, 0], [0.238, 0.15, 0.243], metal), ridge = mesh(helmet, slab, IRON, [-0.02, 0.32, 0], [0.4, 0.23, 0.07], metal);
    for (let n = 0; n < 6; n++) { const a = n / 6 * TAU + 0.5; mesh(helmet, bead, GOLD, [-0.01 + Math.cos(a) * 0.262, 0.18, Math.sin(a) * 0.267], [0.022, 0.022, 0.022], shiny); }
    mesh(helmet, can, IRON, [0.235, 0.3, 0], [0.085, 0.09, 0.085], metal, [0, 0, -Math.PI / 2]); mesh(helmet, can, LAMP, [0.285, 0.3, 0], [0.066, 0.02, 0.066], glow("#ffd98a", 3), [0, 0, -Math.PI / 2]);
    const horns = [-1, 1].flatMap((s) => [mesh(helmet, cone, "#f3e6c9", [0, 0.33, s * 0.31], [0.06, 0.2, 0.06], { roughness: 0.5 }, [s * 1.05, 0, 0]), mesh(helmet, cone, "#fff6df", [0, 0.44, s * 0.38], [0.04, 0.17, 0.04], { roughness: 0.5 }, [s * 0.25, 0, 0]), mesh(helmet, can, GOLD, [0, 0.29, s * 0.245], [0.07, 0.05, 0.07], shiny, [s * 1.05, 0, 0])]);
    const crown = [0, 1, 2].map((n) => mesh(helmet, gemShape, "#4affd0", [0.14 - n * 0.14, 0.43 - Math.abs(n - 1) * 0.03, 0], [0.045, 0.06, 0.045], glow("#26e8b6", 1.2)));
    // Arms with big gloves. The right one holds the tool.
    const limb = (to: THREE.Group) => { mesh(to, ball, coat, [0.05, 0, 0], [0.13, 0.1, 0.1], { roughness: 0.85 }); mesh(to, can, dark, [0.16, 0, 0], [0.075, 0.1, 0.075], { roughness: 0.85 }, [0, 0, Math.PI / 2]); mesh(to, can, "#7b5233", [0.21, 0, 0], [0.088, 0.05, 0.088], rough, [0, 0, Math.PI / 2]); mesh(to, slab, "#8d5f3a", [0.28, 0, 0], [0.15, 0.14, 0.15], rough); };
    arm.position.set(0.02, 0.48, 0.27); limb(arm); other.position.set(0.02, 0.47, -0.27); body.add(other); limb(other);
    // The pickaxe: heavy, with a head that is as wide as the dwarf.
    pick.position.set(0.29, 0, 0); pick.rotation.z = -0.9; arm.add(pick);
    mesh(pick, can, WOOD, [0, 0.2, 0], [0.032, 0.78, 0.032], rough); mesh(pick, can, LEATHER, [0, -0.06, 0], [0.04, 0.16, 0.04], rough);
    const point = [mesh(pick, block, STEEL, [0, 0.56, 0], [0.14, 0.12, 0.11], metal), mesh(pick, cone, STEEL, [0.19, 0.535, 0], [0.062, 0.32, 0.05], metal, [0, 0, -Math.PI / 2 - 0.22]), mesh(pick, cone, STEEL, [-0.19, 0.535, 0], [0.062, 0.32, 0.05], metal, [0, 0, Math.PI / 2 + 0.22])], studs = mesh(pick, gemShape, "#4affd0", [0, 0.56, 0], [0.07, 0.07, 0.085], glow("#26e8b6", 1.4)), rings = mesh(pick, can, GOLD, [0, 0.47, 0], [0.045, 0.05, 0.045], shiny);
    // An axe for the war. A dwarf does not bring a needle.
    sword.position.set(0.29, 0, 0); arm.add(sword); mesh(sword, can, WOOD, [0, 0.2, 0], [0.032, 0.74, 0.032], rough); mesh(sword, can, LEATHER, [0, -0.04, 0], [0.042, 0.16, 0.042], rough);
    const blade = [mesh(sword, half, STEEL, [0.05, 0.44, 0], [0.24, 0.24, 0.045], metal), mesh(sword, block, IRON, [0, 0.46, 0], [0.1, 0.16, 0.09], metal)], second = mesh(sword, half, STEEL, [-0.05, 0.44, 0], [0.22, 0.22, 0.045], metal, [0, Math.PI, 0]), rune = mesh(sword, gemShape, "#4affd0", [0, 0.46, 0], [0.05, 0.06, 0.07], glow("#26e8b6", 1.4));
    // The bow hangs on the back, over the bag.
    bow.position.set(-0.3, 0.5, 0.06); bow.rotation.set(0.7, 0, 0.1); const limbs = [mesh(bow, box, WOOD, [0, 0, 0], [0.05, 0.13, 0.05]), mesh(bow, can, WOOD, [0.02, 0.17, 0], [0.022, 0.26, 0.022], {}, [0, 0, 0.25]), mesh(bow, can, WOOD, [0.02, -0.17, 0], [0.022, 0.26, 0.022], {}, [0, 0, -0.25])]; mesh(bow, box, "#f3ead8", [0.045, 0, 0], [0.008, 0.58, 0.008]);
    // The bag gets bigger with what is in it.
    bag.position.set(-0.27, 0.42, -0.02); body.add(bag); mesh(bag, ball, "#a77c4a", [-0.03, 0, 0], [0.17, 0.2, 0.21], rough); mesh(bag, hoop, "#6b4526", [-0.04, 0.17, 0], [0.09, 0.12, 0.11], rough); mesh(bag, block, "#7e5a34", [-0.17, -0.05, 0.02], [0.06, 0.13, 0.17], rough);
    mesh(bag, gemShape, "#5cf2d6", [-0.04, 0.21, 0.04], [0.055, 0.07, 0.055], glow("#26e8b6", 0.9)); mesh(bag, block, "#ff9a5c", [-0.06, 0.2, -0.05], [0.08, 0.08, 0.08], metal, [0.4, 0.4, 0]);
    return {
      body, arm, feet, pick, sword, bow, head, other, bag, cap: helmet, sway: 0.13, hop: 0.09,
      wear(p) {
        const M = ["#a98a6a", "#9aa3b2", "#dfe7f2", GOLD], set = (m: THREE.Mesh, c: string) => (m.material as THREE.MeshStandardMaterial).color.set(c);
        for (const m of point) set(m, M[p.pick]); studs.visible = p.pick > 2; rings.visible = p.pick > 1;
        for (const m of blade) set(m, M[p.sword]); set(second, M[p.sword]); second.visible = p.sword > 1; rune.visible = p.sword > 2;
        for (const m of limbs) set(m, ["#7a5230", "#8f5f36", "#c78a3e", GOLD][p.bow]);
        plates.forEach((m, i) => { m.visible = p.armour > (i ? 1 : 0) || (i > 0 && p.armour > 0 && i % 2 === 1); set(m, p.armour > 2 && i % 2 === 1 ? GOLD : ["#8b95a5", "#8b95a5", STEEL, STEEL][p.armour]); });
        set(brim, p.armour > 2 ? GOLD : IRON); set(ridge, p.armour > 2 ? GOLD : p.armour > 1 ? STEEL : IRON); void shell; for (const h of horns) h.visible = p.armour > 1; for (const c of crown) c.visible = p.armour > 2;
      },
    };
  },

  furnish(what, g, color, i) {
    if (what === "barricade") {
      for (let n = 0; n < 4; n++) { const h = 0.86 + some(i + n) * 0.2; mesh(g, can, n % 2 ? "#7e5330" : WOOD, [-0.36 + n * 0.24, h / 2, (n % 2) * 0.1 - 0.05], [0.115, h, 0.115], rough); mesh(g, cone, CUT, [-0.36 + n * 0.24, h + 0.09, (n % 2) * 0.1 - 0.05], [0.115, 0.2, 0.115], rough); }
      for (const y of [0.3, 0.66]) { mesh(g, block, DARK, [0, y, 0.13], [1.02, 0.11, 0.07], rough); mesh(g, block, DARK, [0, y, -0.13], [1.02, 0.11, 0.07], rough); }
      for (const x of [-0.36, 0.36]) mesh(g, bead, IRON, [x, 0.66, 0.18], [0.045, 0.045, 0.03], metal);
      mesh(g, slab, color, [0, 0.5, 0.2], [0.36, 0.4, 0.06], { roughness: 0.6 }); mesh(g, bead, GOLD, [0, 0.52, 0.24], [0.07, 0.07, 0.04], shiny); mesh(g, block, color, [0, 0.5, -0.19], [0.36, 0.36, 0.05]);
    } else if (what === "spikes") {
      mesh(g, slab, "#3a2c22", [0, 0.03, 0], [0.94, 0.07, 0.94], rough); mesh(g, block, color, [0, 0.055, 0], [0.8, 0.05, 0.1]); mesh(g, block, color, [0, 0.055, 0], [0.1, 0.05, 0.8]);
      for (let n = 0; n < 9; n++) { const x = (n % 3 - 1) * 0.3, y = (Math.floor(n / 3) - 1) * 0.3; mesh(g, cone, STEEL, [x, 0.24, y], [0.07, 0.42, 0.07], metal, [(some(i + n) - 0.5) * 0.35, 0, (some(i - n) - 0.5) * 0.35]); mesh(g, can, IRON, [x, 0.07, y], [0.085, 0.05, 0.085], metal); }
    } else if (what === "turret") {
      mesh(g, can, "#6c7180", [0, 0.12, 0], [0.44, 0.24, 0.44], rough); mesh(g, can, "#828898", [0, 0.3, 0], [0.34, 0.16, 0.34], rough); for (let n = 0; n < 6; n++) { const a = n / 6 * TAU; mesh(g, block, "#9097a6", [Math.cos(a) * 0.38, 0.27, Math.sin(a) * 0.38], [0.15, 0.13, 0.15], rough, [0, -a, 0]); }
      const top = new THREE.Group(); top.name = "moves"; top.position.y = 0.55; g.add(top);
      mesh(top, slab, WOOD, [0, 0, 0], [0.62, 0.16, 0.2], rough); mesh(top, slab, color, [-0.06, 0.12, 0], [0.32, 0.16, 0.26]); mesh(top, bead, GOLD, [0.02, 0.21, 0], [0.06, 0.06, 0.06], shiny); mesh(top, can, IRON, [0, -0.13, 0], [0.12, 0.14, 0.12], metal);
      for (const s of [-1, 1]) mesh(top, slab, STEEL, [0.16, 0.01, s * 0.26], [0.09, 0.08, 0.46], metal, [0, s * 0.42, 0]);
      mesh(top, can, "#d9c9a8", [0.14, 0.1, 0], [0.025, 0.66, 0.025], {}, [0, 0, Math.PI / 2]); mesh(top, cone, STEEL, [0.5, 0.1, 0], [0.055, 0.16, 0.055], metal, [0, 0, -Math.PI / 2]);
      return (now) => { if (!top.userData.busy) top.rotation.y = Math.sin(now * 0.7 + i) * 1.1; };
    } else if (what === "forge") {
      // The forge is the heart of the hall: a stone oven with a chimney, bellows, an anvil and fire.
      mesh(g, slab, "#5c5148", [0, 0.1, 0], [1.24, 0.2, 1.1], rough); mesh(g, slab, "#7a6b5d", [0, 0.42, -0.12], [1.06, 0.6, 0.76], rough); for (let n = 0; n < 7; n++) mesh(g, block, n % 2 ? "#8d7c6b" : "#6a5c50", [-0.44 + (n % 4) * 0.29 + (n > 3 ? 0.14 : 0), 0.32 + Math.floor(n / 4) * 0.26, 0.27], [0.26, 0.2, 0.06], rough);
      mesh(g, slab, "#1a0d08", [0, 0.4, 0.27], [0.52, 0.4, 0.1]); mesh(g, dome, "#ff7a1a", [0, 0.24, 0.27], [0.22, 0.2, 0.08], glow("#ff5a0a", 2.4)); mesh(g, dome, "#ffd24a", [0, 0.24, 0.3], [0.13, 0.13, 0.06], glow("#ffc02e", 3.4)); mesh(g, block, IRON, [0, 0.64, 0.33], [0.66, 0.08, 0.1], metal);
      mesh(g, can, "#64574c", [0, 0.94, -0.2], [0.27, 0.5, 0.25], rough); mesh(g, can, "#85756a", [0, 1.2, -0.2], [0.33, 0.12, 0.31], rough); mesh(g, can, "#ff7a1a", [0, 1.262, -0.2], [0.2, 0.01, 0.19], glow("#ff5a0a", 1.8)); mesh(g, block, color, [0, 0.86, 0.02], [0.34, 0.3, 0.05], { roughness: 0.6 }); mesh(g, gemShape, GOLD, [0, 0.86, 0.06], [0.08, 0.1, 0.04], shiny);
      mesh(g, can, DARK, [0.82, 0.16, 0.36], [0.17, 0.32, 0.17], rough); mesh(g, slab, "#4c5462", [0.82, 0.4, 0.36], [0.46, 0.14, 0.2], metal); mesh(g, block, "#4c5462", [0.82, 0.31, 0.36], [0.2, 0.12, 0.15], metal); mesh(g, cone, "#4c5462", [1.1, 0.41, 0.36], [0.07, 0.2, 0.08], metal, [0, 0, -Math.PI / 2]); mesh(g, slab, "#ffb040", [0.76, 0.485, 0.36], [0.2, 0.035, 0.06], glow("#ff8a1f", 2));
      const f = [0, 1, 2].map((n) => moves(mesh(g, cone, n ? "#ff8a1f" : "#ffe08a", [(n - 1) * 0.13, 0.34, 0.31], [0.07, 0.24, 0.05], glow(n ? "#ff6a10" : "#ffd060", 2.6))));
      return (now) => f.forEach((m, n) => { const k = 0.7 + 0.45 * Math.abs(Math.sin(now * (6 + n * 2.3) + n * 2 + i)); m.scale.y = 0.26 * k; m.position.y = 0.24 + 0.12 * k; });
    } else if (what === "core") {
      // The heart of the clan: a big gem that floats over a stone altar.
      mesh(g, can, "#4d4a55", [0.5, 0.09, 0.5], [1.02, 0.18, 1.02], rough); mesh(g, can, "#6b6875", [0.5, 0.24, 0.5], [0.8, 0.14, 0.8], rough); mesh(g, hoop, GOLD, [0.5, 0.19, 0.5], [0.86, 0.2, 0.86], shiny); mesh(g, can, "#3d3a45", [0.5, 0.36, 0.5], [0.42, 0.14, 0.42], rough); mesh(g, can, color, [0.5, 0.435, 0.5], [0.34, 0.02, 0.34], glow(color, 1.6));
      for (let n = 0; n < 4; n++) { const a = n / 4 * TAU + Math.PI / 4, x = 0.5 + Math.cos(a) * 0.82, y = 0.5 + Math.sin(a) * 0.82; mesh(g, slab, "#7d7a88", [x, 0.42, y], [0.2, 0.6, 0.2], rough, [0, -a, 0]); mesh(g, slab, GOLD, [x, 0.74, y], [0.26, 0.09, 0.26], shiny, [0, -a, 0]); mesh(g, gemShape, color, [x, 0.9, y], [0.08, 0.12, 0.08], glow(color, 1.2)); }
      const heart = new THREE.Group(); heart.name = "moves"; heart.position.set(0.5, 1.02, 0.5); g.add(heart);
      const gem = moves(mesh(heart, facet, color, [0, 0, 0], [0.37, 0.54, 0.37], { ...glow(color, 0.55), roughness: 0.08, metalness: 0.1 })), ring = moves(mesh(heart, hoop, GOLD, [0, 0, 0], [0.52, 0.16, 0.52], shiny, [0.3, 0, 0]));
      return (now) => { heart.position.y = 1.02 + Math.sin(now * 1.6 + i) * 0.06; gem.rotation.y = now * 0.6; ring.rotation.set(0.28 + Math.sin(now * 0.8) * 0.12, now * -0.5, 0.1); };
    }
  },
  lights: { forge: { color: "#ff8a2e", r: 6.5, power: 2.4, flicker: 0.22, dy: 0.7 }, core: { r: 6, power: 1.5, flicker: 0.06, dx: 0.5, dy: 0.5 }, turret: { r: 1.6, power: 0.3 } },
  arrow(g, color) { mesh(g, can, "#d9c9a8", [0, 0, 0], [0.028, 0.6, 0.028], {}, [0, 0, Math.PI / 2]); mesh(g, cone, "#e8eef5", [0.34, 0, 0], [0.06, 0.17, 0.06], metal, [0, 0, -Math.PI / 2]); for (const a of [0, Math.PI / 2]) mesh(g, box, color, [-0.26, 0, 0], [0.16, 0.12, 0.014], glow(color, 0.5), [a, 0, 0]); },
  bomb(g) { mesh(g, log, "#b8442c", [0, 0.06, 0], [0.19, 0.19, 0.36], { roughness: 0.6 }, [0, 0.4, 0]); for (const s of [-1, 1]) mesh(g, log, "#3b3f49", [Math.sin(0.4) * s * 0.12, 0.06, Math.cos(0.4) * s * 0.12], [0.2, 0.2, 0.05], metal, [0, 0.4, 0]); mesh(g, can, "#e8dcc0", [0, 0.28, 0], [0.018, 0.14, 0.018], {}, [0.3, 0, 0.3]); mesh(g, bead, "#ffd24a", [-0.03, 0.36, 0.03], [0.06, 0.06, 0.06], glow("#ff8a1f", 4)); },
  wall(g, n) {
    // Cut stones, each a little different, under a row of heavy caps.
    let y = 0, r = n * 9 + 3;
    for (let row = 0; row < 4; row++) {
      const h = [0.62, 0.52, 0.48, 0.4][row], off = row % 2 ? 0.34 : 0; let z = -1 + (off ? -0.0 : 0);
      while (z < 0.999) { const l = Math.min(1 - z, off && z === -1 ? 0.5 : 0.78 + some(r++) * 0.42), far = 1 - z - l < 0.2 ? 1 - z : l, d = 1.72 - row * 0.05 + some(r++) * 0.1, c = new THREE.Color("#7b7f90").offsetHSL((some(r++) - 0.5) * 0.03, 0, (some(r++) - 0.5) * 0.1); const cut = (some(r++) - 0.5) * 0.3; for (const s of [-1, 1]) mesh(g, block, `#${c.getHexString()}`, [(cut + s * d / 2) / 2, y + h / 2, z + far / 2], [d / 2 - s * cut - 0.01, h - 0.02, far - 0.025], rough); z += far; }
      y += h;
    }
    for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) mesh(g, slab, "#5f6372", [s * 0.5, y + 0.1, z], [0.99, 0.26, 0.985], rough); for (const z of [-0.5, 0.5]) mesh(g, slab, "#8d92a3", [0, y + 0.32, z], [1.2, 0.24, 0.62], rough);
    for (const s of [-1, 1]) { mesh(g, block, "#33364a", [s * 0.86, 1.32, 0], [0.08, 0.34, 1.9], rough); for (const z of [-0.6, 0, 0.6]) mesh(g, gemShape, "#7ad7ff", [s * 0.9, 1.32, z], [0.03, 0.12, 0.08], glow("#3fb6ff", 1.3)); }
    if (n % 2 === 0) for (const s of [-1, 1]) { mesh(g, slab, "#6a6e7e", [s * 0.92, 1.0, 0], [0.34, 2.0, 0.42], rough); mesh(g, block, IRON, [s * 1.14, 1.5, 0], [0.2, 0.07, 0.1], metal); mesh(g, can, IRON, [s * 1.2, 1.6, 0], [0.1, 0.12, 0.1], metal); mesh(g, cone, "#ffb040", [s * 1.2, 1.78, 0], [0.09, 0.28, 0.09], glow("#ff7a1a", 3)); }
  },
  wallLight: { color: "#ff9a40", r: 4.6, power: 1.5, flicker: 0.2 },
  decor: {
    frame(g) { for (const s of [-1, 1]) { mesh(g, slab, "#7a5130", [0, 0.6, s * 0.44], [0.17, 1.2, 0.15], rough); mesh(g, slab, DARK, [0, 0.05, s * 0.44], [0.26, 0.1, 0.2], rough); mesh(g, slab, "#6a4527", [0, 1.02, s * 0.34], [0.1, 0.34, 0.09], rough, [s * 0.75, 0, 0]); } mesh(g, slab, "#8c5e37", [0, 1.24, 0], [0.2, 0.17, 1.28], rough); for (const s of [-1, 1]) mesh(g, can, IRON, [0, 1.24, s * 0.44], [0.13, 0.05, 0.13], metal, [0, 0, 0]);
      mesh(g, box, "#2b2320", [0.13, 1.1, 0.26], [0.02, 0.2, 0.02]); mesh(g, can, IRON, [0.13, 1.03, 0.26], [0.07, 0.04, 0.07], metal); mesh(g, bead, LAMP, [0.13, 0.95, 0.26], [0.062, 0.075, 0.062], glow("#ffb648", 3)); mesh(g, can, IRON, [0.13, 0.87, 0.26], [0.07, 0.03, 0.07], metal); },
    lamp: { color: "#ffab4a", r: 4.4, power: 1.25, flicker: 0.1, dx: 0.13, dy: 0.2, up: 1 },
    // Pale violet, and not brighter than anybody who walks there: a stem, a lighter underside and spots.
    plant(g) { for (const [x, z, h, r] of [[0, 0, 0.34, 0.17], [0.19, 0.09, 0.22, 0.12], [-0.15, 0.13, 0.16, 0.095], [0.04, -0.17, 0.13, 0.07]] as const) {
      mesh(g, can, "#cfc3b4", [x, h / 2, z], [r * 0.3, h, r * 0.3], rough); mesh(g, can, "#cdb6d8", [x, h - r * 0.04, z], [r * 0.86, r * 0.16, r * 0.86], glow("#7a55a8", 0.1)); mesh(g, cap, "#75698a", [x, h, z], [r, r * 0.62, r], glow("#4a3a68", 0.08));
      for (const [a, up] of [[0.7, 0.45], [2.1, 0.5], [3.6, 0.42], [5.1, 0.55]]) mesh(g, bit, "#d9d0de", [x + Math.cos(a) * r * 0.66, h + r * up * 0.78, z + Math.sin(a) * r * 0.66], [r * 0.17, r * 0.12, r * 0.17], glow("#9a7cc4", 0.1));
    } },
    plantLight: { color: "#8a62c8", r: 1.5, power: 0.24, flicker: 0.08 },
    stone(g) { mesh(g, block, "#ffffff", [0, 0.09, 0], [0.26, 0.2, 0.22], rough, [0.2, 0.5, 0.1]); mesh(g, block, "#d9d4cf", [0.2, 0.05, 0.1], [0.14, 0.11, 0.12], rough, [0.5, 0.2, 0.3]); mesh(g, block, "#eae5e0", [-0.1, 0.035, 0.19], [0.09, 0.08, 0.08], rough, [0.1, 1, 0.3]); },
    rail: ["#6a4a2e", "#9aa0ad"],
  },
  floor: { second: "#7d6a58", stones: 1, wet: 0.5, kind: "dirt" },
};
const WHITE = new THREE.Color("#ffffff"), GREY = new THREE.Color("#5d4a44");
/** A crystal that stands on its foot, and a big cut gem. */
const crystal = (() => { const g = new THREE.CylinderGeometry(0.62, 0.8, 0.7, 6).translate(0, 0.35, 0).toNonIndexed(), t = new THREE.ConeGeometry(0.62, 0.32, 6).translate(0, 0.86, 0).toNonIndexed(), all = new THREE.BufferGeometry(); const a = [...g.attributes.position.array, ...t.attributes.position.array]; all.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); all.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: a.length / 3 }, (_, i) => { const y = a[i * 3 + 1], v = y < 0.1 ? 0.16 : y < 0.75 ? 0.62 : 1; return [v, v, v]; }).flat(), 3)); all.computeVertexNormals(); return all; })();
const facet = new THREE.OctahedronGeometry(1, 1);
/** Half a disc that points along x: the blade of an axe. */
const half = new THREE.CylinderGeometry(1, 0.94, 2, 18, 1, false, Math.PI * 0.16, Math.PI * 0.68).rotateX(Math.PI / 2).translate(0, 0, 0);
