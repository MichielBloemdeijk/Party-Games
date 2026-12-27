import * as THREE from "three";
import { expect, it } from "vitest";
import { release } from "../client/release.ts";

it("clears away things that take a neighbour along", () => {
  const root = new THREE.Group(), free: string[] = [];
  for (const name of ["ann", "bob", "cleo"]) {
    const dog = new THREE.Group(), leash = new THREE.Group();
    dog.userData.free = () => { free.push(name); leash.removeFromParent(); };
    root.add(dog, leash);
  }
  expect(() => release(root)).not.toThrow();
  expect(free).toEqual(["ann", "bob", "cleo"]);
  expect(root.children).toHaveLength(3);
});
