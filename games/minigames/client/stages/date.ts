import * as THREE from "three";
import { Clay, ball, rod } from "../../../../core/client/clay.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import { guestOf, hearts, lane, nights, question, WIDTH } from "../../rules/date.ts";
import { DATES } from "../../rules/dates.ts";
import type { Command, Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { buzz } from "../shake.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Shot } from "../stage.ts";
import { Cafe } from "./cafe.ts";
import { Sweetheart } from "./sweethearts.ts";
import "./date.css";

/** The single rose travels from a player to the counter while the guest answers. */
function flower() {
  const shape = new Clay();
  shape.add(rod(0.027, 0.65, 0.032, 8), "#1fa36d", 0, -0.3, 0);
  for (const side of [-1, 1]) shape.add(ball(10), "#63d068", side * 0.115, -0.32, 0, { size: [0.16, 0.063, 0.05], turn: [0, 0, side * 0.54] });
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    shape.add(ball(12), i % 2 ? "#fb2957" : "#fc5a78", Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12, { size: [0.15, 0.17, 0.15] });
  }
  shape.add(ball(12), "#bd183e", 0, 0.14, 0, { size: 0.15 });
  return shape.bake(false);
}

/** A question above the guest and three replies lined up with the velvet on the floor. */
export class DateStage extends Stage {
  override readonly mood: Stage["mood"] = ["indoor", { look: { key: "#ffdfb4", from: [-0.5, 0.9, 0.45], horizon: "#fbb0c2", haze: "#8f739b" } }];
  private rose = flower();
  private flowers: THREE.Group[] = [];
  private cafe!: Cafe;
  private date = new Sweetheart();
  private person = el("b");
  private text = el("strong");
  private clock = el("time");
  private hint = el("div", { className: "date-hint" });
  private choices = [0, 1, 2].map((i) => {
    const copy = el("span"), prize = el("small"), tile = el("button", { type: "button" }, copy, prize);
    tile.onclick = () => {
      const s = this.k.state(), p = s.players.get(this.k.me);
      if (s.phase === "playing" && s.clock > 0 && p?.alive && !p.tag) this.walk = { i, beat: s.beat };
    };
    return { copy, prize, tile };
  });
  private talk = el("div", { className: "date-talk" }, this.person, this.text, this.clock);
  private menu = el("div", { className: "date-replies" }, ...this.choices.map((o) => o.tile), this.hint);
  private board = el("div", { className: "date-board", hidden: true }, this.talk, this.menu);
  private walk?: { i: number; beat: number };

  build(): void {
    this.cafe = new Cafe(this.root);
    this.date.obj.position.set(0, 0.66, -2.82);
    this.root.add(this.date.obj);
    this.board.classList.toggle("tv", !!this.k.watch);
    document.body.append(this.board);
  }

  override dispose(): void {
    this.rose.traverse((part) => { if (part instanceof THREE.Mesh) part.geometry.dispose(); });
    this.cafe.dispose();
    this.date.dispose();
    this.board.remove();
  }

  // A tap walks over and sends a normal reply. It uses ordinary inputs and never teleports.
  override steer(cmd: Command, x: number): void {
    if (!this.walk) return;
    const s = this.k.state(), p = s.players.get(this.k.me), { i, beat } = this.walk;
    if (s.phase !== "playing" || !p?.alive || p.tag || beat !== s.beat || s.clock <= 0 || cmd.mx || cmd.my || cmd.a || cmd.b) {
      this.walk = undefined; return;
    }
    const dx = (i - 1) * WIDTH - x;
    if (lane(x) === i && (Math.abs(dx) < 1.15 || s.clock < 0.5)) {
      cmd.a = true;
      this.walk = undefined;
    } else cmd.mx = Math.sign(dx);
  }

  override camera(): Shot {
    const aspect = innerWidth / innerHeight, d = Math.max(12, 13.4 / aspect + 1.5);
    const small = innerHeight < 500;
    const y = aspect < 0.9 ? (small ? -0.5 : 0.55) : (small ? 0.72 : 1.05);
    return { from: [0, y + d * 0.6, d * 0.8], to: [0, y, 0] };
  }

  override player(_a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state();
    if (s.players.size > 6) pose.size *= 0.84;
    if (!p.tag) return;
    if (s.clock > 0) pose.arms = p.hold === "rose" ? "up" : "hold";
    else {
      const g = guestOf(s);
      if (g && g.owner[p.tag - 1] !== "2") { pose.body = "cheer"; pose.aim = Math.PI / 2; }
    }
  }

  override buttons(p: Player): [string, string] {
    return [p.tag ? "Sent" : "Send", p.hold === "spent" ? "" : "Rose ×2"];
  }
  override how(): [string, string] { return ["Send", "Rose ×2"]; }
  override ready(p: Player): number { return p.tag || this.k.state().clock < 0 ? 0 : 1; }
  override score(p: Player) { return String(p.score); }
  override haunt(): [string, string] { return ["", "Watch the replies"]; }

  override update(dt: number): void {
    const s = this.k.state(), g = guestOf(s), c = this.k.content().date.main, reveal = s.clock < 0;
    this.cafe.update(dt, reveal);
    let used = 0;
    for (const [, q] of s.players) if (q.alive && q.inGame && q.hold === "rose" && q.tag) {
      if (!this.flowers[used]) this.root.add(this.flowers[used] = this.rose.clone());
      const rose = this.flowers[used++], t = reveal ? Math.min(1, (c.reveal + s.clock) * 1.5) : 0;
      rose.visible = true;
      rose.position.set(q.x * (1 - t * 0.74), 2.15 - t * 0.82 + Math.sin(t * Math.PI), q.y * (1 - t) - 1.76 * t);
      rose.rotation.set(0.6 + t, 0, 0.24 + 1.2 * t);
    }
    for (let i = used; i < this.flowers.length; i++) this.flowers[i].visible = false;
    this.board.hidden = s.phase !== "playing" || !g;
    if (!g) return;
    const tv = this.k.watch, p = s.players.get(tv ? tv.focus : this.k.me);
    const guest = DATES[g.n], turn = question(g, s.beat), follow = !!(s.beat % 2);
    const live = !tv && p?.alive, locked = !!p?.tag;
    const choice = locked ? p!.tag - 1 : live && !reveal ? lane(this.k.actor(this.k.me)?.x ?? p.x) : -1;
    const reply = Number(g.owner[choice]);
    const answered = reveal && locked, match = answered && follow && p!.meter > 0 && reply !== 2;
    this.date.update(g.n, answered ? [2, 1, -1][reply] : 0, dt);
    if (this.board.hidden) return;
    this.board.classList.toggle("revealed", reveal);
    this.board.classList.toggle("sent", locked);
    this.board.classList.toggle("practice", this.k.practice());
    setText(this.person, guest.name + " · " + guest.job);
    setText(this.text, answered ? turn.reactions[reply] : turn.ask);
    setText(this.clock, reveal ? "♥" : String(Math.ceil(s.clock)));
    const points = hearts(c, g, choice, match, p?.hold === "rose");
    const count = (s.beat + 1) + "/" + nights(c) * 2;
    const active = !reveal && !locked && this.walk ? this.walk.i : choice;
    const counts = [0, 0, 0];
    let players = 0;
    for (const [, q] of s.players) if (q.inGame && q.alive) {
      if (q.tag) counts[q.tag - 1]++;
      players++;
    }
    this.choices.forEach(({ tile, copy, prize }, i) => {
      tile.disabled = !live || locked || reveal;
      tile.classList.toggle("picked", active === i);
      tile.classList.toggle("rare", reveal && Number(g.owner[i]) === g.a);
      setText(copy, turn.replies[Number(g.owner[i])]);
      setText(prize, reveal ? "+" + hearts(c, g, i) + " ♥" : counts[i] ? counts[i] + " sent" : "");
    });
    let hint = this.k.practice() ? "Tap a reply or walk and send"
      : players >= 3 && c.rare ? "Less popular good reply +" + c.rare + " ♥"
        : p?.hold ? "Pick a reply they’ll like" : "One rose doubles a reply";
    if (follow && p && p.meter > 0) hint = "Win a second date for +" + c.second + " ♥";
    if (locked) hint = p!.hold === "rose" ? "Rose sent! Double hearts" : "Sent! Waiting for friends";
    if (reveal) {
      const bonus = match ? "Second date!" : g.a === reply ? "Rare reply!" : points ? "They like it!" : "Awkward…";
      hint = !locked ? "Time’s up!" : bonus + "  +" + points + " ♥";
    }
    if (tv || !live) hint = answered ? p!.name + "  +" + points + " ♥" : "Which reply will they pick?";
    setText(this.hint, count + "   " + hint);
  }

  override event(f: Fx): boolean {
    if (f.k !== "do" || !["offer", "rose", "charm"].includes(f.what)) return false;
    const mine = f.id === (this.k.watch?.focus ?? this.k.me);
    if (f.what === "charm") {
      this.k.fx.star(f.x, 1.9, f.y, mine ? 1.2 : 0.55, "#ff829c", 0.48);
      if (mine) { sound("ding", 0.7); buzz([45, 50, 45]); }
    } else if (mine) {
      sound(f.what === "rose" ? "focus" : "zip", 0.65);
      buzz(35);
    }
    return true;
  }
}
