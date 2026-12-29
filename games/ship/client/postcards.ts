import { SHOWCASE, isAward } from "../showcase.ts";
import type { Home } from "../schema.ts";

const LABEL = { cup: "War winner", rocketcup: "Battle winner", prize: "Prize", sign: "Law", colony: "Planet taken" };
export type Keepsake = { id: string; kind: keyof typeof LABEL; label: string; title: string; detail: string; icon: string };

/** Read the inscriptions already on the planet, with victories first and newer pieces first within a group. */
export function keepsakes(h: Home): Keepsake[] {
  const cards: Keepsake[] = [];
  for (const [id, words] of h.words) {
    const kind = h.pieces.get(id)?.what;
    if (kind !== "cup" && kind !== "rocketcup" && kind !== "prize" && kind !== "sign" && kind !== "colony") continue;
    const [title, detail = "", extra = ""] = words.split("\n");
    if (!title) continue;
    const label = kind === "colony" && Number(extra) > 1 ? `Planet taken ×${extra}` : LABEL[kind];
    cards.push({ id, kind, label, title, detail, icon: kind === "prize" ? extra : "" });
  }
  const rank = { cup: 0, rocketcup: 0, prize: 1, sign: 2, colony: 3 };
  return cards.sort((a, b) => rank[a.kind] - rank[b.kind] || Number(b.id) - Number(a.id));
}

/** Visitors can read the story behind each choice without seeing the rest of the album. */
export function onDisplay(h: Home) {
  return [...h.display.values()].filter(isAward).map((award) => ({
    id: "display-" + award, award, title: SHOWCASE[award].name, label: "On display", detail: SHOWCASE[award].won,
  }));
}
