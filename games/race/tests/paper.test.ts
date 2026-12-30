import { expect, test, vi } from "vitest";

// A picture of its own for every call that draws, so that this needs no browser.
const pen = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 100 }) : () => {}), set: () => true });
vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
const { OWN, paper, plain, signs, sizeOf } = await import("../client/world/paper.ts");

test("the picture with boards fits on a phone, however many places there are", async () => {
  for (let i = 0; i < 40; i++) signs(Object.fromEntries(Array.from({ length: OWN }, (_, n) => [`place${i}board${n}`, plain("HI", "#fff", "#000")])));
  expect(Math.max(...sizeOf())).toBeLessThanOrEqual(4096);
  expect(() => signs(Object.fromEntries(Array.from({ length: OWN + 1 }, (_, n) => [`b${n}`, plain("HI", "#fff", "#000")])))).toThrow(/room/);
});
test("two places have their boards at once, and a third one takes the room of the oldest", () => {
  const drawn: string[] = [], place = (name: string) => signs({ [name]: () => { drawn.push(name); } }), a = place("a"), b = place("b"), c = place("c");
  paper(); expect(drawn).toEqual([]);
  const at = a().a, next = b().b; expect(next).not.toEqual(at); expect(a().a).toEqual(at); expect(drawn).toEqual(["a", "b"]);
  // From a to b, and then on to c.
  b(); expect(c().c).toEqual(at); expect(b().b).toEqual(next); expect(drawn).toEqual(["a", "b", "c"]);
});
