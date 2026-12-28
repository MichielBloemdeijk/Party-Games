import { faction, isShip, shipDef, type Budget, type Buildable, type World } from "../rules.ts";
import type { Hint } from "./tooltips.ts";

const jobs = [
  "Claim open stars, clear storms and join another fleet to make it stronger.",
  "Beat defence 1, such as a lone Scout. Avoid shields and fortified stars.",
  "Break defence 2, including a standard shield. Guard a busy border.",
  "Break any defence, even a fortress. Keep enough energy to pay for it next round.",
];

export function shipHint(w: World, owner: number, strength: number, suns: boolean): Hint {
  const d = shipDef(w.content, strength), range = Math.max(1, Math.floor(d.range + faction(w, owner).rangeBonus));
  const upkeep = Number((d.upkeep * (1 - (w.extra?.perks(owner).upkeepDiscount ?? 0))).toFixed(2));
  return {
    name: suns ? "Fleet" : d.name,
    stats: `Strength ${strength} · ${range} ${range === 1 ? "lane" : "lanes"} · ${upkeep} upkeep/rd`,
    text: suns ? "Take open stars. Join fleets to build strength, up to 4. Strength 4 breaks any defence." : jobs[strength - 1],
  };
}

export function buildHint(w: World, owner: number, what: Buildable, suns: boolean, mines: number, open: number): Hint {
  if (isShip(what)) return shipHint(w, owner, Number(what[4]), suns);
  const r = w.content.world.main, area = r.shieldReach === 1 ? "neighbouring systems" : `systems up to ${r.shieldReach} lanes away`;
  if (what === "mine") return {
    name: "Mine", stats: `${mines} built · ${open} open ${open === 1 ? "site" : "sites"} · ${w.extra ? "Local resource" : "+" + r.mineYield + " energy/round"}`,
    text: "One per system, no empire cap. Start at your Capital or one lane away. Expand from existing mines onto free planets. Each mine raises the next price.",
  };
  if (what === "gate") return { name: "Gate", stats: `${r.gateUpkeep} upkeep/round`, text: r.gatesShared ? "Link your supply lines. Fleets can jump to any gate, even a rival’s. They can jump to yours too." : "Link your supply lines and jump fleets between your gates." };
  const fort = what === "fort", defence = (fort ? r.fortDefence : r.shieldDefence) + faction(w, owner).shieldBonus;
  return { name: fort ? "Fortress" : "Shield", stats: `Defence ${defence} · ${fort ? r.fortUpkeep : r.shieldUpkeep} upkeep/round`,
    text: `Protects this star and your ${area}.` + (fort ? " Can replace a shield." : suns ? " Also protects against bursts." : "") };
}

export function energyHint(energy: number, money: Budget, mines: number, open: number, suns: boolean): Hint {
  const next = energy + money.net;
  return {
    name: "Energy per round", stats: `${money.income} income − ${money.upkeep} upkeep · ${money.net >= 0 ? "+" : ""}${money.net} net`,
    text: `${mines} mines built · ${open} open sites. ${suns ? "No upkeep in this mode." : "Connected stars earn energy. Fleets, defences and gates cost upkeep."} Expect ${next} energy next round if the map holds.`,
    warning: next < 0 ? `Short by ${-next}. Undo a purchase or risk losing every fleet.` : undefined,
  };
}
