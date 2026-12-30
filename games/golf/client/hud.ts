import { colorOf, skinOf } from "../../../core/client/character.ts";
import { nth } from "../../../core/client/game-bits.ts";
import { GameHud, type Card, type Someone } from "../../../core/client/game-hud.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { hint, padOn } from "../../../core/client/pad.ts";
import { practising } from "../../../core/client/practice.ts";
import { ABOUT, POWERS, against, powerOf, type Power } from "../powers.ts";
import { pairOf, paired } from "../oneball.ts";
import { STAGE, type Fx, type GolfState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Edges } from "./jackpot.ts";
import { holesIn } from "../tour.ts";
import { MiniMap, Pointer } from "./map.ts";
import { tintOf } from "./powers.ts";
import type { Pos, View } from "./view.ts";

const WHAT = (c: Content): Record<Power, string> => { const s = c.world.main.powerTime; return {
  heavy: `for ${s} seconds you knock everybody aside, and they hardly move you.`,
  sticky: "your next shot stops at the first wall it touches, and drops into the hole even when it goes fast.",
  magnet: `for ${s} seconds the hole pulls your ball when you roll close by.`,
  egg: `for ${s} seconds their ball rolls in a bend.`,
  freeze: `for ${s} seconds they lie on ice, and roll on much further.`,
  swap: "you trade places. Only with somebody who is ahead of you, when both of you lie still.",
}; };
/** What somebody did to somebody else: in the news, and large for whoever it was. */
const DID: Partial<Record<Power, [string, string, string]>> = { egg: ["egged", "Egged!", "You roll crooked"], freeze: ["froze", "Frozen!", "You are on ice"], swap: ["swapped with", "Swapped!", "They took your place"] };

/** The text of the window that explains the game, with the numbers of this match. */
export function rulesText(content: Content, state: GolfState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode] ?? Object.values(content.modes)[0];
  return [
    ...(paired(m) ? [["Together on one ball", [
      "<b>One aims, the other sets the power.</b> You do it at the same time, and you see what the other one does.",
      `Both: ${padOn() ? `pull the left stick back and press <kbd>${hint("Space")}</kbd>` : `${touch ? "put your thumb anywhere" : "hold the mouse button anywhere"}, pull back and let go`}. Whoever aims stands on top, and only says which way. For the other one only counts how far they pull.`,
      `When you have both let go, the ball rolls. Until then you can pull again. You have ${m.turnTime} seconds, and ${m.turnHurry} once your partner let go. Then it goes by itself.`,
      "After every shot you swap. You can already pull while the ball still rolls.",
      "In the lobby you choose who you play with. Without a partner you get a bot, that waits for you.",
    ]] as HelpPart] : []),
    ["Your shot", [
      ...(paired(m) ? [] : [`${padOn() ? `Pull the left stick back and press <kbd>${hint("Space")}</kbd>` : `${touch ? "Put your thumb anywhere" : "Hold the mouse button anywhere"}, pull back and let go`}. The further you pull, the harder.`]),
      "The dots show where it goes, until just after the first bounce.",
      "The ring around your ball turns white when you can hit again.",
      padOn() ? "Changed your mind? Let go of the stick." : `Changed your mind? Go back to where you started${touch ? "" : ", or press the right button"}.`,
      ...(touch ? [] : [padOn() ? "The arrows of your controller turn the line and change the power bit by bit." : `Or without a mouse: <kbd>${hint("A")}</kbd> and <kbd>${hint("D")}</kbd> turn the line, <kbd>${hint("W")}</kbd> and <kbd>${hint("S")}</kbd> change the power, and <kbd>${hint("Space")}</kbd> putts.`]),
    ]],
    ...(m.placeTime > 0 ? [["Before every hole", [
      padOn() ? `Choose one of three things with <kbd>${hint("C")}</kbd> and move it with the left stick. <kbd>${hint("R")}</kbd> turns it, and <kbd>${hint("Space")}</kbd> says that you are ready.` : `Choose one of three things and drag it to where you want it.${touch ? " Tap it to turn it." : ` Click it to turn it, or press <kbd>${hint("R")}</kbd>.`}`,
      "Nobody sees what you do, until everybody is ready.",
      "It can't lie on the tee or close to the cup, and there is always a way to get in. Did two people want the same place? Then one of the two moves.",
    ]] as HelpPart] : []),
    ["How to play", [
      ...(m.count === "cups" ? [
        `Get your ball in any hole with a flag. The flag says what it pays: easy ones ${m.easyPays} points, hard ones ${m.hardPays}, and the golden one is the jackpot.`,
        `Every ball that goes in anywhere adds ${m.potGrows} to the jackpot. Once somebody wins it, it starts at ${m.potPays} again.`,
        "A hole closes when a ball is in, and another one opens. You play on from where you are.",
        `After ${m.holeTime} seconds, whoever has the most points wins. With just as many, whoever got in most often.`,
      ] : m.count === "strokes" ? [
        `Everybody plays at the same time. The fewest strokes gets the most points, and there are ${holesIn(content, state)} holes. With just as many strokes, whoever was in first wins.`,
        `A hole takes ${m.holeTime} seconds at most. Whoever isn't in gets nothing.`,
      ] : [
        `Everybody plays at the same time. First in gets the most points, and there are ${holesIn(content, state)} holes.`,
        `When the first one is in, the others have ${m.lastCall} seconds left.`,
      ]),
      ...(m.ghostShots ? [`${m.ghostShots === 1 ? "Your first shot" : `Your first ${m.ghostShots} shots`} on a hole can't be bumped. Once your ball lies still, it can.`] : []),
      "Knock somebody into the water, and they go back to where they hit from.",
      ...(m.count === "cups" ? [] : [`The last hole counts ${m.lastWorth === 2 ? "double" : `${m.lastWorth} times`}, and whoever is last stands in front at the next tee.`]),
    ]],
    ...(m.powerUps ? [["Presents", [
      `Roll over a present and you get what is in it. You hold one at a time. ${touch ? "Tap the round button" : `Press <kbd>${hint("E")}</kbd>`} to use it.`,
      ...POWERS.filter((p) => !against(p)).map((p) => `<b>${ABOUT[p].name}</b>: ${WHAT(content)[p]}`),
      "The others hit whoever is closest to the hole. You see a ring around them, and their name on the button.",
      ...POWERS.filter(against).map((p) => `<b>${ABOUT[p].name}</b>: ${WHAT(content)[p]}`),
      "Nobody can hit you on your first shot, in the water, or just after somebody else did.",
    ]] as HelpPart] : []),
    ...(touch || padOn() ? [] : [["Keys", [`<kbd>H</kbd> this window, <kbd>${hint("T")}</kbd> console, <kbd>${hint("Esc")}</kbd> menu.`]] as HelpPart]),
  ];
}

export class Hud {
  private kit: GameHud; private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>();
  private seen = ""; private used = false; private strokes = false; private pairs = false; private map = new MiniMap(); private flag = new Pointer(); private edges = new Edges();
  private card: Card = {
    name: "Fore!", icon: '<path d="M10 1v14.200c-3.500.3-6 1.700-6 3.500C4 21 7.600 22.500 12 22.500s8-1.500 8-3.800c0-1.800-2.500-3.200-6-3.500V11l7-4z"/>',
    goal: "Get it in first!", tip: "Pull back, and let go.", about: "", still: true, colors: ["#2fa866", "#14603f", "#ffd23f"],
  };
  /** In One Ball: you, while `me` below is who has your ball. */
  self = ""; private lead = "";
  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); document.getElementById("hud")!.prepend(this.map.root, this.flag.root, this.edges.root); }

  update(state: GolfState, content: Content, me: string, view: View, pos: Pos, ready: boolean, touch: boolean, pulling: boolean, dt: number): void {
    const mode = content.modes[state.mode] ?? Object.values(content.modes)[0], self = state.players.get(me), holes = state.course.split(","), playing = state.phase === "playing", pairs = paired(mode), own = pairs ? this.self : me, mate = pairs && self ? pairOf(state, own).find(([id]) => id !== own)?.[1] : undefined;
    if (!self) return;
    this.pairs = pairs; this.lead = pairs ? me : "";
    const strokes = mode.count === "strokes" && !practising(), cups = mode.count === "cups" && !practising(), above = playing && !practising() && (state.stage === STAGE.place || state.stage === STAGE.show); this.strokes = strokes;
    this.used ||= self.shots > 0;
    if (playing && !practising()) {
      const now = `${state.hole} ${state.stage}`;
      if (now !== this.seen) {
        this.seen = now; const last = state.hole === holes.length - 1;
        if ((state.stage === STAGE.look || state.stage === STAGE.place) && state.hole) this.kit.call(last ? "Last hole!" : `Hole ${state.hole + 1}${holes.length > 3 ? ` of ${holes.length}` : ""}`, { small: last && mode.lastWorth > 1 ? `Counts ${mode.lastWorth === 2 ? "double" : `${mode.lastWorth} times`}` : content.holes[holes[state.hole]]?.name ?? "", seconds: state.stage === STAGE.place ? 1.1 : 1.8 });
        if (state.stage === STAGE.play && (state.hole || mode.placeTime > 0)) this.kit.call("Go!", { seconds: 0.8 });
      }
    } else this.seen = "";
    const many = `${self.shots} ${self.shots === 1 ? "stroke" : "strokes"}`, first = [...state.players].find(([, p]) => p.came === 1)?.[1]; let line = "";
    if (!self.inGame) line = "You're in the next round";
    else if (above) line = state.stage === STAGE.show ? "Look what they did!" : "";
    else if (playing && cups && state.stage === STAGE.over) line = `Time! ${self.place ? `${nth(self.place)} with ` : ""}${self.kos} points`;
    else if (playing && cups && self.sunk) line = "";
    else if (playing && cups && self.wet <= 0 && state.left <= 10 && state.stage === STAGE.play) line = "Last chance!";
    else if (playing && strokes && self.came) line = state.stage === STAGE.over ? `${nth(self.came)} with ${many} · +${self.got}` : `In with ${many}`;
    else if (playing && state.stage === STAGE.over) line = self.came ? `${nth(self.came)} · +${self.got}` : "Not in";
    else if (playing && self.sunk) line = `${nth(self.came || 1)} in ${self.shots} ${self.shots === 1 ? "shot" : "shots"} · +${self.got}`;
    else if (playing && self.wet > 0) line = "Splash!";
    else if (playing && strokes && self.shots) line = state.left <= mode.lastCall ? `Hurry! ${many}` : many;
    else if (playing && !strokes && !cups && first && state.stage === STAGE.play) line = first.team && pairs ? `${[...state.players.values()].filter((p) => p.inGame && p.team === first.team).map((p) => p.name).join(" + ")} are in. Hurry!` : `${first.name} is in. Hurry!`;
    else if (playing && !this.used && ready && !pulling && !pairs) line = "Pull back and let go";
    else if (playing && self.ghost && state.stage === STAGE.play) line = "First shot: no bumping";
    this.heads.clear(); let n = 0;
    for (const [id, p] of state.players) {
      const two = p.inGame && pairs ? pairOf(state, id) : []; if (!p.inGame || (two.length > 1 && two[0][0] !== id)) continue;
      const one = this.people[n] ??= { id, name: "", color: "", skin: skinOf(content, p) }; n++;
      one.id = id === me ? own : id; one.name = two.length > 1 ? two.map(([, q]) => q.name).join(" + ") : p.name; one.color = colorOf(p); one.skin = skinOf(content, p); one.points = p.kos; one.place = state.phase === "results" ? p.place || undefined : undefined;
      const at = above ? null : view.head(id); if (at && !(id === me && pulling)) this.heads.set(one.id, at);
    }
    this.people.length = n;
    this.card.name = practising() ? "Fore!" : mode.name; this.card.goal = cups ? "Most points wins!" : strokes ? "Fewest strokes wins!" : pairs ? "Two on one ball!" : "Get it in first!";
    if (pairs && practising()) this.card.tip = `Pull back and ${padOn() ? `press ${hint("Space")}` : "let go"}. Swap roles after each shot.`;
    else if (pairs) this.card.tip = state.players.get(own)?.part === 2 ? `${mate?.name ?? "Your partner"} aims, you set the power. Then you swap.` : `You aim, ${mate?.name ?? "your partner"} sets the power. Then you swap.`;
    else this.card.tip = mode.placeTime > 0 && !practising() ? "First, put something in their way." : cups ? "Hard holes pay more. Gold is the jackpot." : padOn() ? `Pull the stick back, press ${hint("Space")}.` : touch ? "Pull back anywhere, and let go." : "Hold the mouse, pull back, let go.";
    this.kit.update({
      phase: state.phase, timer: state.timer, me: own, touch, card: this.card, people: this.people, heads: this.heads, line,
      clock: playing && state.stage === STAGE.play && !practising() ? state.left : null,
      badge: (id) => { const p: Player | undefined = state.players.get(id === own ? me : id); return p?.got && !cups && state.stage === STAGE.over ? `+${p.got}` : ""; },
      // Not a button, so it is only there to explain.
      actions: touch || playing && !practising() ? [] : [{ label: "Putt", key: padOn() ? "Space" : "Drag", how: padOn() ? "Stick back, press" : "Pull back, let go", ready: ready ? 1 : 0, down: pulling }, ...(mode.placeTime > 0 && !practising() ? [{ label: "Place", key: padOn() ? "R" : "Drag", how: padOn() ? "Turn your thing" : "Hide one thing" }] : [])],
    }, dt);
    view.free = this.kit.free;
    const shown = playing && !practising() && self.inGame && state.stage !== STAGE.over;
    this.map.update(shown && !above ? view : null, state, me, pos);
    const field = mode.count === "cups" && !!view.hole?.spots; this.flag.update(shown && !field && state.stage === STAGE.play && !self.sunk ? view : null);
    this.edges.update(shown && field && state.stage === STAGE.play ? view : null, state, mode, pos(self));
  }
  private at(id: string): string { return this.lead && id === this.lead ? this.self : id; }
  tell(id: string, text: string): void { this.kit.tell(this.at(id), text); }
  event(f: Fx, me: string): void {
    if (this.lead && "id" in f) { f = { ...f, id: this.at(f.id) }; if ("by" in f) f.by = this.at(f.by); me = this.self; }
    // The place only counts once everybody is in.
    if (f.k === "sunk" && this.strokes) { if (f.id === me) this.kit.call(f.shots === 1 ? "Hole in one!" : `In with ${f.shots}!`); else this.kit.tell(f.id, f.shots === 1 ? "hole in one!" : `is in with ${f.shots}`); return; }
    if (f.k === "sunk") { if (f.id !== me) this.kit.tell(f.id, f.shots === 1 ? "hole in one!" : `${this.pairs ? "are" : "is"} in, ${nth(f.place)}`); else if (!practising()) this.kit.call(f.shots === 1 ? "Hole in one!" : `${nth(f.place)}!`, { small: `+${f.points}` }); }
    if (f.k === "scored" && !practising()) {
      const pot = f.kind === 2; if (f.id === me) this.kit.call(pot ? "Jackpot!" : "In!", { small: `+${f.points}`, seconds: pot ? 1.8 : 1 });
      // The easy ones go in all the time.
      else if (f.kind) this.kit.tell(f.id, pot ? `won the jackpot: ${f.points}` : `is in: +${f.points}`);
    }
    if (f.k === "power" && f.to) {
      const did = DID[powerOf(f.power)!]; if (!did) return;
      this.kit.tell(f.id, did[0], f.to);
      if (f.to === me) this.kit.call(did[1], { small: `By ${this.people.find((p) => p.id === f.id)?.name ?? "somebody"}. ${did[2]}`, color: tintOf(f.power), seconds: 1.8 });
    }
    if (f.k === "splash" && f.by) this.kit.tell(f.by, "splashed", f.id);
  }
}
