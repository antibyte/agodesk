import { get } from "svelte/store";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActiveWindowInfo,
  BrowserActionParams,
  BrowserConnectParams,
  BrowserSnapshotParams,
  CaptureScreenshotParams,
  CaptureScreenshotResult,
  ControlPermissionStatus,
  DesktopCommandContext,
  DesktopCommandPayload,
  DesktopErrorCode,
  DesktopInputEvent,
  DesktopInputParams,
  DesktopResultPayload,
  DisplayInfo,
  FileCommandParams,
  HostInfo,
  UiActionParams,
  UiTreeResult,
  WindowInfo,
  WsMessage,
} from "../types/protocol";
import type { DesktopStreamStartParams, DesktopStreamStopParams } from "../types/protocol";
import { isBrowserTabAction, resolveFileCommandPath } from "../types/protocol";
import { settings } from "../stores/settings";
import { resetDesktopStreamState, startDesktopStream, stopDesktopStream } from "./desktop-stream";
import { listRemoteFiles, readRemoteFile, writeRemoteFile, patchRemoteFile } from "./file-commands";
import { searchRemoteFiles, parseFileSearchContent, fileSearchErrorCode } from "./file-search-sync";
import { fileAccessIsConfigured } from "./file-access";
import { auditShellAccess, type ShellValidationSuccess } from "./shell-access";
import { getTranslateFn } from "../i18n/store";
import {
  invokeShellExec,
  invokeShellSessionInput,
  invokeShellSessionList,
  invokeShellSessionRead,
  invokeShellSessionStart,
  invokeShellSessionStop,
} from "./shell-commands";
import { mapAgentDesktopEnvelope, mapAgentDesktopInvokeError } from "./agent-desktop-result";

export { mapAgentDesktopEnvelope } from "./agent-desktop-result";

export type {
  ActiveWindowInfo,
  CaptureScreenshotParams,
  CaptureScreenshotResult,
  ControlPermissionStatus,
  DesktopInputEvent,
  DisplayInfo,
  HostInfo,
  UiTreeResult,
  WindowInfo,
};

export async function getActiveWindowInfo(): Promise<ActiveWindowInfo> {
  return invoke<ActiveWindowInfo>("get_active_window");
}

export async function getUiTree(windowId?: string): Promise<UiTreeResult> {
  return invoke<UiTreeResult>("get_ui_tree", {
    windowId: windowId ?? null,
  });
}

export async function runUiAction(params: UiActionParams): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("perform_ui_action", { params });
}

export async function browserListTabs(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("browser_list_tabs");
}

export async function browserConnect(
  params: BrowserConnectParams = {},
): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("browser_connect", { params });
}

export async function browserSnapshot(
  params: BrowserSnapshotParams = {},
): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("browser_snapshot", { params });
}

export async function browserAction(params: BrowserActionParams): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("browser_action", { params });
}

export async function browserDisconnect(): Promise<void> {
  await invoke("browser_disconnect");
}

export interface BrowserProbeResult {
  success: boolean;
  message: string;
  endpoint?: string;
  launched?: boolean;
}

export async function probeBrowserConnection(
  params: BrowserConnectParams = {},
): Promise<BrowserProbeResult> {
  try {
    const session = await browserConnect({
      port: params.port ?? 9222,
      auto_launch: params.auto_launch ?? true,
      endpoint: params.endpoint,
      url: params.url ?? "about:blank",
    });
    await browserDisconnect();
    const endpoint = typeof session.endpoint === "string" ? session.endpoint : undefined;
    return {
      success: true,
      message: endpoint ?? "",
      endpoint,
      launched: session.launched === true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const mapped = mapBrowserInvokeError(message);
    return {
      success: false,
      message: mapped.message,
    };
  }
}

export async function collectHostInfo(): Promise<HostInfo> {
  return invoke<HostInfo>("collect_host_info");
}

export async function listDisplays(): Promise<DisplayInfo[]> {
  return invoke<DisplayInfo[]>("list_displays");
}

export async function listWindows(): Promise<WindowInfo[]> {
  return invoke<WindowInfo[]>("list_windows");
}

export async function listWindowsOnDisplay(displayId: string): Promise<WindowInfo[]> {
  const windows = await listWindows();
  return windows.filter((window) => window.display_id === displayId);
}

export async function setScreenCaptureApproval(approved: boolean): Promise<void> {
  await invoke("set_screen_capture_approval", { approved });
}

export async function captureScreen(
  options: CaptureScreenshotParams = {},
): Promise<CaptureScreenshotResult> {
  await setScreenCaptureApproval(true);
  try {
    return await invoke<CaptureScreenshotResult>("capture_screen", {
      options: {
        displayId: options.display_id,
        windowId: options.window_id,
        format: options.format,
        quality: options.quality,
      },
    });
  } finally {
    await setScreenCaptureApproval(false).catch(() => {});
  }
}

export async function captureDisplay(
  displayId?: string,
  format: "png" | "jpeg" = "png",
  quality = 80,
): Promise<CaptureScreenshotResult> {
  return captureScreen({
    display_id: displayId,
    format,
    quality,
  });
}

export async function captureWindow(
  windowId: string,
  format: "png" | "jpeg" = "png",
  quality = 80,
): Promise<CaptureScreenshotResult> {
  return captureScreen({
    window_id: windowId,
    format,
    quality,
  });
}

export async function controlPermissionStatus(): Promise<ControlPermissionStatus> {
  return invoke<ControlPermissionStatus>("control_permission_status");
}

export async function agentDesktopAvailable(): Promise<boolean> {
  try {
    const status = await invoke<{ available?: boolean }>("agent_desktop_available");
    return status.available === true;
  } catch {
    return false;
  }
}

export async function setInputApproval(approved: boolean): Promise<void> {
  await invoke("set_input_approval", { approved });
}

export async function resetDesktopSession(): Promise<void> {
  resetDesktopStreamState();
  await invoke("reset_desktop_session");
}

export async function injectInput(event: DesktopInputEvent): Promise<void> {
  await invoke("inject_input", { event });
}

export async function moveMouse(x: number, y: number, absolute = true): Promise<void> {
  await injectInput({
    kind: "mouse_move",
    payload: { x, y, absolute },
  });
}

export async function clickMouse(
  x: number,
  y: number,
  button: "left" | "right" | "middle" = "left",
  action: "click" | "down" | "up" = "click",
): Promise<void> {
  await injectInput({
    kind: "mouse_click",
    payload: { x, y, button, action },
  });
}

export async function pressKey(key: string, action: "down" | "up" = "down"): Promise<void> {
  await injectInput({
    kind: action === "up" ? "key_up" : "key_down",
    payload: { key },
  });
}

export async function typeText(text: string): Promise<void> {
  await injectInput({
    kind: "text",
    payload: { text },
  });
}

export function screenshotDataUrl(result: CaptureScreenshotResult): string {
  return `data:${result.mime};base64,${result.data_base64}`;
}

export interface ExecuteDesktopCommandOptions {
  context?: DesktopCommandContext;
  forcedError?: {
    code: DesktopErrorCode;
    message: string;
  };
}

export type DesktopResultSender = (message: WsMessage) => void | Promise<void>;

function enrichDesktopResult(
  payload: DesktopResultPayload,
  context?: DesktopCommandContext,
): DesktopResultPayload {
  if (!context?.sessionId && !context?.deviceId) {
    return payload;
  }
  return {
    ...payload,
    ...(context.sessionId ? { session_id: context.sessionId } : {}),
    ...(context.deviceId ? { device_id: context.deviceId } : {}),
  };
}

async function sendDesktopResult(
  wsSend: DesktopResultSender,
  payload: DesktopResultPayload,
  context?: DesktopCommandContext,
): Promise<void> {
  await Promise.resolve(wsSend(buildDesktopResultMessage(enrichDesktopResult(payload, context))));
}

function desktopFailure(
  result: DesktopResultPayload,
  code: DesktopErrorCode,
  message: string,
): DesktopResultPayload {
  result.success = false;
  result.status = "error";
  result.error_code = code;
  result.error = message;
  result.data = null;
  return result;
}

const BROWSER_ERROR_CODES: DesktopErrorCode[] = [
  "DESKTOP_BROWSER_UNAVAILABLE",
  "DESKTOP_ELEMENT_NOT_FOUND",
  "DESKTOP_INPUT_NOT_APPROVED",
];

function mapBrowserInvokeError(message: string): {
  code: DesktopErrorCode;
  message: string;
} {
  for (const code of BROWSER_ERROR_CODES) {
    if (message.startsWith(code)) {
      const detail = message.slice(code.length).replace(/^:\s*/, "");
      return { code, message: detail || message };
    }
  }
  return { code: "DESKTOP_BROWSER_UNAVAILABLE", message };
}

export function normalizeCaptureResultForWire(
  capture: CaptureScreenshotResult | Record<string, unknown>,
): Record<string, unknown> {
  const raw = capture as Record<string, unknown>;
  const dataBase64 =
    (typeof raw.data_base64 === "string" && raw.data_base64) ||
    (typeof raw.dataBase64 === "string" && raw.dataBase64) ||
    "";

  return {
    source: typeof raw.source === "string" ? raw.source : "display",
    display_id:
      typeof raw.display_id === "string"
        ? raw.display_id
        : typeof raw.displayId === "string"
          ? raw.displayId
          : null,
    window_id:
      typeof raw.window_id === "string"
        ? raw.window_id
        : typeof raw.windowId === "string"
          ? raw.windowId
          : null,
    format: typeof raw.format === "string" ? raw.format : "jpeg",
    width: typeof raw.width === "number" ? raw.width : 0,
    height: typeof raw.height === "number" ? raw.height : 0,
    scale_factor:
      typeof raw.scale_factor === "number"
        ? raw.scale_factor
        : typeof raw.scaleFactor === "number"
          ? raw.scaleFactor
          : 1,
    mime: typeof raw.mime === "string" ? raw.mime : "image/jpeg",
    data_base64: dataBase64,
  };
}

function finalizeDesktopResult(payload: DesktopResultPayload): DesktopResultPayload {
  if (payload.success) {
    return {
      ...payload,
      ok: true,
      status: "ok",
      error: null,
      error_code: null,
    };
  }

  return {
    ...payload,
    ok: false,
    status: "error",
    data: payload.data ?? null,
    error: payload.error ?? "Desktop command failed.",
    error_code: payload.error_code ?? "DESKTOP_OPERATION_UNSUPPORTED",
  };
}

export interface ExecuteShellCommandOptions {
  context?: DesktopCommandContext;
  forcedError?: {
    code: DesktopErrorCode;
    message: string;
  };
  prevalidated?: ShellValidationSuccess;
}

export async function executeShellCommand(
  wsSend: DesktopResultSender,
  command: DesktopCommandPayload,
  options: ExecuteShellCommandOptions = {},
): Promise<void> {
  const result: DesktopResultPayload = {
    command_id: command.command_id,
    success: false,
  };
  const context = options.context;

  if (options.forcedError) {
    desktopFailure(result, options.forcedError.code, options.forcedError.message);
    await sendDesktopResult(wsSend, result, context);
    return;
  }

  const shellSettings = get(settings).shellAccess;
  const validation = options.prevalidated;

  if (!validation) {
    desktopFailure(result, "SHELL_ACCESS_DISABLED", "Shell command was not validated.");
    await sendDesktopResult(wsSend, result, context);
    return;
  }

  try {
    const execResult = await invokeShellExec({
      command: validation.command,
      cwd: validation.cwd.canonicalPath,
      shell: validation.shell,
      timeoutMs: validation.timeoutMs,
      maxOutputBytes: shellSettings.maxOutputBytes,
    });

    auditShellAccess({
      commandId: command.command_id,
      cwdId: validation.cwd.cwdId,
      shell: validation.shell,
      timeoutMs: validation.timeoutMs,
      ok: true,
      exitCode: execResult.exit_code,
      durationMs: execResult.duration_ms,
      timedOut: execResult.timed_out,
      truncated: execResult.truncated,
    });

    result.success = true;
    result.data = {
      exit_code: execResult.exit_code,
      stdout: execResult.stdout,
      stderr: execResult.stderr,
      duration_ms: execResult.duration_ms,
      timed_out: execResult.timed_out,
      truncated: execResult.truncated,
      cwd_display: validation.cwd.pathDisplay,
      shell: execResult.shell || validation.shell,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = parseShellInvokeError(message);
    auditShellAccess({
      commandId: command.command_id,
      cwdId: validation.cwd.cwdId,
      shell: validation.shell,
      timeoutMs: validation.timeoutMs,
      ok: false,
      errorCode: code,
      timedOut: code === "SHELL_TIMEOUT",
    });
    if (code === "SHELL_TIMEOUT") {
      result.data = {
        timed_out: true,
        cwd_display: validation.cwd.pathDisplay,
        shell: validation.shell,
      };
    }
    desktopFailure(result, code, message.replace(/^SHELL_[A-Z_]+:\s*/, ""));
  }

  await sendDesktopResult(wsSend, finalizeDesktopResult(result), context);
}

function parseShellInvokeError(message: string): DesktopErrorCode {
  for (const code of [
    "SHELL_TIMEOUT",
    "SHELL_OUTPUT_TOO_LARGE",
    "SHELL_SPAWN_FAILED",
    "SHELL_ACCESS_DENIED",
    "SHELL_ACCESS_DISABLED",
    "SHELL_COMMAND_REJECTED",
  ] as const) {
    if (message.startsWith(code)) {
      return code;
    }
  }
  return "SHELL_SPAWN_FAILED";
}

export interface ExecuteShellSessionCommandOptions {
  context?: DesktopCommandContext;
  forcedError?: { code: DesktopErrorCode; message: string };
  prevalidated?: ShellValidationSuccess;
}

export async function executeShellSessionCommand(
  wsSend: DesktopResultSender,
  command: DesktopCommandPayload,
  options: ExecuteShellSessionCommandOptions = {},
): Promise<void> {
  const result: DesktopResultPayload = {
    command_id: command.command_id,
    success: false,
  };
  const context = options.context;

  if (options.forcedError) {
    desktopFailure(result, options.forcedError.code, options.forcedError.message);
    await sendDesktopResult(wsSend, result, context);
    return;
  }

  const shellSettings = get(settings).shellAccess;
  const params = (command.params ?? {}) as Record<string, unknown>;

  try {
    switch (command.operation) {
      case "shell_session_start": {
        const validation = options.prevalidated;
        if (!validation) {
          desktopFailure(result, "SHELL_ACCESS_DISABLED", "Shell session was not validated.");
          break;
        }
        const initialWait =
          typeof params.initial_wait_ms === "number" ? params.initial_wait_ms : 1000;
        const started = await invokeShellSessionStart({
          command: validation.command,
          cwd: validation.cwd.canonicalPath,
          cwdId: validation.cwd.cwdId,
          shell: validation.shell,
          maxOutputBytes: shellSettings.maxOutputBytes,
          initialWaitMs: initialWait,
        });
        auditShellAccess({
          commandId: command.command_id,
          cwdId: validation.cwd.cwdId,
          shell: validation.shell,
          timeoutMs: validation.timeoutMs,
          ok: true,
        });
        result.success = true;
        result.data = started as unknown as Record<string, unknown>;
        break;
      }
      case "shell_session_read": {
        const read = await invokeShellSessionRead({
          shellSessionId: String(params.shell_session_id ?? ""),
          offset: typeof params.offset === "number" ? params.offset : undefined,
          limit: typeof params.limit === "number" ? params.limit : undefined,
          waitMs: typeof params.wait_ms === "number" ? params.wait_ms : undefined,
          stream: params.stream === "stderr" ? "stderr" : "stdout",
        });
        result.success = true;
        result.data = read as unknown as Record<string, unknown>;
        break;
      }
      case "shell_session_input": {
        const summary = await invokeShellSessionInput({
          shellSessionId: String(params.shell_session_id ?? ""),
          input: String(params.input ?? ""),
          appendNewline: params.append_newline !== false,
        });
        result.success = true;
        result.data = summary as unknown as Record<string, unknown>;
        break;
      }
      case "shell_session_stop": {
        const stopped = await invokeShellSessionStop({
          shellSessionId: String(params.shell_session_id ?? ""),
        });
        result.success = true;
        result.data = stopped as unknown as Record<string, unknown>;
        break;
      }
      case "shell_session_list": {
        const list = await invokeShellSessionList();
        result.success = true;
        result.data = { sessions: list };
        break;
      }
      default:
        desktopFailure(
          result,
          "DESKTOP_COMMAND_INVALID",
          `Unknown shell session op: ${command.operation}`,
        );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = parseShellInvokeError(message);
    desktopFailure(result, code, message.replace(/^SHELL_[A-Z_]+:\s*/, ""));
  }

  await sendDesktopResult(wsSend, finalizeDesktopResult(result), context);
}

export async function executeDesktopCommand(
  wsSend: DesktopResultSender,
  command: DesktopCommandPayload,
  options: ExecuteDesktopCommandOptions = {},
): Promise<void> {
  const result: DesktopResultPayload = {
    command_id: command.command_id,
    success: false,
  };
  const context = options.context;

  if (options.forcedError) {
    desktopFailure(result, options.forcedError.code, options.forcedError.message);
    await sendDesktopResult(wsSend, result, context);
    return;
  }

  try {
    const params = (command.params ?? {}) as DesktopInputParams &
      CaptureScreenshotParams &
      DesktopStreamStartParams &
      DesktopStreamStopParams &
      Record<string, unknown>;

    switch (command.operation) {
      case "desktop_screenshot": {
        const status = await controlPermissionStatus();
        if (!status.screen_capture) {
          desktopFailure(
            result,
            "DESKTOP_OPERATION_UNSUPPORTED",
            "Screenshot-Capture ist auf diesem System nicht verfügbar.",
          );
          break;
        }
        const capture = await captureScreen({
          display_id: params.display_id,
          window_id: params.window_id,
          format: params.format ?? "jpeg",
          quality: params.quality ?? 75,
        });
        const screenshotData = normalizeCaptureResultForWire(capture);
        if (!screenshotData.data_base64) {
          desktopFailure(
            result,
            "DESKTOP_OPERATION_UNSUPPORTED",
            "Screenshot-Capture lieferte keine Bilddaten.",
          );
          break;
        }
        result.success = true;
        result.data = screenshotData;
        break;
      }
      case "desktop_stream_start": {
        const status = await controlPermissionStatus();
        if (!status.screen_capture) {
          desktopFailure(
            result,
            "DESKTOP_OPERATION_UNSUPPORTED",
            "Screen-Capture ist auf diesem System nicht verfügbar.",
          );
          break;
        }
        const stream = await startDesktopStream(
          wsSend,
          {
            display_id: params.display_id,
            window_id: params.window_id,
            format: params.format === "png" ? "png" : "jpeg",
            quality: params.quality,
            fps: params.fps,
          },
          context,
        );
        result.success = true;
        result.data = stream as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_stream_stop": {
        const stopped = stopDesktopStream({
          stream_id: typeof params.stream_id === "string" ? params.stream_id : undefined,
        });
        if (!stopped) {
          desktopFailure(
            result,
            "DESKTOP_STREAM_NOT_ACTIVE",
            params.stream_id
              ? "Kein aktiver Desktop-Stream mit dieser stream_id."
              : "Kein aktiver Desktop-Stream.",
          );
          break;
        }
        result.success = true;
        result.data = stopped as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_permission_request": {
        const status = await controlPermissionStatus();
        result.success = true;
        result.data = status as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_input": {
        const status = await controlPermissionStatus();
        if (!status.input_injection) {
          desktopFailure(
            result,
            "DESKTOP_OPERATION_UNSUPPORTED",
            "Input-Injektion ist auf diesem System nicht verfügbar.",
          );
          break;
        }
        if (!status.approved_session) {
          desktopFailure(
            result,
            "DESKTOP_INPUT_NOT_APPROVED",
            "Input-Injektion ist lokal noch nicht freigegeben.",
          );
          break;
        }
        await injectInput({
          kind: String(params.kind ?? "unknown"),
          payload: params,
        });
        result.success = true;
        break;
      }
      case "desktop_list_displays": {
        const displays = await listDisplays();
        result.success = true;
        result.data = { displays: displays as unknown as Record<string, unknown>[] };
        break;
      }
      case "desktop_list_windows": {
        const windows = await listWindows();
        result.success = true;
        result.data = { windows: windows as unknown as Record<string, unknown>[] };
        break;
      }
      case "desktop_active_window": {
        const active = await getActiveWindowInfo();
        result.success = true;
        result.data = active as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_host_info": {
        const host = await collectHostInfo();
        result.success = true;
        result.data = host as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_ui_tree": {
        const status = await controlPermissionStatus();
        if (status.ui_automation === false) {
          desktopFailure(
            result,
            "DESKTOP_UI_UNAVAILABLE",
            "UI-Automation ist auf diesem System nicht verfügbar.",
          );
          break;
        }
        const tree = await getUiTree(
          typeof params.window_id === "string" ? params.window_id : undefined,
        );
        result.success = true;
        result.data = tree as unknown as Record<string, unknown>;
        break;
      }
      case "desktop_ui_action": {
        const status = await controlPermissionStatus();
        if (!status.input_injection) {
          desktopFailure(
            result,
            "DESKTOP_OPERATION_UNSUPPORTED",
            "UI-Aktionen sind auf diesem System nicht verfügbar.",
          );
          break;
        }
        if (!status.approved_session) {
          desktopFailure(
            result,
            "DESKTOP_INPUT_NOT_APPROVED",
            "UI-Aktionen sind lokal noch nicht freigegeben.",
          );
          break;
        }
        const actionResult = await runUiAction({
          action: String(params.action ?? "click"),
          element_id: String(params.element_id ?? ""),
          value: typeof params.value === "string" ? params.value : undefined,
          window_id: typeof params.window_id === "string" ? params.window_id : undefined,
        });
        result.success = true;
        result.data = actionResult;
        break;
      }
      case "desktop_agent_observe": {
        await executeAgentDesktop(result, params);
        break;
      }
      case "desktop_agent_act": {
        const status = await controlPermissionStatus();
        if (!status.approved_session) {
          desktopFailure(
            result,
            "DESKTOP_INPUT_NOT_APPROVED",
            "Desktop-Aktionen sind lokal noch nicht freigegeben.",
          );
          break;
        }
        await executeAgentDesktop(result, params);
        break;
      }
      case "desktop_browser_list_tabs": {
        try {
          const tabs = await browserListTabs();
          result.success = true;
          result.data = tabs;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const mapped = mapBrowserInvokeError(message);
          desktopFailure(result, mapped.code, mapped.message);
        }
        break;
      }
      case "desktop_browser_connect": {
        try {
          const session = await browserConnect({
            endpoint: typeof params.endpoint === "string" ? params.endpoint : undefined,
            port: typeof params.port === "number" ? params.port : undefined,
            auto_launch:
              typeof params.auto_launch === "boolean"
                ? params.auto_launch
                : typeof params.autoLaunch === "boolean"
                  ? params.autoLaunch
                  : undefined,
            url: typeof params.url === "string" ? params.url : undefined,
          });
          result.success = true;
          result.data = session;
          // Opt-in page-agent lives in the tab and proxies its LLM to AuraGo.
          try {
            const { syncPageAgentAfterBrowserConnect } = await import("./page-agent");
            await syncPageAgentAfterBrowserConnect();
          } catch (pageAgentError) {
            console.warn("[agodesk:page-agent] enable after connect failed", pageAgentError);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const mapped = mapBrowserInvokeError(message);
          desktopFailure(result, mapped.code, mapped.message);
        }
        break;
      }
      case "desktop_browser_snapshot": {
        try {
          const snapshot = await browserSnapshot({
            selector: typeof params.selector === "string" ? params.selector : undefined,
            include_html: params.include_html === true || params.includeHtml === true,
            include_screenshot:
              params.include_screenshot === true || params.includeScreenshot === true,
            screenshot_format:
              params.screenshot_format === "png" ||
              params.screenshot_format === "webp" ||
              params.screenshot_format === "jpeg"
                ? params.screenshot_format
                : params.screenshotFormat === "png" ||
                    params.screenshotFormat === "webp" ||
                    params.screenshotFormat === "jpeg"
                  ? params.screenshotFormat
                  : undefined,
            quality: typeof params.quality === "number" ? params.quality : undefined,
            full_page: params.full_page === true || params.fullPage === true,
            tab_id:
              typeof params.tab_id === "string"
                ? params.tab_id
                : typeof params.tabId === "string"
                  ? params.tabId
                  : undefined,
          });
          result.success = true;
          result.data = snapshot;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const mapped = mapBrowserInvokeError(message);
          desktopFailure(result, mapped.code, mapped.message);
        }
        break;
      }
      case "desktop_browser_action": {
        const action = String(params.action ?? "click");
        const tabOnly = isBrowserTabAction({ action });
        if (!tabOnly) {
          const status = await controlPermissionStatus();
          if (!status.input_injection) {
            desktopFailure(
              result,
              "DESKTOP_OPERATION_UNSUPPORTED",
              "Browser-Aktionen sind auf diesem System nicht verfügbar.",
            );
            break;
          }
          if (!status.approved_session) {
            desktopFailure(
              result,
              "DESKTOP_INPUT_NOT_APPROVED",
              "Browser-Aktionen sind lokal noch nicht freigegeben.",
            );
            break;
          }
        }
        try {
          const browserResult = await browserAction({
            action: String(params.action ?? "click"),
            selector: typeof params.selector === "string" ? params.selector : undefined,
            tab_id:
              typeof params.tab_id === "string"
                ? params.tab_id
                : typeof params.tabId === "string"
                  ? params.tabId
                  : undefined,
            value: typeof params.value === "string" ? params.value : undefined,
          });
          result.success = true;
          result.data = browserResult;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const mapped = mapBrowserInvokeError(message);
          desktopFailure(result, mapped.code, mapped.message);
        }
        break;
      }
      case "desktop_browser_disconnect": {
        try {
          try {
            const { syncPageAgentBeforeBrowserDisconnect } = await import("./page-agent");
            await syncPageAgentBeforeBrowserDisconnect();
          } catch (pageAgentError) {
            console.warn("[agodesk:page-agent] disable before disconnect failed", pageAgentError);
          }
          await browserDisconnect();
          result.success = true;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const mapped = mapBrowserInvokeError(message);
          desktopFailure(result, mapped.code, mapped.message);
        }
        break;
      }
      case "file_list":
      case "file_read":
      case "file_write":
      case "file_patch":
      case "file_search": {
        const fileSettings = get(settings).fileAccess;
        const fileParams = params as unknown as FileCommandParams;
        if (!fileAccessIsConfigured(fileSettings)) {
          desktopFailure(
            result,
            "FILE_ACCESS_DISABLED",
            getTranslateFn()("desktop.error.fileAccessDisabled"),
          );
          break;
        }
        try {
          if (command.operation === "file_search") {
            const searchOperation = fileParams.operation?.trim() || "grep";
            const searchPath =
              resolveFileCommandPath(fileParams, {
                defaultPath: ".",
                required: searchOperation === "grep",
              }) ?? "";
            if (!searchPath) {
              desktopFailure(
                result,
                "FILE_PATH_DENIED",
                "'path' is required for grep (single file). Use grep_recursive for directories.",
              );
              break;
            }
            const content = await searchRemoteFiles(
              fileSettings,
              command.command_id,
              fileParams.root_id,
              searchOperation,
              fileParams.pattern ?? "",
              searchPath,
              fileParams.glob,
              fileParams.output_mode,
            );
            const parsed = parseFileSearchContent(content);
            result.data = { content };
            if (parsed?.status === "error") {
              const message = parsed.message?.trim() || "file_search failed";
              desktopFailure(result, fileSearchErrorCode(message) as DesktopErrorCode, message);
              break;
            }
            result.success = true;
          } else if (command.operation === "file_list") {
            const listPath = resolveFileCommandPath(fileParams) ?? ".";
            const listed = await listRemoteFiles(
              fileSettings,
              command.command_id,
              fileParams.root_id,
              listPath,
              fileParams.recursive === true,
            );
            result.success = true;
            result.data = listed as unknown as Record<string, unknown>;
          } else if (command.operation === "file_read") {
            const readPath = resolveFileCommandPath(fileParams, { required: true });
            if (!readPath) {
              desktopFailure(result, "FILE_PATH_DENIED", "'path' is required for file_read.");
              break;
            }
            const read = await readRemoteFile(
              fileSettings,
              command.command_id,
              fileParams.root_id,
              readPath,
              fileSettings.maxReadBytes,
              fileParams.encoding ?? "auto",
            );
            result.success = true;
            result.data = read as unknown as Record<string, unknown>;
          } else if (command.operation === "file_write") {
            const writePath = resolveFileCommandPath(fileParams, { required: true });
            if (!writePath) {
              desktopFailure(result, "FILE_PATH_DENIED", "'path' is required for file_write.");
              break;
            }
            const content = fileParams.content ?? "";
            const written = await writeRemoteFile(
              fileSettings,
              command.command_id,
              fileParams.root_id,
              writePath,
              content,
              fileSettings.maxWriteBytes,
              fileParams.expected_hash,
              fileParams.create_only === true,
            );
            result.success = true;
            result.data = written as unknown as Record<string, unknown>;
          } else if (command.operation === "file_patch") {
            const patchPath = resolveFileCommandPath(fileParams, { required: true });
            if (!patchPath) {
              desktopFailure(result, "FILE_PATH_DENIED", "'path' is required for file_patch.");
              break;
            }
            if (!fileParams.patches || fileParams.patches.length === 0) {
              desktopFailure(result, "FILE_COMMAND_INVALID", "patches must not be empty");
              break;
            }
            const patched = await patchRemoteFile(
              fileSettings,
              command.command_id,
              fileParams.root_id,
              patchPath,
              fileParams.patches,
              fileSettings.maxWriteBytes,
              fileParams.expected_sha256 ?? fileParams.expected_hash,
              fileParams.dry_run === true,
            );
            result.success = true;
            result.data = patched as unknown as Record<string, unknown>;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const code = message.split(":")[0] as DesktopErrorCode;
          desktopFailure(
            result,
            [
              "FILE_ACCESS_DISABLED",
              "FILE_ACCESS_DENIED",
              "FILE_ROOT_UNKNOWN",
              "FILE_PATH_DENIED",
              "FILE_NOT_FOUND",
              "FILE_NOT_TEXT",
              "FILE_SEARCH_INDEX_TIMEOUT",
              "FILE_TOO_LARGE",
              "FILE_WRITE_DENIED",
              "FILE_HASH_MISMATCH",
              "FILE_CONFLICT",
              "FILE_PATCH_MISMATCH",
              "FILE_COMMAND_INVALID",
            ].includes(code)
              ? code
              : "DESKTOP_OPERATION_UNSUPPORTED",
            message,
          );
        }
        break;
      }
      default:
        desktopFailure(
          result,
          "DESKTOP_OPERATION_UNSUPPORTED",
          `Unbekannte Desktop-Operation: ${command.operation}`,
        );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Desktop command failed.";
    result.error = message;
    if (!result.error_code) {
      const code = message.split(":")[0]?.trim();
      result.error_code =
        code === "DESKTOP_CAPTURE_NOT_APPROVED"
          ? "DESKTOP_CAPTURE_NOT_APPROVED"
          : "DESKTOP_OPERATION_UNSUPPORTED";
    }
  }

  await sendDesktopResult(wsSend, finalizeDesktopResult(result), context);
}

async function executeAgentDesktop(
  result: DesktopResultPayload,
  params: Record<string, unknown>,
): Promise<void> {
  const headed = params.headed === true;
  try {
    const envelope = await invoke<unknown>("agent_desktop_run", { params });
    const mapped = mapAgentDesktopEnvelope(envelope, headed);
    result.success = mapped.success;
    result.data = mapped.data;
    if (!mapped.success) {
      result.status = "error";
      result.error_code = mapped.errorCode ?? "DESKTOP_AGENT_FAILED";
      result.error = mapped.error ?? "agent-desktop failed";
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const mapped = mapAgentDesktopInvokeError(message);
    desktopFailure(result, mapped.code, mapped.message);
  }
}

function buildDesktopResultMessage(payload: DesktopResultPayload): WsMessage<DesktopResultPayload> {
  return {
    id: crypto.randomUUID(),
    type: "desktop.result",
    timestamp: new Date().toISOString(),
    payload,
  };
}
