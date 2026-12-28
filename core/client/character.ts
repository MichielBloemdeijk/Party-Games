import type { SkinDef } from "../shared/common.ts";

export const COLORS = ["#4cc9f0", "#ff6b6b", "#ffd166", "#80ed99", "#c77dff", "#ff9f1c", "#f78fb3", "#2ec4b6", "#a1887f", "#5c7cfa", "#dce775", "#f1f3f8"];
/** By team number, and 0 is no team. The last two were chosen to stand out from the others for colour-blind players too. */
export const TEAM_COLORS = ["#ffffff", "#ff5a5a", "#4a8dff", "#5fd36a", "#ffd34d", "#f4f1ff", "#7a35e8"];

/** Number of teams in the current mode, set once per frame. In team modes everybody wears the team colour. */
export const teams = { count: 0 };
export const colorOf = (p?: { color: number; team: number }) => (!p ? "#ffffff" : teams.count && p.team ? TEAM_COLORS[p.team] : COLORS[p.color % COLORS.length]);
export const skinOf = (content: { skins: Record<string, SkinDef> }, p: { skin: string }): SkinDef => content.skins[p.skin] ?? Object.values(content.skins)[0];
