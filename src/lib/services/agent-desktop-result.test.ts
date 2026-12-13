import test from "node:test";
import assert from "node:assert/strict";
import { mapAgentDesktopEnvelope, mapAgentDesktopInvokeError } from "./agent-desktop-result";

test("mapAgentDesktopEnvelope keeps a successful envelope and marks headed", () => {
  const mapped = mapAgentDesktopEnvelope(
    { ok: true, command: "status", data: { version: "1.3.1" } },
    false,
  );
  assert.equal(mapped.success, true);
  assert.equal(mapped.errorCode, undefined);
  assert.equal(mapped.data?.ok, true);
  assert.equal(mapped.data?.agodesk_headed, false);
  assert.deepEqual((mapped.data?.data as { version: string }).version, "1.3.1");
});

test("mapAgentDesktopEnvelope maps STALE_REF and keeps the envelope", () => {
  const mapped = mapAgentDesktopEnvelope(
    {
      ok: false,
      error: { code: "STALE_REF", message: "gone", disposition: { retry: "safe" } },
    },
    false,
  );
  assert.equal(mapped.success, false);
  assert.equal(mapped.errorCode, "DESKTOP_AGENT_STALE_REF");
  assert.equal(mapped.error, "gone");
  assert.equal(mapped.data?.agodesk_headed, false);
  assert.equal(
    (mapped.data?.error as { disposition: { retry: string } }).disposition.retry,
    "safe",
  );
});

test("mapAgentDesktopEnvelope maps PERM_DENIED to accessibility denied", () => {
  const mapped = mapAgentDesktopEnvelope(
    { ok: false, error: { code: "PERM_DENIED", message: "denied" } },
    true,
  );
  assert.equal(mapped.errorCode, "DESKTOP_ACCESSIBILITY_DENIED");
  assert.equal(mapped.data?.agodesk_headed, true);
});

test("mapAgentDesktopEnvelope maps AMBIGUOUS_TARGET like a stale ref", () => {
  const mapped = mapAgentDesktopEnvelope(
    { ok: false, error: { code: "AMBIGUOUS_TARGET", message: "several windows" } },
    false,
  );
  assert.equal(mapped.errorCode, "DESKTOP_AGENT_STALE_REF");
  assert.equal(mapped.data?.ok, false);
});

test("mapAgentDesktopEnvelope keeps the headed flag from the sidecar envelope", () => {
  const mapped = mapAgentDesktopEnvelope(
    { ok: true, command: "click", agodesk_headed: false },
    true,
  );
  assert.equal(mapped.data?.agodesk_headed, false);
});

test("mapAgentDesktopEnvelope maps POLICY_DENIED", () => {
  const mapped = mapAgentDesktopEnvelope(
    { ok: false, error: { code: "POLICY_DENIED", message: "blocked" } },
    false,
  );
  assert.equal(mapped.errorCode, "DESKTOP_AGENT_POLICY_DENIED");
  assert.equal(mapped.data?.ok, false);
});

test("mapAgentDesktopEnvelope rejects a payload without ok", () => {
  const mapped = mapAgentDesktopEnvelope({ command: "status" }, false);
  assert.equal(mapped.success, false);
  assert.equal(mapped.errorCode, "DESKTOP_AGENT_BAD_RESPONSE");
  assert.equal(mapped.data, null);
});

test("mapAgentDesktopInvokeError reads stable prefixes", () => {
  assert.equal(
    mapAgentDesktopInvokeError("agent-headed-required: type requires headed: true").code,
    "DESKTOP_AGENT_HEADED_REQUIRED",
  );
  assert.equal(
    mapAgentDesktopInvokeError("agent-invalid: invalid arguments for click").code,
    "DESKTOP_COMMAND_INVALID",
  );
  assert.equal(mapAgentDesktopInvokeError("something else").code, "DESKTOP_AGENT_FAILED");
});
