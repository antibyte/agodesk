import test from "node:test";
import assert from "node:assert/strict";
import { dur, parseCssTime, prefersReducedMotion, resolveReducedMotion } from "./motion";

test("parseCssTime reads milliseconds and seconds", () => {
  assert.equal(parseCssTime("180ms"), 180);
  assert.equal(parseCssTime(" 0.18s "), 180);
  assert.equal(parseCssTime(".2s"), 200);
});

test("parseCssTime rejects empty, negative, and unitless values", () => {
  assert.equal(parseCssTime(""), null);
  assert.equal(parseCssTime("-10ms"), null);
  assert.equal(parseCssTime("180"), null);
  assert.equal(parseCssTime("ease"), null);
});

test("resolveReducedMotion is true when either switch is on", () => {
  assert.equal(resolveReducedMotion(false, undefined), false);
  assert.equal(resolveReducedMotion(false, "false"), false);
  assert.equal(resolveReducedMotion(true, "false"), true);
  assert.equal(resolveReducedMotion(false, "true"), true);
});

test("outside the browser dur() returns the token defaults", () => {
  assert.equal(prefersReducedMotion(), false);
  assert.equal(dur("--dur-1"), 120);
  assert.equal(dur("--dur-2"), 180);
  assert.equal(dur("--dur-3"), 260);
  assert.equal(dur("--dur-4"), 420);
});
