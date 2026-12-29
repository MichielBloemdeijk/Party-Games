import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { BAG_ART, FOUND_ART, FREE_ART, START_ART, photoOf } from "../art.ts";
import { onDisplay } from "../client/postcards.ts";
import { displayBench, placeOf } from "../home.ts";
import { about } from "../perks.ts";
import { AWARDS, earned, fromAlbum, fromBadges, type Progress } from "../showcase.ts";
import { ShipSim } from "../sim.ts";

function game(files = new Map<string, any>()) {
  const albums = new Map<string, Progress>();
  const sim = new ShipSim({ rng: rngFrom(4),
    tell: (id, type, data) => { if (type === "album") albums.set(id, (data as { progress: Progress }).progress); },
    keep: { read: (id) => files.get(id), write: (id, make) => { files.set(id, JSON.parse(JSON.stringify(make()))); } },
  });
  const join = (id: string) => { sim.addPlayer(id, id); sim.enter(id); sim.order(id, { k: "mine" }); };
  const display = (award: string, on = true, id = "ann") => sim.order(id, { k: "display", award, on });
  const home = (id = "ann") => sim.state.homes.get(id)!;
  return { sim, files, albums, join, display, home };
}
const badges = ["crumble", "splat", "flare", "", ""].map((game, i) => ({ game, id: ["leap", "leap", "mark", "toasters", "onemore"][i] }));
const victories = ["battle", "planet", "war"].map((k) => ({ k, n: k, title: k, who: ["ann"] }));

it("only counts different earned stickers, paint, finds and completed badges", () => {
  const album = [...FREE_ART, ...START_ART, photoOf(1, 0), BAG_ART[0], BAG_ART[0], FOUND_ART[1]];
  expect(fromAlbum(album, ["unknown"], false)).toEqual({ bee: 1, ray: 1, chest: 0, suns: 0 });
  expect(fromBadges([badges[0], badges[0], { game: "flare", id: "toasters" }, badges[4]])).toEqual({ nova: 3, pearl: 3, orbit: 2, toast: 0, midnight: 1 });
  const g = game();
  g.join("ann"); g.join("bob");
  g.sim.loot.ledger.found.piano = { by: "ann", session: 1 };
  g.sim.loot.ledger.shared.push("piano");
  g.sim.changed("ann"); g.sim.changed("bob");
  expect(g.albums.get("ann")).toEqual({ chest: 1 });
  expect(g.albums.get("bob")).toEqual({});
  g.sim.person("ann").stack = ["stickers", "gold"];
  g.sim.loot.bag("ann"); g.sim.loot.bag("ann");
  expect(g.albums.get("ann")).toEqual({ chest: 1, bee: 3, suns: 1 });
});

it("accepts a badge snapshot before the album and refreshes it with later awards and War news", () => {
  const g = game(), { sim } = g;
  sim.addPlayer("ann", "Ann"); sim.enter("ann");
  sim.onAchievements("ann", badges.slice(0, 1));
  sim.order("ann", { k: "mine" });
  expect(g.albums.get("ann")).toEqual({ nova: 1, pearl: 1, orbit: 1 });
  sim.onAchievements("ann", badges);
  sim.onSay("war", "news", { k: "news", list: victories });
  sim.person("ann").album.push(...FOUND_ART);
  sim.person("ann").stack = ["gold", "stickers"];
  sim.loot.bag("ann"); sim.loot.bag("ann");
  sim.loot.ledger.found.piano = { by: "ann", session: 1 }; sim.changed("ann");
  expect(AWARDS.filter((id) => earned(g.albums.get("ann")!, id))).toEqual(AWARDS);
});

it("only changes the owner's display, one per kind, without changing perks or pieces", () => {
  const g = game(), { sim } = g;
  g.join("ann"); g.join("bob");
  const ship = sim.state.ships.get("ann")!, before = about(ship), h = g.home(), n = h.pieces.size;
  expect(g.display("nova")).toBe(false);
  sim.onAchievements("ann", badges);
  expect(sim.order("ann", { k: "display", award: "toast", on: "false" })).toBe(false);
  expect(g.display("__proto__")).toBe(false);
  expect(g.display("nova", true, "bob")).toBe(false);
  for (const id of ["nova", "pearl", "midnight", "toast", "orbit"]) expect(g.display(id)).toBe(true);
  expect(g.display("nova", false)).toBe(false);
  expect(Object.fromEntries(h.display)).toEqual({ trophy: "orbit", chair: "pearl", lights: "midnight", pal: "toast" });
  expect(g.display("toast", false)).toBe(true);
  expect(h.display.has("pal")).toBe(false);
  expect(onDisplay(h).map((card) => card.title).sort()).toEqual(["After party", "Grand orbit", "Pearl shell"]);
  expect([g.home("bob").display.size, about(ship), h.pieces.size, "progress" in h]).toEqual([0, before, n, false]);
});

it("finds space after removing the last garden bench without creating pieces or changing planet ownership", () => {
  const g = game(); g.join("ann");
  const home = g.home();
  for (const [k, p] of home.pieces) if (p.what === "gardenbench") home.pieces.delete(k);
  const left = home.pieces.size;
  expect(displayBench(home).what).toBe("gardenbench");
  expect(placeOf("ann", home).id).toBe("ann");
  expect(home.pieces.size).toBe(left);
});

it("restores displays for visitors even before the owner returns and accepts old homes without a collection", () => {
  const g = game(); g.join("ann"); g.sim.tick(0.1);
  g.sim.onSay("war", "news", { k: "news", list: victories });
  g.sim.onAchievements("ann", badges);
  g.display("toast"); g.display("rocket");
  const next = game(g.files); next.join("bob");
  expect(Object.fromEntries(next.home().display)).toEqual({ pal: "toast", trophy: "rocket" });
  next.join("ann");
  expect(next.display("pearl")).toBe(true);
  const old = g.files.get("home-ann");
  delete old.progress; delete old.display;
  const legacy = game(g.files); legacy.join("ann");
  expect(legacy.home().display.size).toBe(0);
  expect(legacy.display("throne")).toBe(true);
  expect(legacy.display("pearl")).toBe(false);
  Object.assign(g.files.get("home-ann"), { progress: { toast: "no", pearl: -1 }, display: ["pearl", "toast", "bad"] });
  const corrupt = game(g.files); corrupt.join("ann");
  expect(corrupt.home().display.size).toBe(0);
  expect(corrupt.home().pieces.size).toBe(g.home().pieces.size);
});
