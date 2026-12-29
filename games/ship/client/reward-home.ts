import { el } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/player.ts";
import type { Home } from "../schema.ts";
import { AWARDS, SHOWCASE, earned, type Award, type Kind, type Progress } from "../showcase.ts";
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

function inventory(prizes: Reward[], desk: Desk, pics: Pictures, color: string, onPlanet: boolean,
  use?: (reward: Reward) => void, award?: () => void): Node[] {
  const nodes: Node[] = [];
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

const LABEL = { trophy: "Trophy", chair: "Rare chair", pal: "Companion", lights: "Lights" };
const WHERE = { trophy: "On the bridge cabinet and garden bench.", chair: "At the helm and on the garden bench.",
  pal: "Flies beside you and waits at home when you’re away.", lights: "Above the mirror and garden bench." };

/** Keep the selected tile when the server confirms the choice, or another prize arrives. */
export class Collection {
  private focus?: Award;
  private showing = false;
  private seen: string[];
  private player: string;
  private fresh?: Award;
  private have: Award[] = [];
  constructor(me: string) {
    this.player = "showcase-" + me;
    this.seen = saved(this.player).split(",");
  }
  preview(button: HTMLButtonElement, prizes: Reward[], pics: Pictures, color: string, progress: Progress) {
    this.have = AWARDS.filter((id) => earned(progress, id));
    this.fresh = this.have.find((id) => !this.seen.includes(id));
    const total = prizes.length + this.have.length;
    button.replaceChildren(this.fresh ? pics.award(this.fresh) : prizes.length ? portrait(prizes[0], pics, color) : this.have.length ? pics.award(this.have[0]) : chest(),
      "My prizes", ...(total ? [el("b", {}, this.fresh ? "New" : String(total))] : []), el("kbd", {}, "J"));
  }
  gallery(prizes: Reward[], desk: Desk, pics: Pictures, color: string, onPlanet: boolean,
    use?: (reward: Reward) => void, award?: () => void, visit?: (kind: Kind) => void): Node[] {
    const home = desk.state.homes.get(desk.me);
    const heading = el("h2", {}, "My prizes"), contents = el("div", { className: "prize-page" });
    const finds = el("button", { onclick: () => open(false) }, "Finds ", String(prizes.length));
    const display = el("button", { onclick: () => open(true) }, "Showcase ", this.have.length + "/" + AWARDS.length);
    const open = (show: boolean) => {
      this.showing = show;
      finds.ariaPressed = String(!show); display.ariaPressed = String(show);
      if (show) {
        this.focus = this.fresh ?? this.focus ?? this.have[0] ?? AWARDS[0];
        if (this.fresh) {
          this.seen = this.have;
          save(this.player, this.have.join(","));
          this.fresh = undefined;
          this.onSeen();
        }
        contents.replaceChildren(this.shelf(desk, pics, home, onPlanet, visit));
      } else contents.replaceChildren(...inventory(prizes, desk, pics, color, onPlanet, use, award));
    };
    open(this.showing || !!this.fresh);
    return [heading, el("div", { className: "prize-tabs" }, finds, display), contents];
  }
  onSeen = () => {};

  private shelf(desk: Desk, pics: Pictures, home: Home | undefined, onPlanet: boolean, visit?: (kind: Kind) => void) {
    const shelf = el("div", { className: "display-shelf" }), viewer = el("div", { className: "prize-view", ariaLive: "polite" });
    const scores = desk.album().progress ?? {};
    let selected: HTMLButtonElement, previous: Kind | undefined;
    for (const id of AWARDS) {
      const { name, kind, how, won, goal } = SHOWCASE[id], available = earned(scores, id), active = home?.display.get(kind) === id;
      const status = active ? "In use" : available ? "Earned" : "Locked";
      if (kind !== previous) shelf.append(el("strong", {}, LABEL[kind]));
      previous = kind;
      const tile = el("button", { ariaLabel: name + ", " + LABEL[kind] + ", " + status, ariaPressed: "false",
        className: active ? "chosen" : available ? "" : "locked" }, pics.award(id));
      tile.dataset.award = id;
      const choose = () => {
        if (selected) selected.ariaPressed = "false";
        this.focus = id; selected = tile; tile.ariaPressed = "true";
        const detail = el("div", { className: "prize-copy" }, el("small", {}, LABEL[kind] + " · " + status),
          el("h3", {}, name), el("p", {}, available ? won : how));
        if (!available && goal > 1) detail.append(el("div", { className: "award-progress" },
          el("progress", { value: scores[id] ?? 0, max: goal, ariaLabel: name }), (scores[id] ?? 0) + " / " + goal));
        const actions = el("div", { className: "display-actions" });
        if (available) {
          detail.append(el("p", { className: "award-place" }, WHERE[kind]));
          if (visit) {
            const action = active ? "Put away" : kind === "pal" ? "Take along" : kind === "chair" ? "Use chair" : "Display";
            actions.append(el("button", { className: "use-prize", onclick: () => desk.order({ k: "display", award: id, on: !active }) }, action));
            if (active && (onPlanet || kind !== "pal")) actions.append(el("button", { className: "see-display", onclick: () => visit(kind) }, onPlanet ? "See on planet ›" : "See on bridge ›"));
          }
        }
        viewer.replaceChildren(el("div", { className: "prize-art" }, pics.award(id)), detail, ...(actions.childElementCount ? [actions] : []));
      };
      tile.onclick = choose;
      shelf.append(tile);
      if (id === this.focus) choose();
    }
    return el("div", { className: "prize-collection showcase" }, viewer, shelf);
  }
}
