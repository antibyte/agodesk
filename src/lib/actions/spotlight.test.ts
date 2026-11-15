import test from "node:test";
import assert from "node:assert/strict";
import { spotPosition } from "./spotlight";

const rect = { left: 100, top: 50, width: 200, height: 100 };

test("spotPosition is relative to the element box", () => {
  assert.deepEqual(spotPosition(150, 80, rect), { x: 50, y: 30 });
});

test("spotPosition clamps to the box", () => {
  assert.deepEqual(spotPosition(20, 10, rect), { x: 0, y: 0 });
  assert.deepEqual(spotPosition(900, 900, rect), { x: 200, y: 100 });
});
