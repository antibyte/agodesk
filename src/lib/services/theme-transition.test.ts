import test from "node:test";
import assert from "node:assert/strict";
import { revealRadius } from "./theme-transition";

test("revealRadius reaches the farthest corner", () => {
  assert.equal(revealRadius({ x: 0, y: 0 }, 300, 400), 500);
  assert.equal(revealRadius({ x: 300, y: 400 }, 300, 400), 500);
  assert.equal(revealRadius({ x: 150, y: 200 }, 300, 400), 250);
});
