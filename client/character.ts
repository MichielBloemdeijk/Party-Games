import type { Content, SkinDef } from "../shared/content/spec.ts";
import type { Player } from "../shared/schema.ts";

export const COLORS = ["#4cc9f0", "#ff6b6b", "#ffd166", "#80ed99", "#c77dff", "#ff9f1c", "#f78fb3", "#2ec4b6", "#a1887f", "#5c7cfa", "#dce775", "#f1f3f8"];
export const TEAM_COLORS = ["#ffffff", "#ff5a5a", "#4a8dff", "#5fd36a", "#ffd34d"];

/** Number of teams in the current mode, set once per frame. In team modes everybody wears the team colour. */
export const teams = { count: 0 };
export const colorOf = (p?: Pick<Player, "color" | "team">) => (!p ? "#ffffff" : teams.count && p.team ? TEAM_COLORS[p.team] : COLORS[p.color % COLORS.length]);
export const skinOf = (content: Pick<Content, "skins">, p: Pick<Player, "skin">): SkinDef => content.skins[p.skin] ?? Object.values(content.skins)[0];
