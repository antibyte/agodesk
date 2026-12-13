import type { DesktopErrorCode } from "../types/protocol";

export interface AgentDesktopMappedResult {
  success: boolean;
  errorCode?: DesktopErrorCode;
  error?: string;
  data: Record<string, unknown> | null;
}

const INVOKE_PREFIXES: Array<[string, DesktopErrorCode]> = [
  ["agent-unavailable:", "DESKTOP_AGENT_UNAVAILABLE"],
  ["agent-headed-required:", "DESKTOP_AGENT_HEADED_REQUIRED"],
  ["agent-policy-denied:", "DESKTOP_AGENT_POLICY_DENIED"],
  ["agent-invalid:", "DESKTOP_COMMAND_INVALID"],
  ["agent-output-too-large:", "DESKTOP_AGENT_OUTPUT_TOO_LARGE"],
  ["agent-timeout:", "DESKTOP_AGENT_TIMEOUT"],
  ["agent-bad-response:", "DESKTOP_AGENT_BAD_RESPONSE"],
];

export function mapAgentDesktopInvokeError(message: string): {
  code: DesktopErrorCode;
  message: string;
} {
  for (const [prefix, code] of INVOKE_PREFIXES) {
    const index = message.indexOf(prefix);
    if (index >= 0) {
      const detail = message.slice(index + prefix.length).trim();
      return { code, message: detail || message };
    }
  }
  return { code: "DESKTOP_AGENT_FAILED", message };
}

export function mapAgentDesktopEnvelope(
  envelope: unknown,
  headed: boolean,
): AgentDesktopMappedResult {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    return {
      success: false,
      errorCode: "DESKTOP_AGENT_BAD_RESPONSE",
      error: "agent-desktop returned no JSON object",
      data: null,
    };
  }

  const record = envelope as Record<string, unknown>;
  if (typeof record.ok !== "boolean") {
    return {
      success: false,
      errorCode: "DESKTOP_AGENT_BAD_RESPONSE",
      error: "agent-desktop returned no JSON object",
      data: null,
    };
  }

  const headedFlag = typeof record.agodesk_headed === "boolean" ? record.agodesk_headed : headed;
  const data: Record<string, unknown> = { ...record, agodesk_headed: headedFlag };
  if (record.ok === true) {
    return { success: true, data };
  }

  const errorRecord =
    record.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : {};
  const code = typeof errorRecord.code === "string" ? errorRecord.code : "";
  const message =
    typeof errorRecord.message === "string" && errorRecord.message.length > 0
      ? errorRecord.message
      : "agent-desktop failed";

  return {
    success: false,
    errorCode: mapEnvelopeCode(code),
    error: message,
    data,
  };
}

function mapEnvelopeCode(code: string): DesktopErrorCode {
  switch (code) {
    case "PERM_DENIED":
      return "DESKTOP_ACCESSIBILITY_DENIED";
    case "INVALID_ARGS":
      return "DESKTOP_COMMAND_INVALID";
    case "STALE_REF":
    case "AMBIGUOUS_TARGET":
      return "DESKTOP_AGENT_STALE_REF";
    case "POLICY_DENIED":
      return "DESKTOP_AGENT_POLICY_DENIED";
    default:
      return "DESKTOP_AGENT_FAILED";
  }
}
