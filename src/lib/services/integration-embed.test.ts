import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openAuraGoDesktop } from "./integration-embed";

function installWindow(t: TestContext, stub: object): void {
  const previous = globalThis.window;
  globalThis.window = stub as Window & typeof globalThis;
  t.after(() => {
    globalThis.window = previous;
  });
}

test("AuraGo Desktop passes only the server origin to the native browser", async (t) => {
  const calls: unknown[] = [];
  installWindow(t, {
    __TAURI_INTERNALS__: {
      invoke: async (...args: unknown[]) => calls.push(args.slice(0, 2)),
    },
    open: () => assert.fail("unexpected external browser"),
  });
  await openAuraGoDesktop("wss://user:pass@AuraGo.example:8443/api/agodesk/ws?key=private#chat");
  assert.deepEqual(calls, [["open_aurago_desktop", { serverUrl: "wss://aurago.example:8443" }]]);
});

test("a native desktop error never sends the user to the external browser", async (t) => {
  installWindow(t, {
    __TAURI_INTERNALS__: {
      invoke: async () => {
        throw new Error("failed to create webview");
      },
    },
    open: () => assert.fail("unexpected external browser"),
  });
  await assert.rejects(openAuraGoDesktop("ws://localhost:8080"), /failed to create webview/);
});

test("browser preview opens only the desktop route and rejects invalid server URLs", async (t) => {
  const calls: unknown[] = [];
  installWindow(t, { open: (...args: unknown[]) => calls.push(args) });
  for (const invalid of ["", "file:///test", "javascript:void(0)", "/desktop"]) {
    await assert.rejects(openAuraGoDesktop(invalid));
  }
  await openAuraGoDesktop("ws://[::1]:8080/api/agodesk/ws?insecure_loopback=1");
  await openAuraGoDesktop("wss://example.org/ws?token=private");
  assert.deepEqual(calls, [
    ["http://[::1]:8080/desktop", "_blank", "noopener,noreferrer"],
    ["https://example.org/desktop", "_blank", "noopener,noreferrer"],
  ]);
});
