import { expect, it } from "vitest";
import { magnetCue } from "../client/magnet-target.ts";
import { RoundClock } from "../client/time.ts";
import { defaultContent } from "../library.ts";
import { MINUS, PLUS, ringAt } from "../rules/magnets.ts";
import { PartyState, Player } from "../schema.ts";

const M = defaultContent().magnets.main;
function round() {
  const s = new PartyState();
  s.phase = "playing"; s.mode = "magnets"; s.r = M.arena; s.clock = M.ringWarn + 1;
  const add = (id: string, tag: number, x: number) => {
    const p = Object.assign(new Player(), { alive: true, inGame: true, tag, x, barrierCd: 1 });
    s.players.set(id, p);
    return p;
  };
  const me = add("me", PLUS, 0), rival = add("rival", MINUS, M.kickRange * 0.8);
  return { s, me, rival, add, cue: () => magnetCue(s, "me", M, M.arena) };
}

it("marks just the closest eligible rival, even on the last floor", () => {
  const { s, me, add, cue } = round();
  s.beat = M.rings; s.clock = 1;
  add("same", PLUS, 0.3);
  const close = add("close", MINUS, 0.7);
  expect(cue()).toMatchObject({ target: "close", button: "Flip now!", ready: 1 });
  close.shield = 0.2;
  expect(cue().target).toBe("rival");
  me.shield = 0.2;
  expect(cue()).toMatchObject({ target: undefined, ready: 0 });
  expect(cue().line).toContain("Shield");
});

it("shows a usable colour change before the ring has charged for a throw", () => {
  const { me, cue } = round();
  me.meter = M.flipPause / 2; me.barrierCd = 0.25;
  expect(cue()).toMatchObject({ target: undefined, ready: 0.5 });
  me.meter = 0;
  expect(cue()).toMatchObject({ target: undefined, button: "Flip blue", ready: 1 });
  expect(cue().line).toContain("ring");
  me.barrierCd = M.padMore;
  expect(cue().target).toBe("rival");
});

it("explains how to approach an opposite colour or attract a matching one", () => {
  const { me, rival, cue } = round();
  rival.x = M.kickRange + 0.01;
  expect(cue().line).toContain("blue −");
  me.tag = MINUS;
  expect(cue().line).toContain("pull");
  rival.tag = PLUS;
  expect(cue().line).toContain("red +");
  rival.shield = 1;
  expect(cue().line).toBe("");
});

it("warns only a player on the falling edge, then restores the throw hint", () => {
  const { s, me, rival, cue } = round();
  s.clock = M.ringWarn / 2;
  const edge = ringAt(M.arena, 1, M);
  me.x = edge + 0.1; rival.x = edge - 1;
  expect(cue().line).toContain("Move in");
  me.x = edge - 0.1;
  expect(cue().line).toContain("Flip now");
});

it("keeps local prompts off TV, out of results and away from eliminated players", () => {
  const { s, me, cue } = round();
  expect(magnetCue(s, "@tv", M, M.arena)).toMatchObject({ line: "", target: undefined });
  me.alive = false; me.lives = 0;
  expect(cue()).toMatchObject({ line: "", target: undefined });
  me.alive = true; s.phase = "results";
  expect(cue()).toMatchObject({ line: "", target: undefined });
});

it("explains the automatic gather without asking shielded players to move", () => {
  const { s, me, cue } = round();
  s.beat = M.rings - 1; s.clock = M.gather / 2;
  me.x = M.arena - 0.1; me.shield = 0.2;
  expect(cue()).toMatchObject({ target: undefined, ready: 0 });
  expect(cue().line).toContain("hearts");
});

it("tracks the early last floor, a tie and a host's shorter time limit", () => {
  const { s } = round(), content = defaultContent(), clock = new RoundClock();
  s.timer = 12; s.beat = M.rings;
  s.clock = M.lastMost - 1;
  expect(clock.remaining(s, content)).toBe(s.clock);
  s.clock = 0; s.timer += M.lastMost; clock.extend(s.timer, 10); s.timer++;
  expect(clock.remaining(s, content)).toBe(9);
  clock.reset();
  s.timer = 12; s.clock = 16; content.modes.magnets.timeLimit = 15;
  expect(clock.remaining(s, content)).toBe(3);
});

it("warns about repeated contact with the centre without losing a valid target", () => {
  const { me, cue } = round();
  me.hold = "hot";
  expect(cue()).toMatchObject({ warning: true, target: "rival", line: "Avoid the centre!" });
  me.hold = "";
  expect(cue()).toMatchObject({ warning: false, target: "rival", button: "Flip now!" });
});

it("distinguishes a lost heart from being out for good", () => {
  const { me, cue } = round();
  me.alive = false; me.lives = 1;
  expect(cue().line).toContain("Coming back");
  expect(cue().ready).toBe(0);
  me.alive = true; me.shield = 1;
  expect(cue().line).toContain("Shield");
});
