import { el } from "../../../core/client/dom.ts";
import { artName } from "../art.ts";
import { partOf, THINGS } from "../parts.ts";
import { aboard, type Reward } from "./finds.ts";
import type { Pictures } from "./pictures.ts";
import { chest } from "./rewards.ts";
import type { Desk } from "./tools.ts";

function portrait(reward: Reward, pics: Pictures, color: string) {
  switch (reward.kind) {
    case "war": return pics.stamp(reward.card, color);
    case "stickers": return pics.art(reward.art);
    case "thing": return pics.thing(reward.thing);
    default: return pics.part(reward.part, true);
  }
}

export function previewPrizes(button: HTMLButtonElement, prizes: Reward[], pics: Pictures, color: string) {
  button.replaceChildren(prizes.length ? portrait(prizes[0], pics, color) : chest(),
    "My prizes", ...(prizes.length ? [el("b", {}, String(prizes.length))] : []), el("kbd", {}, "J"));
}

function describe(prize: Reward, desk: Desk, onPlanet: boolean) {
  switch (prize.kind) {
    case "war": return { label: prize.card.label, name: prize.card.title, info: prize.card.detail, action: onPlanet ? "See postcard" : "Visit my planet" };
    case "stickers": return { label: "Sticker", name: artName(prize.art), info: "Stick it on your ship or planet as often as you like.", action: "Use sticker" };
    case "thing": {
      const name = THINGS[prize.thing].name;
      return { label: "Goodie bag", name: name[0].toUpperCase() + name.slice(1), info: "Delivered to your ship. Pick it up and toss it to a friend.", action: "Go to my ship" };
    }
    default: {
      const part = partOf(prize.part), installed = aboard(desk.state.ships.get(desk.me)!, prize.part);
      return {
        label: prize.kind === "gold" ? "Gold paint" : "Crate part",
        name: part.name, info: prize.kind === "gold" ? "This part gets a gold finish on your ship." : part.about,
        action: installed ? "View ship plan" : part.kind === "seat" ? "Swap seat" : "Build on ship",
      };
    }
  }
}

export function prizeGallery(prizes: Reward[], desk: Desk, pics: Pictures, color: string, onPlanet: boolean,
  use?: (reward: Reward) => void, award?: () => void): Node[] {
  const heading = el("h2", {}, "My prizes", el("span", {}, String(prizes.length)));
  const nodes: Node[] = [heading];
  if (prizes.length) {
    const shelf = el("div", { className: "prize-shelf" }), viewer = el("div", { className: "prize-view", ariaLive: "polite" });
    let selected: HTMLButtonElement | undefined;
    for (const prize of prizes) {
      const { label, name, info, action } = describe(prize, desk, onPlanet);
      const tile = el("button", { ariaLabel: `${label}, ${name}`, ariaPressed: "false" }, portrait(prize, pics, color));
      tile.dataset.kind = prize.kind;
      const select = () => {
        if (selected) selected.ariaPressed = "false";
        selected = tile;
        tile.ariaPressed = "true";
        viewer.replaceChildren(el("div", { className: "prize-art" }, portrait(prize, pics, color)),
          el("div", { className: "prize-copy" }, el("small", {}, label), el("h3", {}, name), el("p", {}, info),
            ...(use ? [el("button", { className: "use-prize", onclick: () => use(prize) }, action)] : [])));
      };
      tile.onclick = select;
      shelf.append(tile);
      if (!selected) select();
    }
    nodes.push(el("div", { className: "prize-collection" }, viewer, shelf));
  } else {
    nodes.push(el("div", { className: "prize-empty" }, chest(), el("h3", {}, "Your first prize awaits"),
      el("p", {}, award ? "Open bags and crates for your crew. Collect ship parts, stickers, toys and gold. War trophies live here too."
        : "When your crew opens bags and crates, look here for ship parts, stickers, toys and gold. War trophies live here too.")));
  }
  if (award) nodes.push(el("button", { className: "open-bags", onclick: award }, "Open bags & crates"));
  return nodes;
}
