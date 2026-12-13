import type { UiLocaleSetting } from "../i18n/locales";
import {
  AGODESK_CONFIG_PROVIDERS_OAUTH_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_READ_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_WRITE_CAPABILITY,
} from "./providers-protocol";

export * from "./providers-protocol";

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

export type SessionStatus =
  | "idle"
  | "awaiting_pairing"
  | "pairing"
  | "accepted"
  | "loopback"
  | "error";

export type TlsMode = "system" | "pinned_self_signed_dev" | "insecure_loopback_dev";

export type ClientErrorCode =
  | "TLS_UNTRUSTED_CERTIFICATE"
  | "CERTIFICATE_PIN_MISMATCH"
  | "CERTIFICATE_EXPIRED"
  | "WEBSOCKET_UPGRADE_FAILED"
  | "PAIRING_REQUIRED"
  | "AUTH_FAILED"
  | "CONNECTION_FAILED";

export type MessageType =
  | "chat.message"
  | "chat.response"
  | "chat.response.chunk"
  | "chat.plan_update"
  | "agent.activity"
  | "chat.error"
  | "chat.sessions.list"
  | "chat.sessions"
  | "chat.session.create"
  | "chat.session.load"
  | "chat.session"
  | "chat.cancel"
  | "chat.cancelled"
  | "chat.audio"
  | "chat.media"
  | "chat.attachment.prepare"
  | "chat.attachment.prepared"
  | "chat.attachment.accepted"
  | "knowledge.archive.prepare"
  | "knowledge.archive.prepared"
  | "knowledge.archive.status"
  | "chat.voice_output.status"
  | "integrations.webhosts.list"
  | "integrations.webhosts"
  | "config.providers.list"
  | "config.providers"
  | "config.provider.get"
  | "config.provider"
  | "config.provider.upsert"
  | "config.provider.delete"
  | "config.provider.test"
  | "config.provider.test_result"
  | "config.provider.catalog.list"
  | "config.provider.catalog.detail"
  | "config.provider.catalog"
  | "config.provider.oauth.start"
  | "config.provider.oauth.started"
  | "config.provider.oauth.complete"
  | "config.provider.oauth.status"
  | "config.provider.oauth.revoke"
  | "system.warnings.list"
  | "system.warnings"
  | "system.warning.acknowledge"
  | "system.ping"
  | "system.pong"
  | "system.connected"
  | "session.start"
  | "session.accepted"
  | "session.clear"
  | "persona.assets.request"
  | "persona.assets"
  | "desktop.command"
  | "desktop.result"
  | "desktop.stream.frame"
  | "vault.secret.prompt"
  | "vault.secret.submit"
  | "vault.secret.cancel"
  | "vault.secret.ack"
  | "local.agent.remote_tool"
  | "local.agent.remote_tool.result"
  | "local.agent.handoff"
  | "local.agent.turn"
  | "local.agent.activity"
  | "local.agent.llm"
  | "local.agent.llm.result";

export interface WsMessage<T = unknown> {
  id: string;
  type: MessageType;
  timestamp: string;
  payload: T;
}

export interface SystemConnectedPayload {
  protocol_version: string;
  session_id?: string;
  auth_required?: boolean;
  pairing_required?: boolean;
  requires_pairing?: boolean;
  allows_insecure_loopback?: boolean;
  capabilities?: string[];
}

export interface SessionStartHost {
  hostname: string;
  os: string;
  arch: string;
  ip?: string;
}

export interface SessionStartCommon {
  client_version: string;
  client_capabilities: string[];
  host: SessionStartHost;
  file_access?: FileAccessSessionPayload;
  shell_access?: ShellAccessSessionPayload;
}

export interface SharedKeyProofPayload {
  nonce: string;
  timestamp: string;
  hmac: string;
}

export interface SessionStartPairingPayload extends SessionStartCommon {
  pairing_token: string;
}

export interface SessionStartReconnectPayload extends SessionStartCommon {
  device_id: string;
  shared_key_proof: SharedKeyProofPayload;
}

export type SessionStartPayload = SessionStartPairingPayload | SessionStartReconnectPayload;

export interface ChatAttachmentLimits {
  max_file_bytes: number;
  max_files_per_message: number;
  max_total_bytes_per_message: number;
  allowed_mime_prefixes: string[];
}

export const DEFAULT_CHAT_ATTACHMENT_LIMITS: ChatAttachmentLimits = {
  max_file_bytes: 8 * 1024 * 1024,
  max_files_per_message: 5,
  max_total_bytes_per_message: 24 * 1024 * 1024,
  allowed_mime_prefixes: ["image/", "text/", "application/pdf"],
};

export interface SessionAcceptedPayload {
  session_id: string;
  device_id: string;
  shared_key?: string;
  advertised_capabilities?: string[];
  capabilities?: string[];
  attachment_limits?: ChatAttachmentLimits;
  knowledge_archive_limits?: KnowledgeArchiveLimits;
}

export interface SessionClearPayload {
  session_id?: string;
  reason?: string;
  clear_chat?: boolean;
}

export function normalizeSessionClearPayload(payload: unknown): SessionClearPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const result: SessionClearPayload = {};
  const sessionId = readString(record, "session_id", "sessionId");
  const reason = readString(record, "reason");
  const clearChatRaw = record.clear_chat ?? record.clearChat;

  if (sessionId) {
    result.session_id = sessionId;
  }
  if (reason) {
    result.reason = reason;
  }
  if (typeof clearChatRaw === "boolean") {
    result.clear_chat = clearChatRaw;
  }

  return result;
}

export function normalizeSessionAcceptedPayload(payload: unknown): SessionAcceptedPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sessionId = record.session_id ?? record.sessionId;
  const deviceId = record.device_id ?? record.deviceId;
  if (
    typeof sessionId !== "string" ||
    typeof deviceId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(deviceId) ||
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(deviceId)
  ) {
    return null;
  }

  const sharedKeyRaw = record.shared_key ?? record.sharedKey;
  const sharedKey =
    typeof sharedKeyRaw === "string" && sharedKeyRaw.length > 0 ? sharedKeyRaw : undefined;

  const capsRaw = record.advertised_capabilities ?? record.capabilities;
  const advertisedCapabilities = Array.isArray(capsRaw)
    ? capsRaw.filter((cap): cap is string => typeof cap === "string")
    : undefined;

  const attachmentLimits = normalizeChatAttachmentLimits(
    record.attachment_limits ?? record.attachmentLimits,
  );

  const knowledgeArchiveLimits = normalizeKnowledgeArchiveLimits(
    record.knowledge_archive_limits ?? record.knowledgeArchiveLimits,
  );

  return {
    session_id: sessionId,
    device_id: deviceId,
    shared_key: sharedKey,
    ...(advertisedCapabilities?.length ? { advertised_capabilities: advertisedCapabilities } : {}),
    ...(attachmentLimits ? { attachment_limits: attachmentLimits } : {}),
    ...(knowledgeArchiveLimits ? { knowledge_archive_limits: knowledgeArchiveLimits } : {}),
  };
}

export interface ChatAttachmentItem {
  attachment_id: string;
  filename: string;
  mime_type: string;
  size_bytes?: number;
  path?: string;
  storage_filename?: string;
  kind?: ChatMediaKind;
}

export interface ChatAttachmentPreparePayload {
  session_id: string;
  conversation_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256?: string;
}

export interface ChatAttachmentPreparedPayload {
  session_id: string;
  conversation_id: string;
  prepare_id: string;
  attachment_id: string;
  upload_url: string;
  upload_method: "POST";
  upload_field: string;
  expires_at: string;
  max_bytes: number;
}

export interface ChatAttachmentAcceptedPayload {
  session_id: string;
  conversation_id: string;
  request_id: string;
  attachments: Array<{
    attachment_id: string;
    status: "accepted" | "rejected" | string;
    kind?: ChatMediaKind;
    path?: string;
    agent_path?: string;
    metadata?: {
      storage_filename?: string;
    };
  }>;
}

export interface KnowledgeArchiveLimits {
  max_file_bytes: number;
  max_files_per_batch: number;
  allowed_mime_prefixes: string[];
}

export const DEFAULT_KNOWLEDGE_ARCHIVE_LIMITS: KnowledgeArchiveLimits = {
  max_file_bytes: 20 * 1024 * 1024,
  max_files_per_batch: 10,
  allowed_mime_prefixes: [
    "application/pdf",
    "text/",
    "application/vnd.openxmlformats-officedocument",
    "application/msword",
    "application/json",
    "application/rtf",
  ],
};

export interface KnowledgeArchivePrepareFile {
  filename: string;
  mime_type: string;
  size_bytes: number;
  title?: string;
  tags?: string[];
}

export interface KnowledgeArchivePreparePayload {
  session_id: string;
  files: KnowledgeArchivePrepareFile[];
}

export interface KnowledgeArchivePreparedDocument {
  document_id: string;
  filename: string;
  upload_url: string;
  upload_method: "POST";
  upload_field: string;
  expires_at: string;
  max_bytes: number;
}

export interface KnowledgeArchivePreparedPayload {
  session_id: string;
  prepare_id: string;
  documents: KnowledgeArchivePreparedDocument[];
}

export type KnowledgeArchiveState = "uploading" | "processing" | "ready" | "failed";

export interface KnowledgeArchiveStatusPayload {
  session_id: string;
  document_id: string;
  state: KnowledgeArchiveState;
  error?: string;
  chunk_count?: number;
  title?: string;
}

/**
 * Agent-driven secret entry. The server opens a masked input dialog on the
 * client; the plaintext is returned exactly once via `vault.secret.submit` and
 * written straight into the AuraGo vault. The agent/LLM never sees the value.
 */
export interface VaultSecretPromptPayload {
  session_id: string;
  request_id: string;
  /** Free text set by the agent, shown above the input field. */
  prompt: string;
  /** Target vault key (e.g. OPENAI_API_KEY). A display label, not a secret. */
  vault_key: string;
}

export interface VaultSecretSubmitPayload {
  session_id: string;
  request_id: string;
  vault_key: string;
  /** Plaintext secret — the only place it is transported. Never logged. */
  value: string;
}

export interface VaultSecretCancelPayload {
  session_id: string;
  request_id: string;
}

export type VaultSecretAckStatus = "stored" | "cancelled" | "error";

export interface VaultSecretAckPayload {
  session_id: string;
  request_id: string;
  status: VaultSecretAckStatus;
  vault_key?: string;
  error_code?: string;
}

/** Max prompt length shown in the dialog; longer prompts are truncated. */
export const VAULT_SECRET_PROMPT_MAX_CHARS = 2000;

export interface ChatMessagePayload {
  session_id: string;
  /** Shared AuraGo chat session id (sess-*). Omitted on legacy servers. */
  conversation_id?: string;
  text: string;
  role: "user";
  source?: "user" | "speech" | "tool";
  /** Request AuraGo TTS when chat.voice_output is negotiated. */
  voice_output?: boolean;
  attachments?: ChatAttachmentItem[];
}

export interface ChatSessionSummary {
  id: string;
  preview: string;
  created_at: string;
  last_active_at: string;
  message_count: number;
}

export interface ChatSessionsListPayload {
  session_id: string;
  limit?: number;
}

export interface ChatSessionsPayload {
  session_id: string;
  sessions: ChatSessionSummary[];
}

export interface ChatSessionCreatePayload {
  session_id: string;
}

export interface ChatSessionLoadPayload {
  session_id: string;
  conversation_id: string;
}

export interface LoadedConversationMessage {
  role: ChatRole;
  content: string;
  timestamp?: string;
  attachments?: ChatAttachmentItem[];
}

export interface ChatSessionPayload {
  session_id: string;
  conversation_id: string;
  session: ChatSessionSummary;
  messages?: LoadedConversationMessage[];
}

export interface ChatCancelPayload {
  session_id: string;
  conversation_id: string;
  request_id: string;
}

export interface ChatCancelledPayload {
  session_id: string;
  conversation_id: string;
  request_id: string;
  status: "cancelled" | "not_active" | string;
}

export interface ChatAudioPayload {
  session_id: string;
  conversation_id: string;
  request_id: string;
  path: string;
  title?: string;
  mime_type?: string;
  filename?: string;
}

export type ArtifactMediaKind =
  | "file"
  | "directory"
  | "diff"
  | "terminal"
  | "search_results"
  | "table"
  | "web_page";

export type ChatMediaKind =
  | "image"
  | "audio"
  | "document"
  | "video"
  | "live_stream"
  | "youtube_video"
  | "stl"
  | "link"
  | ArtifactMediaKind
  | string;

export const ARTIFACT_MEDIA_KINDS = new Set<string>([
  "file",
  "directory",
  "diff",
  "terminal",
  "search_results",
  "table",
  "image",
  "document",
  "web_page",
]);

export type ArtifactActionKind = "open" | "open_folder" | "copy" | "save";

export interface ArtifactAction {
  kind: ArtifactActionKind;
  label?: string;
  target?: string;
}

export interface ChatMediaItem {
  id: string;
  conversation_id: string;
  request_id?: string;
  attachment_id?: string;
  artifact_id?: string;
  kind: ChatMediaKind;
  path?: string;
  agent_path?: string;
  preview_url?: string;
  preview?: string;
  content?: string;
  content_ref?: string;
  url?: string;
  embed_url?: string;
  title?: string;
  caption?: string;
  filename?: string;
  storage_filename?: string;
  description?: string;
  mime_type?: string;
  timestamp?: string;
  actions?: ArtifactAction[];
  source_activity_id?: string;
}

export function isInspectableArtifact(item: ChatMediaItem): boolean {
  if (item.artifact_id) {
    return true;
  }
  return ARTIFACT_MEDIA_KINDS.has(item.kind);
}

export interface ChatMediaPayload {
  session_id: string;
  conversation_id: string;
  request_id?: string;
  item: ChatMediaItem;
}

export type WebhostIntegrationStatus = "running" | "starting" | "stopped" | string;

export interface WebhostIntegration {
  id: string;
  name: string;
  description?: string;
  status: WebhostIntegrationStatus;
  url: string;
  icon?: string;
}

export interface IntegrationsWebhostsPayload {
  session_id: string;
  webhosts: WebhostIntegration[];
}

export interface IntegrationsWebhostsListPayload {
  session_id: string;
}

export type SystemWarningSeverity = "info" | "warning" | "error" | string;

export interface SystemWarning {
  id: string;
  severity: SystemWarningSeverity;
  title: string;
  description?: string;
  category?: string;
  timestamp?: string;
  acknowledged: boolean;
}

export interface SystemWarningsPayload {
  session_id: string;
  warnings: SystemWarning[];
  total: number;
  unacknowledged: number;
}

export interface SystemWarningsListPayload {
  session_id: string;
}

export interface SystemWarningAcknowledgePayload {
  session_id: string;
  id?: string;
  all?: boolean;
}

export type ChatVoiceOutputProtocolMode = "on" | "off";

export type ChatVoiceOutputStatusReason =
  | "user_disabled"
  | "user_enabled"
  | "settings_changed"
  | "session_sync";

export interface ChatVoiceOutputStatusPayload {
  session_id: string;
  conversation_id?: string;
  speaker_mode: boolean;
  mode: ChatVoiceOutputProtocolMode;
  reason?: ChatVoiceOutputStatusReason | string;
  /** Present on server acknowledgements. */
  status?: "ok" | string;
}

export type ChatTtsMode = "auto" | "aurago" | "frontend" | "off";

export interface AgentMoodMetadata {
  mood?: string;
  primary_mood?: string;
  secondary_mood?: string;
  description?: string;
  valence?: number;
  arousal?: number;
  confidence?: number;
  recommended_response_style?: string;
  source?: string;
  timestamp?: string;
  [key: string]: unknown;
}

export interface AgoDeskPlanTaskCounts {
  total?: number;
  pending?: number;
  in_progress?: number;
  completed?: number;
  [key: string]: unknown;
}

export interface AgoDeskPlanTask {
  id?: string;
  title?: string;
  status?: string;
  [key: string]: unknown;
}

export interface AgoDeskPlan {
  id?: string;
  title?: string;
  status?: string;
  tasks?: AgoDeskPlanTask[];
  task_counts?: AgoDeskPlanTaskCounts;
  progress_pct?: number;
  current_task?: string;
  [key: string]: unknown;
}

export interface ChatResponseMetadata {
  source?: string;
  server_push?: boolean;
  agent_mood?: AgentMoodMetadata;
  plan?: AgoDeskPlan | null;
  [key: string]: unknown;
}

export interface ChatResponsePayload {
  session_id: string;
  conversation_id?: string;
  request_id: string;
  text: string;
  role: "assistant";
  metadata?: ChatResponseMetadata;
}

export interface ChatResponseChunkPayload {
  session_id: string;
  conversation_id?: string;
  request_id: string;
  delta: string;
  done: boolean;
  metadata?: ChatResponseMetadata;
}

export interface ChatPlanUpdatePayload {
  session_id: string;
  conversation_id?: string;
  request_id?: string;
  plan: AgoDeskPlan | null;
}

export type AgentActivityPhase =
  | "queued"
  | "started"
  | "progress"
  | "waiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export type AgentActivityKind =
  | "agent"
  | "tool"
  | "shell"
  | "search"
  | "file_read"
  | "file_edit"
  | "browser"
  | "desktop";

export type AgentActivityRisk = "observe" | "read" | "write" | "execute" | "control";

export interface AgentActivityProgress {
  current?: number;
  total?: number;
  unit?: string;
}

export interface AgentActivityPayload {
  activity_id: string;
  parent_activity_id?: string;
  session_id: string;
  conversation_id: string;
  request_id?: string;
  command_id?: string;
  kind: AgentActivityKind;
  phase: AgentActivityPhase;
  title: string;
  summary?: string;
  risk?: AgentActivityRisk;
  approval_required?: boolean;
  progress?: AgentActivityProgress;
  artifact_ids?: string[];
  started_at?: string;
  finished_at?: string;
  duration_ms?: number;
  error_code?: string;
}

export interface ChatErrorPayload {
  request_id?: string;
  code: string;
  message: string;
}

function readOptionalFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return undefined;
}

export function normalizeAgentMoodMetadata(raw: unknown): AgentMoodMetadata | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const mood = readString(record, "mood");
  const primaryMood = readString(record, "primary_mood", "primaryMood");
  const secondaryMood = readString(record, "secondary_mood", "secondaryMood");
  const description = readString(record, "description");
  const recommendedStyle = readString(
    record,
    "recommended_response_style",
    "recommendedResponseStyle",
  );
  const source = readString(record, "source");
  const timestamp = readString(record, "timestamp");

  if (
    !mood &&
    !primaryMood &&
    !secondaryMood &&
    !description &&
    !recommendedStyle &&
    readOptionalFiniteNumber(record.valence) === undefined &&
    readOptionalFiniteNumber(record.arousal) === undefined &&
    readOptionalFiniteNumber(record.confidence) === undefined
  ) {
    return null;
  }

  return {
    ...record,
    ...(mood ? { mood } : {}),
    ...(primaryMood ? { primary_mood: primaryMood } : {}),
    ...(secondaryMood ? { secondary_mood: secondaryMood } : {}),
    ...(description ? { description } : {}),
    ...(recommendedStyle ? { recommended_response_style: recommendedStyle } : {}),
    ...(source ? { source } : {}),
    ...(timestamp ? { timestamp } : {}),
    ...(readOptionalFiniteNumber(record.valence) !== undefined
      ? { valence: readOptionalFiniteNumber(record.valence) }
      : {}),
    ...(readOptionalFiniteNumber(record.arousal) !== undefined
      ? { arousal: readOptionalFiniteNumber(record.arousal) }
      : {}),
    ...(readOptionalFiniteNumber(record.confidence) !== undefined
      ? { confidence: readOptionalFiniteNumber(record.confidence) }
      : {}),
  };
}

export function normalizeAgoDeskPlan(raw: unknown): AgoDeskPlan | null {
  if (raw === null) {
    return null;
  }
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const title = readString(record, "title");
  const status = readString(record, "status");
  const id = readString(record, "id");
  const currentTask = readString(record, "current_task", "currentTask");
  const progressPct = readOptionalFiniteNumber(record.progress_pct ?? record.progressPct);

  let tasks: AgoDeskPlanTask[] | undefined;
  if (Array.isArray(record.tasks)) {
    tasks = record.tasks
      .filter((task): task is Record<string, unknown> => !!task && typeof task === "object")
      .map((task) => ({
        ...task,
        ...(readString(task, "id") ? { id: readString(task, "id") } : {}),
        ...(readString(task, "title") ? { title: readString(task, "title") } : {}),
        ...(readString(task, "status") ? { status: readString(task, "status") } : {}),
      }));
  }

  let taskCounts: AgoDeskPlanTaskCounts | undefined;
  const countsRaw = record.task_counts ?? record.taskCounts;
  if (countsRaw && typeof countsRaw === "object") {
    const counts = countsRaw as Record<string, unknown>;
    taskCounts = {
      ...counts,
      ...(readOptionalFiniteNumber(counts.total) !== undefined
        ? { total: readOptionalFiniteNumber(counts.total) }
        : {}),
      ...(readOptionalFiniteNumber(counts.pending) !== undefined
        ? { pending: readOptionalFiniteNumber(counts.pending) }
        : {}),
      ...(readOptionalFiniteNumber(counts.in_progress ?? counts.inProgress) !== undefined
        ? {
            in_progress: readOptionalFiniteNumber(counts.in_progress ?? counts.inProgress),
          }
        : {}),
      ...(readOptionalFiniteNumber(counts.completed) !== undefined
        ? { completed: readOptionalFiniteNumber(counts.completed) }
        : {}),
    };
  }

  return {
    ...record,
    ...(id ? { id } : {}),
    ...(title ? { title } : {}),
    ...(status ? { status } : {}),
    ...(currentTask ? { current_task: currentTask } : {}),
    ...(progressPct !== undefined ? { progress_pct: progressPct } : {}),
    ...(tasks ? { tasks } : {}),
    ...(taskCounts ? { task_counts: taskCounts } : {}),
  };
}

export function normalizeChatResponseMetadata(raw: unknown): ChatResponseMetadata | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }

  const record = raw as Record<string, unknown>;
  const source = readString(record, "source");
  const serverPushRaw = record.server_push ?? record.serverPush;
  const agentMoodRaw = record.agent_mood ?? record.agentMood;
  const planRaw = record.plan;

  const agentMood =
    agentMoodRaw === undefined
      ? undefined
      : (normalizeAgentMoodMetadata(agentMoodRaw) ?? undefined);
  const plan = planRaw === undefined ? undefined : normalizeAgoDeskPlan(planRaw);

  const metadata: ChatResponseMetadata = { ...record };
  if (source) {
    metadata.source = source;
  }
  if (typeof serverPushRaw === "boolean") {
    metadata.server_push = serverPushRaw;
  }
  if (agentMood) {
    metadata.agent_mood = agentMood;
  }
  if (planRaw !== undefined) {
    metadata.plan = plan;
  }

  return metadata;
}

export function normalizeChatResponsePayload(payload: unknown): ChatResponsePayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sessionId = record.session_id ?? record.sessionId;
  const requestId = record.request_id ?? record.requestId;
  const text = record.text;

  if (typeof sessionId !== "string" || typeof requestId !== "string" || typeof text !== "string") {
    return null;
  }

  const metadata = normalizeChatResponseMetadata(record.metadata);
  const conversationId = readString(record, "conversation_id", "conversationId");

  return {
    session_id: sessionId,
    request_id: requestId,
    text,
    role: "assistant",
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(metadata ? { metadata } : {}),
  };
}

export function normalizeChatPlanUpdatePayload(payload: unknown): ChatPlanUpdatePayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sessionId = record.session_id ?? record.sessionId;
  if (typeof sessionId !== "string") {
    return null;
  }

  const requestId = readString(record, "request_id", "requestId");
  const planRaw = record.plan;
  if (planRaw !== null && planRaw !== undefined && typeof planRaw !== "object") {
    return null;
  }

  const plan = planRaw === undefined ? null : normalizeAgoDeskPlan(planRaw);
  const conversationId = readString(record, "conversation_id", "conversationId");

  return {
    session_id: sessionId,
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(requestId ? { request_id: requestId } : {}),
    plan,
  };
}

const AGENT_ACTIVITY_PHASES = new Set<AgentActivityPhase>([
  "queued",
  "started",
  "progress",
  "waiting_approval",
  "completed",
  "failed",
  "cancelled",
]);

const AGENT_ACTIVITY_KINDS = new Set<AgentActivityKind>([
  "agent",
  "tool",
  "shell",
  "search",
  "file_read",
  "file_edit",
  "browser",
  "desktop",
]);

const AGENT_ACTIVITY_RISKS = new Set<AgentActivityRisk>([
  "observe",
  "read",
  "write",
  "execute",
  "control",
]);

function normalizeAgentActivityProgress(raw: unknown): AgentActivityProgress | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const current = readOptionalFiniteNumber(record.current);
  const total = readOptionalFiniteNumber(record.total);
  const unit = readString(record, "unit");
  if (current === undefined && total === undefined && !unit) {
    return undefined;
  }
  return {
    ...(current !== undefined ? { current } : {}),
    ...(total !== undefined ? { total } : {}),
    ...(unit ? { unit } : {}),
  };
}

export function normalizeAgentActivityPayload(payload: unknown): AgentActivityPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const activityId = readString(record, "activity_id", "activityId");
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const title = readString(record, "title");
  const kindRaw = readString(record, "kind");
  const phaseRaw = readString(record, "phase");

  if (!activityId || !sessionId || !conversationId || !title || !kindRaw || !phaseRaw) {
    return null;
  }

  const kind = kindRaw as AgentActivityKind;
  const phase = phaseRaw as AgentActivityPhase;
  if (!AGENT_ACTIVITY_KINDS.has(kind) || !AGENT_ACTIVITY_PHASES.has(phase)) {
    return null;
  }

  const parentActivityId = readString(record, "parent_activity_id", "parentActivityId");
  const requestId = readString(record, "request_id", "requestId");
  const commandId = readString(record, "command_id", "commandId");
  const summary = readString(record, "summary");
  const riskRaw = readString(record, "risk");
  const risk =
    riskRaw && AGENT_ACTIVITY_RISKS.has(riskRaw as AgentActivityRisk)
      ? (riskRaw as AgentActivityRisk)
      : undefined;
  const approvalRequired =
    typeof record.approval_required === "boolean"
      ? record.approval_required
      : typeof record.approvalRequired === "boolean"
        ? record.approvalRequired
        : undefined;
  const progress = normalizeAgentActivityProgress(record.progress);
  const artifactIdsRaw = record.artifact_ids ?? record.artifactIds;
  const artifactIds = Array.isArray(artifactIdsRaw)
    ? artifactIdsRaw.filter((id): id is string => typeof id === "string" && id.length > 0)
    : undefined;
  const startedAt = readString(record, "started_at", "startedAt");
  const finishedAt = readString(record, "finished_at", "finishedAt");
  const durationMs = readOptionalFiniteNumber(record.duration_ms ?? record.durationMs);
  const errorCode = readString(record, "error_code", "errorCode");

  return {
    activity_id: activityId,
    session_id: sessionId,
    conversation_id: conversationId,
    kind,
    phase,
    title,
    ...(parentActivityId ? { parent_activity_id: parentActivityId } : {}),
    ...(requestId ? { request_id: requestId } : {}),
    ...(commandId ? { command_id: commandId } : {}),
    ...(summary ? { summary } : {}),
    ...(risk ? { risk } : {}),
    ...(approvalRequired !== undefined ? { approval_required: approvalRequired } : {}),
    ...(progress ? { progress } : {}),
    ...(artifactIds && artifactIds.length > 0 ? { artifact_ids: artifactIds } : {}),
    ...(startedAt ? { started_at: startedAt } : {}),
    ...(finishedAt ? { finished_at: finishedAt } : {}),
    ...(durationMs !== undefined ? { duration_ms: durationMs } : {}),
    ...(errorCode ? { error_code: errorCode } : {}),
  };
}

export function normalizeChatResponseChunkPayload(
  payload: unknown,
): ChatResponseChunkPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sessionId = record.session_id ?? record.sessionId;
  const requestId = record.request_id ?? record.requestId;
  const delta = record.delta;
  const done = record.done;

  if (typeof sessionId !== "string" || typeof requestId !== "string") {
    return null;
  }
  if (typeof delta !== "string") {
    return null;
  }
  if (typeof done !== "boolean") {
    return null;
  }

  const metadata = normalizeChatResponseMetadata(record.metadata);
  const conversationId = readString(record, "conversation_id", "conversationId");

  return {
    session_id: sessionId,
    request_id: requestId,
    delta,
    done,
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(metadata ? { metadata } : {}),
  };
}

function isTransportSessionId(value: string): boolean {
  return value.startsWith("agodesk:");
}

/** Any non-transport session id (incl. UUIDs without sess- prefix). */
function looksLikeConversationId(value: string): boolean {
  return value.length > 0 && !isTransportSessionId(value);
}

/** Unwrap AuraGo ok/data/result envelopes for session payloads. */
export function unwrapNestedWsPayload(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") {
    return payload;
  }
  const record = payload as Record<string, unknown>;
  for (const key of ["data", "result"]) {
    const nested = record[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      return unwrapNestedWsPayload(nested);
    }
  }
  return payload;
}

function normalizeChatSessionSummary(raw: unknown): ChatSessionSummary | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  let id =
    readString(
      record,
      "id",
      "conversation_id",
      "conversationId",
      "chat_session_id",
      "chatSessionId",
    ) ?? undefined;
  if (!id) {
    const sessionIdCandidate = readString(record, "session_id", "sessionId");
    if (sessionIdCandidate && !isTransportSessionId(sessionIdCandidate)) {
      id = sessionIdCandidate;
    }
  }
  const preview = readString(record, "preview") ?? "";
  const createdAt = readString(record, "created_at", "createdAt") ?? "";
  const lastActiveAt = readString(record, "last_active_at", "lastActiveAt") ?? "";
  const messageCount =
    typeof record.message_count === "number"
      ? record.message_count
      : typeof record.messageCount === "number"
        ? record.messageCount
        : 0;
  if (!id) {
    return null;
  }
  return {
    id,
    preview,
    created_at: createdAt,
    last_active_at: lastActiveAt,
    message_count: messageCount,
  };
}

/** Sessions with no messages are hidden from history but may still be active. */
export function isVisibleChatSession(session: ChatSessionSummary): boolean {
  return session.message_count > 0;
}

export function filterVisibleChatSessions(sessions: ChatSessionSummary[]): ChatSessionSummary[] {
  return sessions.filter(isVisibleChatSession);
}

export function normalizeChatSessionsPayload(payload: unknown): ChatSessionsPayload | null {
  const unwrapped = unwrapNestedWsPayload(payload);
  if (!unwrapped || typeof unwrapped !== "object") {
    return null;
  }
  const record = unwrapped as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId") ?? "";
  const sessionsRaw = record.sessions ?? record.items ?? record.conversations;
  const sessions = Array.isArray(sessionsRaw)
    ? sessionsRaw
        .map((entry) => normalizeChatSessionSummary(entry))
        .filter((entry): entry is ChatSessionSummary => entry !== null)
    : [];
  return { session_id: sessionId, sessions };
}

export function extractConversationIdFromPayload(payload: unknown): string | null {
  const unwrapped = unwrapNestedWsPayload(payload);
  if (!unwrapped || typeof unwrapped !== "object") {
    return null;
  }
  const record = unwrapped as Record<string, unknown>;
  let conversationId = readString(
    record,
    "conversation_id",
    "conversationId",
    "chat_session_id",
    "chatSessionId",
    "id",
  );
  const sessionIdField = readString(record, "session_id", "sessionId");
  if (!conversationId && sessionIdField && looksLikeConversationId(sessionIdField)) {
    conversationId = sessionIdField;
  }
  const nestedSession = normalizeChatSessionSummary(record.session);
  if (!conversationId && nestedSession?.id) {
    conversationId = nestedSession.id;
  }
  return conversationId ?? null;
}

export function normalizeLoadedConversationMessage(raw: unknown): LoadedConversationMessage | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const roleRaw = readString(record, "role");
  const content = readString(record, "content") ?? readString(record, "text") ?? "";
  const attachmentsRaw = record.attachments;
  const attachments = Array.isArray(attachmentsRaw)
    ? attachmentsRaw
        .map((entry) => normalizeChatAttachmentItem(entry))
        .filter((entry): entry is ChatAttachmentItem => entry !== null)
    : undefined;
  if (!roleRaw) {
    return null;
  }
  if (roleRaw !== "user" && roleRaw !== "assistant" && roleRaw !== "system") {
    return null;
  }
  if (!content.trim() && (!attachments || attachments.length === 0)) {
    return null;
  }
  const timestamp = readString(record, "timestamp");
  return {
    role: roleRaw,
    content,
    ...(timestamp ? { timestamp } : {}),
    ...(attachments?.length ? { attachments } : {}),
  };
}

export function normalizeChatSessionPayload(payload: unknown): ChatSessionPayload | null {
  const unwrapped = unwrapNestedWsPayload(payload);
  if (!unwrapped || typeof unwrapped !== "object") {
    return null;
  }
  const record = unwrapped as Record<string, unknown>;
  let transportSessionId = readString(record, "session_id", "sessionId");
  let conversationId = readString(
    record,
    "conversation_id",
    "conversationId",
    "chat_session_id",
    "chatSessionId",
    "id",
  );

  if (!conversationId && transportSessionId && looksLikeConversationId(transportSessionId)) {
    conversationId = transportSessionId;
    transportSessionId = undefined;
  }

  const messagesRaw = record.messages;
  const messages = Array.isArray(messagesRaw)
    ? messagesRaw
        .map((entry) => normalizeLoadedConversationMessage(entry))
        .filter((entry): entry is LoadedConversationMessage => entry !== null)
    : undefined;

  let session = normalizeChatSessionSummary(record.session);
  if (!conversationId && session?.id) {
    conversationId = session.id;
  }
  if (!conversationId) {
    conversationId = extractConversationIdFromPayload(record) ?? undefined;
  }
  if (!conversationId) {
    return null;
  }

  if (!session) {
    session = {
      id: conversationId,
      preview: readString(record, "preview") ?? "",
      created_at: readString(record, "created_at", "createdAt") ?? "",
      last_active_at: readString(record, "last_active_at", "lastActiveAt") ?? "",
      message_count: messages?.length ?? 0,
    };
  } else if (session.message_count <= 0 && messages && messages.length > 0) {
    session = { ...session, message_count: messages.length };
  }
  if (session.id !== conversationId) {
    session = { ...session, id: conversationId };
  }

  return {
    session_id: transportSessionId ?? "",
    conversation_id: conversationId,
    session,
    ...(messages ? { messages } : {}),
  };
}

export function normalizeChatCancelledPayload(payload: unknown): ChatCancelledPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const requestId = readString(record, "request_id", "requestId");
  const status = readString(record, "status") ?? "cancelled";
  if (!sessionId || !conversationId || !requestId) {
    return null;
  }
  return {
    session_id: sessionId,
    conversation_id: conversationId,
    request_id: requestId,
    status,
  };
}

export function normalizeChatAudioPayload(payload: unknown): ChatAudioPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const requestId = readString(record, "request_id", "requestId");
  const path = readMediaRef(record, "path", "url");
  if (!requestId || !path) {
    return null;
  }
  const title = readString(record, "title");
  const mimeType = readString(record, "mime_type", "mimeType");
  const filename = readString(record, "filename");
  return {
    session_id: sessionId ?? "",
    conversation_id: conversationId ?? "",
    request_id: requestId,
    path,
    ...(title ? { title } : {}),
    ...(mimeType ? { mime_type: mimeType } : {}),
    ...(filename ? { filename } : {}),
  };
}

function looksLikeUrlOrWebPath(value: string): boolean {
  return value.startsWith("/") || /^https?:\/\//i.test(value);
}

function stripTrailingMediaPathJunk(path: string): string {
  return path.replace(/[&?#`'"\s]+$/g, "");
}

/**
 * Repariert beschädigte Media-Referenzen vom Server: literale JSON-Escapes
 * (`\u0026`, auch bereits URL-kodiert als `%5Cu0026`), HTML-Entities (`&amp;`)
 * sowie Streu-`&`/`?` zwischen Pfad und Query (`file.mp3&?agodesk_exp=…`).
 * Nicht-URL-Werte (z. B. Agent-Dateipfade mit Backslashes) bleiben unverändert.
 */
export function sanitizeServerMediaRef(value: string): string {
  let ref = value.trim();
  if (!ref || !looksLikeUrlOrWebPath(ref)) {
    return ref;
  }

  ref = ref
    .replace(/%5Cu([0-9a-fA-F]{4})/gi, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/\\u([0-9a-fA-F]{4})/g, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/&amp;/gi, "&")
    .replace(/%60/gi, "`")
    .replace(/%26/gi, "&")
    .replace(/%3F/gi, "?");

  const queryIndex = ref.indexOf("?");
  if (queryIndex === -1) {
    return stripTrailingMediaPathJunk(ref);
  }

  const pathPart = stripTrailingMediaPathJunk(ref.slice(0, queryIndex));
  const queryPart = ref
    .slice(queryIndex + 1)
    .split("&")
    .filter((pair) => pair.trim().length > 0)
    .join("&");

  return queryPart ? `${pathPart}?${queryPart}` : pathPart;
}

function readMediaRef(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  const value = readString(record, ...keys);
  if (value === undefined) {
    return undefined;
  }
  const sanitized = sanitizeServerMediaRef(value);
  return sanitized.length > 0 ? sanitized : undefined;
}

function readAgodeskMediaLocation(record: Record<string, unknown>): {
  path?: string;
  agentPath?: string;
  storageFilename?: string;
} {
  const metadata =
    record.metadata && typeof record.metadata === "object"
      ? (record.metadata as Record<string, unknown>)
      : undefined;

  const agentPath =
    readString(record, "agent_path", "agentPath") ??
    (metadata ? readString(metadata, "agent_path", "agentPath") : undefined);
  const path =
    readMediaRef(record, "path", "web_path", "webPath", "media_path", "mediaPath") ??
    agentPath ??
    (metadata ? readMediaRef(metadata, "path", "media_path", "mediaPath") : undefined);
  const storageFilename =
    readString(record, "storage_filename", "storageFilename") ??
    (metadata ? readString(metadata, "storage_filename", "storageFilename") : undefined);

  return {
    ...(path ? { path } : {}),
    ...(agentPath ? { agentPath } : {}),
    ...(storageFilename ? { storageFilename } : {}),
  };
}

function normalizeChatMediaKind(value: unknown): ChatMediaKind | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  return value.trim() as ChatMediaKind;
}

function normalizeArtifactActionKind(value: unknown): ArtifactActionKind | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (
    normalized === "open" ||
    normalized === "open_folder" ||
    normalized === "copy" ||
    normalized === "save"
  ) {
    return normalized;
  }
  return null;
}

function normalizeArtifactActions(raw: unknown): ArtifactAction[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }

  const actions: ArtifactAction[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const kind = normalizeArtifactActionKind(record.kind ?? record.action);
    if (!kind) {
      continue;
    }
    const label = readString(record, "label");
    const target = readString(record, "target", "path", "url");
    actions.push({
      kind,
      ...(label ? { label } : {}),
      ...(target ? { target } : {}),
    });
  }

  return actions.length > 0 ? actions : undefined;
}

function normalizeChatMediaItem(
  raw: unknown,
  fallbackConversationId: string,
  fallbackRequestId?: string,
  fallbackId?: string,
  fallbackTimestamp?: string,
): ChatMediaItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const kind = normalizeChatMediaKind(record.kind ?? record.type);
  if (!kind) {
    return null;
  }
  const id = readString(record, "id") ?? fallbackId ?? crypto.randomUUID();
  const conversationId =
    readString(record, "conversation_id", "conversationId") ?? fallbackConversationId;
  const requestId = readString(record, "request_id", "requestId") ?? fallbackRequestId;
  const attachmentId = readString(record, "attachment_id", "attachmentId");
  const artifactId = readString(record, "artifact_id", "artifactId");
  const mediaLocation = readAgodeskMediaLocation(record);
  const previewUrl = readMediaRef(record, "preview_url", "previewUrl");
  const preview = readString(record, "preview");
  const content = readString(record, "content");
  const contentRef = readString(record, "content_ref", "contentRef");
  const url = readMediaRef(record, "url");
  const embedUrl = readString(record, "embed_url", "embedUrl");
  const title = readString(record, "title");
  const caption = readString(record, "caption");
  const filename = readString(record, "filename");
  const description = readString(record, "description");
  const mimeType = readString(record, "mime_type", "mimeType");
  const timestamp = readString(record, "timestamp") ?? fallbackTimestamp;
  const sourceActivityId = readString(record, "source_activity_id", "sourceActivityId");
  const actions = normalizeArtifactActions(record.actions);

  return {
    id,
    conversation_id: conversationId,
    kind,
    ...(requestId ? { request_id: requestId } : {}),
    ...(attachmentId ? { attachment_id: attachmentId } : {}),
    ...(artifactId ? { artifact_id: artifactId } : {}),
    ...(mediaLocation.path ? { path: mediaLocation.path } : {}),
    ...(mediaLocation.agentPath ? { agent_path: mediaLocation.agentPath } : {}),
    ...(mediaLocation.storageFilename ? { storage_filename: mediaLocation.storageFilename } : {}),
    ...(previewUrl ? { preview_url: previewUrl } : {}),
    ...(preview ? { preview } : {}),
    ...(content ? { content } : {}),
    ...(contentRef ? { content_ref: contentRef } : {}),
    ...(url ? { url } : {}),
    ...(embedUrl ? { embed_url: embedUrl } : {}),
    ...(title ? { title } : {}),
    ...(caption ? { caption } : {}),
    ...(filename ? { filename } : {}),
    ...(description ? { description } : {}),
    ...(mimeType ? { mime_type: mimeType } : {}),
    ...(timestamp ? { timestamp } : {}),
    ...(sourceActivityId ? { source_activity_id: sourceActivityId } : {}),
    ...(actions ? { actions } : {}),
  };
}

export function normalizeChatMediaPayload(
  payload: unknown,
  envelopeId?: string,
  envelopeTimestamp?: string,
): ChatMediaPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const requestId = readString(record, "request_id", "requestId");
  if (!conversationId) {
    return null;
  }

  const nestedItem = record.item ?? record.media ?? record.artifact;
  if (nestedItem) {
    const item = normalizeChatMediaItem(
      nestedItem,
      conversationId,
      requestId,
      envelopeId,
      envelopeTimestamp,
    );
    if (!item) {
      return null;
    }
    return {
      session_id: sessionId ?? "",
      conversation_id: conversationId,
      ...(requestId ? { request_id: requestId } : {}),
      item,
    };
  }

  const flatItem = normalizeChatMediaItem(
    record,
    conversationId,
    requestId,
    envelopeId,
    envelopeTimestamp,
  );
  if (!flatItem || !flatItem.kind) {
    return null;
  }
  return {
    session_id: sessionId ?? "",
    conversation_id: conversationId,
    ...(requestId ? { request_id: requestId } : {}),
    item: flatItem,
  };
}

export function inferAttachmentKindFromMime(mimeType: string): ChatMediaKind {
  const mime = mimeType.trim().toLowerCase();
  if (mime.startsWith("image/")) {
    return "image";
  }
  if (mime.startsWith("audio/")) {
    return "audio";
  }
  if (mime.startsWith("video/")) {
    return "video";
  }
  return "document";
}

export function normalizeChatAttachmentLimits(raw: unknown): ChatAttachmentLimits | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const maxFileBytes = readOptionalFiniteNumber(record.max_file_bytes ?? record.maxFileBytes);
  const maxFiles = readOptionalFiniteNumber(
    record.max_files_per_message ?? record.maxFilesPerMessage,
  );
  const maxTotalBytes = readOptionalFiniteNumber(
    record.max_total_bytes_per_message ?? record.maxTotalBytesPerMessage,
  );
  const prefixesRaw = record.allowed_mime_prefixes ?? record.allowedMimePrefixes;
  const allowedMimePrefixes = Array.isArray(prefixesRaw)
    ? prefixesRaw.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
    : [];
  if (
    maxFileBytes === undefined ||
    maxFiles === undefined ||
    maxTotalBytes === undefined ||
    allowedMimePrefixes.length === 0
  ) {
    return null;
  }
  return {
    max_file_bytes: maxFileBytes,
    max_files_per_message: maxFiles,
    max_total_bytes_per_message: maxTotalBytes,
    allowed_mime_prefixes: allowedMimePrefixes,
  };
}

export function normalizeKnowledgeArchiveLimits(raw: unknown): KnowledgeArchiveLimits | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const maxFileBytes = readOptionalFiniteNumber(record.max_file_bytes ?? record.maxFileBytes);
  const maxFiles = readOptionalFiniteNumber(record.max_files_per_batch ?? record.maxFilesPerBatch);
  const prefixesRaw = record.allowed_mime_prefixes ?? record.allowedMimePrefixes;
  const allowedMimePrefixes = Array.isArray(prefixesRaw)
    ? prefixesRaw.filter((entry): entry is string => typeof entry === "string" && entry.length > 0)
    : [];
  if (maxFileBytes === undefined || maxFiles === undefined || allowedMimePrefixes.length === 0) {
    return null;
  }
  return {
    max_file_bytes: maxFileBytes,
    max_files_per_batch: maxFiles,
    allowed_mime_prefixes: allowedMimePrefixes,
  };
}

export function normalizeKnowledgeArchivePreparedPayload(
  payload: unknown,
): KnowledgeArchivePreparedPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const prepareId = readString(record, "prepare_id", "prepareId");
  const documentsRaw = record.documents;
  if (!sessionId || !prepareId || !Array.isArray(documentsRaw)) {
    return null;
  }
  const documents = documentsRaw
    .map((entry): KnowledgeArchivePreparedDocument | null => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const item = entry as Record<string, unknown>;
      const documentId = readString(item, "document_id", "documentId");
      const filename = readString(item, "filename") ?? "";
      const uploadUrl = readString(item, "upload_url", "uploadUrl");
      const uploadMethod = readString(item, "upload_method", "uploadMethod") ?? "POST";
      const uploadField = readString(item, "upload_field", "uploadField") ?? "file";
      const expiresAt = readString(item, "expires_at", "expiresAt") ?? "";
      const maxBytes = readOptionalFiniteNumber(item.max_bytes ?? item.maxBytes);
      if (
        !documentId ||
        !uploadUrl ||
        uploadMethod !== "POST" ||
        !uploadField ||
        maxBytes === undefined
      ) {
        return null;
      }
      return {
        document_id: documentId,
        filename,
        upload_url: uploadUrl,
        upload_method: "POST",
        upload_field: uploadField,
        expires_at: expiresAt,
        max_bytes: maxBytes,
      };
    })
    .filter((entry): entry is KnowledgeArchivePreparedDocument => entry !== null);
  if (!documents.length) {
    return null;
  }
  return {
    session_id: sessionId,
    prepare_id: prepareId,
    documents,
  };
}

export function normalizeKnowledgeArchiveStatusPayload(
  payload: unknown,
): KnowledgeArchiveStatusPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const documentId = readString(record, "document_id", "documentId");
  const stateRaw = readString(record, "state");
  const validStates: KnowledgeArchiveState[] = ["uploading", "processing", "ready", "failed"];
  const state = validStates.find((candidate) => candidate === stateRaw);
  if (!sessionId || !documentId || !state) {
    return null;
  }
  const error = readString(record, "error", "error_message", "errorMessage");
  const title = readString(record, "title");
  const chunkCount = readOptionalFiniteNumber(record.chunk_count ?? record.chunkCount);
  return {
    session_id: sessionId,
    document_id: documentId,
    state,
    ...(error ? { error } : {}),
    ...(chunkCount !== undefined ? { chunk_count: chunkCount } : {}),
    ...(title ? { title } : {}),
  };
}

export function normalizeVaultSecretPromptPayload(
  payload: unknown,
): VaultSecretPromptPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const requestId = readString(record, "request_id", "requestId");
  const vaultKey = readString(record, "vault_key", "vaultKey");
  if (!sessionId || !requestId || !vaultKey) {
    return null;
  }
  const promptRaw = readString(record, "prompt") ?? "";
  const prompt = promptRaw.slice(0, VAULT_SECRET_PROMPT_MAX_CHARS);
  return {
    session_id: sessionId,
    request_id: requestId,
    prompt,
    vault_key: vaultKey,
  };
}

export function normalizeVaultSecretAckPayload(payload: unknown): VaultSecretAckPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const requestId = readString(record, "request_id", "requestId");
  const statusRaw = readString(record, "status");
  const validStatuses: VaultSecretAckStatus[] = ["stored", "cancelled", "error"];
  const status = validStatuses.find((candidate) => candidate === statusRaw);
  if (!sessionId || !requestId || !status) {
    return null;
  }
  const vaultKey = readString(record, "vault_key", "vaultKey");
  const errorCode = readString(record, "error_code", "errorCode");
  return {
    session_id: sessionId,
    request_id: requestId,
    status,
    ...(vaultKey ? { vault_key: vaultKey } : {}),
    ...(errorCode ? { error_code: errorCode } : {}),
  };
}

export function normalizeChatAttachmentItem(raw: unknown): ChatAttachmentItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const attachmentId = readString(record, "attachment_id", "attachmentId", "id");
  const filename = readString(record, "filename");
  const mimeType = readString(record, "mime_type", "mimeType");
  if (!attachmentId || !filename || !mimeType) {
    return null;
  }
  const sizeBytes = readOptionalFiniteNumber(record.size_bytes ?? record.sizeBytes);
  const mediaLocation = readAgodeskMediaLocation(record);
  const path = mediaLocation.path;
  const kindRaw = readString(record, "kind");
  const kind = kindRaw ? normalizeChatMediaKind(kindRaw) : inferAttachmentKindFromMime(mimeType);
  return {
    attachment_id: attachmentId,
    filename,
    mime_type: mimeType,
    ...(sizeBytes !== undefined ? { size_bytes: sizeBytes } : {}),
    ...(path ? { path } : {}),
    ...(mediaLocation.storageFilename ? { storage_filename: mediaLocation.storageFilename } : {}),
    ...(kind ? { kind } : {}),
  };
}

export function normalizeChatAttachmentPreparedPayload(
  payload: unknown,
): ChatAttachmentPreparedPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const prepareId = readString(record, "prepare_id", "prepareId");
  const attachmentId = readString(record, "attachment_id", "attachmentId");
  const uploadUrl = readString(record, "upload_url", "uploadUrl");
  const uploadMethod = readString(record, "upload_method", "uploadMethod") ?? "POST";
  const uploadField = readString(record, "upload_field", "uploadField") ?? "file";
  const expiresAt = readString(record, "expires_at", "expiresAt");
  const maxBytes = readOptionalFiniteNumber(record.max_bytes ?? record.maxBytes);
  if (
    !sessionId ||
    !conversationId ||
    !prepareId ||
    !attachmentId ||
    !uploadUrl ||
    uploadMethod !== "POST" ||
    !uploadField ||
    !expiresAt ||
    maxBytes === undefined
  ) {
    return null;
  }
  return {
    session_id: sessionId,
    conversation_id: conversationId,
    prepare_id: prepareId,
    attachment_id: attachmentId,
    upload_url: uploadUrl,
    upload_method: "POST",
    upload_field: uploadField,
    expires_at: expiresAt,
    max_bytes: maxBytes,
  };
}

export function normalizeChatAttachmentAcceptedPayload(
  payload: unknown,
): ChatAttachmentAcceptedPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const conversationId = readString(record, "conversation_id", "conversationId");
  const requestId = readString(record, "request_id", "requestId");
  const attachmentsRaw = record.attachments;
  if (!sessionId || !conversationId || !requestId || !Array.isArray(attachmentsRaw)) {
    return null;
  }

  const attachments = attachmentsRaw
    .map((entry): ChatAttachmentAcceptedPayload["attachments"][number] | null => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const item = entry as Record<string, unknown>;
      const attachmentId = readString(item, "attachment_id", "attachmentId");
      const status = readString(item, "status") ?? "accepted";
      if (!attachmentId) {
        return null;
      }
      const kindRaw = readString(item, "kind");
      const mediaLocation = readAgodeskMediaLocation(item);
      const path = mediaLocation.path;
      return {
        attachment_id: attachmentId,
        status,
        ...(kindRaw ? { kind: kindRaw as ChatMediaKind } : {}),
        ...(path ? { path } : {}),
        ...(mediaLocation.agentPath ? { agent_path: mediaLocation.agentPath } : {}),
        ...(mediaLocation.storageFilename
          ? { metadata: { storage_filename: mediaLocation.storageFilename } }
          : {}),
      };
    })
    .filter(
      (entry): entry is ChatAttachmentAcceptedPayload["attachments"][number] => entry !== null,
    );

  if (!attachments.length) {
    return null;
  }

  return {
    session_id: sessionId,
    conversation_id: conversationId,
    request_id: requestId,
    attachments,
  };
}

function normalizeWebhostIntegration(raw: unknown): WebhostIntegration | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const id = readString(record, "id");
  const name = readString(record, "name");
  const url = readString(record, "url");
  const status = readString(record, "status") ?? "stopped";
  if (!id || !name || !url) {
    return null;
  }
  const description = readString(record, "description");
  const icon = readString(record, "icon", "icon_url", "iconUrl");
  return {
    id,
    name,
    status,
    url,
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
  };
}

export function normalizeIntegrationsWebhostsPayload(
  payload: unknown,
): IntegrationsWebhostsPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const rawWebhosts = record.webhosts ?? record.items ?? record.integrations;
  if (!sessionId || !Array.isArray(rawWebhosts)) {
    return null;
  }
  const webhosts = rawWebhosts
    .map((entry) => normalizeWebhostIntegration(entry))
    .filter((entry): entry is WebhostIntegration => entry !== null);
  return { session_id: sessionId, webhosts };
}

function normalizeSystemWarning(raw: unknown): SystemWarning | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const id = readString(record, "id");
  const title = readString(record, "title");
  if (!id || !title) {
    return null;
  }
  const severity = readString(record, "severity") ?? "info";
  const description = readString(record, "description");
  const category = readString(record, "category");
  const timestamp = readString(record, "timestamp", "created_at", "createdAt");
  const acknowledgedRaw = record.acknowledged ?? record.is_acknowledged ?? record.isAcknowledged;
  const acknowledged = typeof acknowledgedRaw === "boolean" ? acknowledgedRaw : false;
  return {
    id,
    severity,
    title,
    acknowledged,
    ...(description ? { description } : {}),
    ...(category ? { category } : {}),
    ...(timestamp ? { timestamp } : {}),
  };
}

export function normalizeSystemWarningsPayload(payload: unknown): SystemWarningsPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  const rawWarnings = record.warnings ?? record.items;
  if (!sessionId || !Array.isArray(rawWarnings)) {
    return null;
  }
  const warnings = rawWarnings
    .map((entry) => normalizeSystemWarning(entry))
    .filter((entry): entry is SystemWarning => entry !== null);
  const totalRaw = record.total;
  const unackRaw =
    record.unacknowledged ?? record.unacknowledged_count ?? record.unacknowledgedCount;
  const total = typeof totalRaw === "number" ? totalRaw : warnings.length;
  const unacknowledged =
    typeof unackRaw === "number"
      ? unackRaw
      : warnings.filter((warning) => !warning.acknowledged).length;
  return { session_id: sessionId, warnings, total, unacknowledged };
}

export function normalizeChatVoiceOutputStatusPayload(
  payload: unknown,
): ChatVoiceOutputStatusPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const sessionId = readString(record, "session_id", "sessionId");
  if (!sessionId) {
    return null;
  }
  const conversationId = readString(record, "conversation_id", "conversationId");
  const speakerModeRaw = record.speaker_mode ?? record.speakerMode;
  if (typeof speakerModeRaw !== "boolean") {
    return null;
  }
  const modeRaw = readString(record, "mode");
  const mode: ChatVoiceOutputProtocolMode =
    modeRaw === "on" || modeRaw === "off" ? modeRaw : speakerModeRaw ? "on" : "off";
  const reason = readString(record, "reason");
  const status = readString(record, "status");
  return {
    session_id: sessionId,
    ...(conversationId ? { conversation_id: conversationId } : {}),
    speaker_mode: speakerModeRaw,
    mode,
    ...(reason ? { reason } : {}),
    ...(status ? { status } : {}),
  };
}

export interface DisplayInfo {
  id: string;
  index: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  primary: boolean;
  scale_factor: number;
}

export interface WindowInfo {
  id: string;
  title: string;
  class_name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  visible: boolean;
  display_id: string;
  display_name: string;
  monitor_index: number;
}

export interface CaptureScreenshotParams {
  display_id?: string;
  window_id?: string;
  format?: "png" | "jpeg";
  quality?: number;
}

export interface CaptureScreenshotResult {
  source: "display" | "window" | string;
  display_id?: string;
  window_id?: string;
  format: string;
  width: number;
  height: number;
  scale_factor: number;
  mime: string;
  data_base64: string;
}

export interface ControlPermissionStatus {
  screen_capture: boolean;
  input_injection: boolean;
  approved_session: boolean;
  ui_automation?: boolean;
  browser_automation?: boolean;
}

export interface HostInfo {
  hostname: string;
  platform: string;
  arch: string;
}

export interface ActiveWindowInfo {
  id: string;
  title: string;
  process_name: string;
  process_path: string;
  x: number;
  y: number;
  width: number;
  height: number;
  display_id: string;
}

export interface UiBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UiNode {
  id: string;
  role: string;
  name?: string;
  automation_id?: string;
  bounds: UiBounds;
  interactive: boolean;
  enabled: boolean;
  visible: boolean;
  children?: UiNode[];
}

export interface UiTreeResult {
  window_id: string;
  root: UiNode;
  truncated: boolean;
  element_count: number;
}

export interface UiActionParams {
  action: "click" | "invoke" | "focus" | "set_value" | string;
  element_id: string;
  value?: string;
  window_id?: string;
}

export interface BrowserConnectParams {
  endpoint?: string;
  port?: number;
  auto_launch?: boolean;
  url?: string;
}

export interface BrowserSnapshotResult {
  url: string;
  title: string;
  text: string;
  html?: string;
  truncated?: boolean;
  screenshot_base64?: string;
  screenshot_mime?: string;
  screenshot_width?: number;
  screenshot_height?: number;
  tab_id?: string;
}

export interface BrowserSnapshotParams {
  selector?: string;
  include_html?: boolean;
  include_screenshot?: boolean;
  screenshot_format?: "jpeg" | "png" | "webp";
  quality?: number;
  full_page?: boolean;
  tab_id?: string;
}

export interface BrowserTabInfo {
  id: string;
  url: string;
  title: string;
  active: boolean;
}

export interface BrowserTabListResult {
  tabs: BrowserTabInfo[];
  active_tab_id: string;
}

export interface BrowserActionParams {
  action: string;
  selector?: string;
  tab_id?: string;
  value?: string;
}

export type DesktopInputKind =
  | "mouse_move"
  | "mouse_click"
  | "mouse_scroll"
  | "mouse_drag"
  | "key_down"
  | "key_up"
  | "key_combo"
  | "text";

export interface DesktopInputEvent {
  kind: DesktopInputKind | string;
  payload?: Record<string, unknown>;
}

export interface DesktopScreenshotParams {
  display_id?: string;
  window_id?: string;
  format?: "png" | "jpeg";
  quality?: number;
}

export interface DesktopStreamStartParams extends DesktopScreenshotParams {
  fps?: number;
}

export interface DesktopStreamStopParams {
  stream_id?: string;
}

export interface DesktopStreamStartResult {
  stream_id: string;
  active: true;
  fps: number;
  format: "jpeg" | "png";
  display_id?: string;
  window_id?: string;
}

export interface DesktopStreamStopResult {
  stream_id: string;
  active: false;
  frames_sent: number;
}

export interface DesktopStreamFramePayload {
  stream_id: string;
  sequence: number;
  timestamp: string;
  session_id?: string;
  device_id?: string;
  frame: {
    source: string;
    display_id: string | null;
    window_id: string | null;
    format: string;
    width: number;
    height: number;
    scale_factor: number;
    mime: string;
    data_base64: string;
  };
}

export interface DesktopInputParams {
  kind: DesktopInputKind | string;
  x?: number;
  y?: number;
  from_x?: number;
  from_y?: number;
  to_x?: number;
  to_y?: number;
  delta?: number;
  direction?: "up" | "down" | "left" | "right";
  keys?: string[];
  button?: "left" | "right" | "middle";
  action?: "down" | "up" | "click";
  key?: string;
  code?: number;
  text?: string;
  absolute?: boolean;
}

export type DesktopOperation =
  | "desktop_screenshot"
  | "desktop_stream_start"
  | "desktop_stream_stop"
  | "desktop_permission_request"
  | "desktop_input"
  | "desktop_list_displays"
  | "desktop_list_windows"
  | "desktop_active_window"
  | "desktop_host_info"
  | "desktop_ui_tree"
  | "desktop_ui_action"
  | "desktop_agent_observe"
  | "desktop_agent_act"
  | "desktop_browser_connect"
  | "desktop_browser_list_tabs"
  | "desktop_browser_snapshot"
  | "desktop_browser_action"
  | "desktop_browser_disconnect"
  | "file_list"
  | "file_read"
  | "file_write"
  | "file_patch"
  | "file_search"
  | "shell_exec"
  | "shell_session_start"
  | "shell_session_read"
  | "shell_session_input"
  | "shell_session_stop"
  | "shell_session_list";

export const FILE_OPERATIONS = [
  "file_list",
  "file_read",
  "file_write",
  "file_patch",
  "file_search",
] as const;

export const SHELL_OPERATIONS = [
  "shell_exec",
  "shell_session_start",
  "shell_session_read",
  "shell_session_input",
  "shell_session_stop",
  "shell_session_list",
] as const;

export type ShellOperation = (typeof SHELL_OPERATIONS)[number];

export type FileOperation = (typeof FILE_OPERATIONS)[number];

export const DESKTOP_V1_OPERATIONS: DesktopOperation[] = [
  "desktop_screenshot",
  "desktop_stream_start",
  "desktop_stream_stop",
  "desktop_permission_request",
  "desktop_input",
  "desktop_list_displays",
  "desktop_list_windows",
  "desktop_active_window",
  "desktop_host_info",
  "desktop_ui_tree",
  "desktop_ui_action",
  "desktop_agent_observe",
  "desktop_agent_act",
  "desktop_browser_connect",
  "desktop_browser_list_tabs",
  "desktop_browser_snapshot",
  "desktop_browser_action",
  "desktop_browser_disconnect",
];

export const DESKTOP_DISCOVERY_OPERATIONS = [
  "desktop_list_displays",
  "desktop_list_windows",
  "desktop_active_window",
  "desktop_host_info",
] as const;

export const DESKTOP_UI_OPERATIONS = ["desktop_ui_tree", "desktop_ui_action"] as const;

export const DESKTOP_BROWSER_OPERATIONS = [
  "desktop_browser_connect",
  "desktop_browser_list_tabs",
  "desktop_browser_snapshot",
  "desktop_browser_action",
  "desktop_browser_disconnect",
] as const;

export const DESKTOP_INPUT_OPERATIONS = [
  "desktop_input",
  "desktop_ui_action",
  "desktop_agent_act",
  "desktop_browser_action",
] as const;

export const DESKTOP_AGENT_OBSERVE_COMMANDS = [
  "status",
  "snapshot",
  "find",
  "get",
  "is",
  "list-apps",
  "list-windows",
  "list-displays",
  "list-surfaces",
] as const;

export type DesktopAgentObserveCommand = (typeof DESKTOP_AGENT_OBSERVE_COMMANDS)[number];

export interface DesktopAgentObserveParams {
  command: DesktopAgentObserveCommand;
  app?: string;
  window_id?: string;
  root?: string;
  surface?: string;
  interactive?: boolean;
  skeleton?: boolean;
  compact?: boolean;
  timeout_ms?: number;
  role?: string;
  name?: string;
  ref?: string;
}

export const DESKTOP_AGENT_ACT_COMMANDS = [
  "click",
  "double-click",
  "triple-click",
  "right-click",
  "type",
  "set-value",
  "clear",
  "focus",
  "select",
  "toggle",
  "check",
  "uncheck",
  "expand",
  "collapse",
  "scroll",
  "scroll-to",
  "press",
  "hover",
  "drag",
  "launch",
  "close-app",
  "focus-window",
  "resize-window",
  "move-window",
  "minimize",
  "maximize",
  "restore",
] as const;

export type DesktopAgentActCommand = (typeof DESKTOP_AGENT_ACT_COMMANDS)[number];

export interface DesktopAgentActParams {
  command: DesktopAgentActCommand;
  ref?: string;
  text?: string;
  value?: string;
  app?: string;
  window_id?: string;
  headed?: boolean;
  key?: string;
  path?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  timeout_ms?: number;
}

const BROWSER_PASSIVE_ACTIONS = new Set([
  "select_tab",
  "close_tab",
  "wait_for_selector",
  "wait_for_navigation",
]);

export function isBrowserTabAction(params?: unknown): boolean {
  if (!params || typeof params !== "object") {
    return false;
  }
  const record = params as Record<string, unknown>;
  const action = record.action;
  if (typeof action !== "string") {
    return false;
  }
  const normalizedAction = action.toLowerCase();
  if (normalizedAction === "new_tab") {
    const target = browserNewTabTarget(record);
    return !target || target.toLowerCase() === "about:blank";
  }
  return BROWSER_PASSIVE_ACTIONS.has(normalizedAction);
}

function browserNewTabTarget(params: Record<string, unknown>): string | null {
  const value = typeof params.value === "string" ? params.value.trim() : "";
  if (value) {
    return value;
  }
  const selector = typeof params.selector === "string" ? params.selector.trim() : "";
  return selector || null;
}

export const DESKTOP_STREAM_OPERATIONS: DesktopOperation[] = [
  "desktop_stream_start",
  "desktop_stream_stop",
];

export type DesktopErrorCode =
  | "SESSION_NOT_ACCEPTED"
  | "DESKTOP_SESSION_NOT_APPROVED"
  | "DESKTOP_INPUT_NOT_APPROVED"
  | "DESKTOP_INPUT_DENIED"
  | "DESKTOP_CAPTURE_NOT_APPROVED"
  | "DESKTOP_STREAM_UNSUPPORTED"
  | "DESKTOP_STREAM_NOT_ACTIVE"
  | "DESKTOP_OPERATION_UNSUPPORTED"
  | "DESKTOP_COMMAND_INVALID"
  | "DESKTOP_CONTROL_DISABLED"
  | "FILE_ACCESS_DISABLED"
  | "FILE_ACCESS_DENIED"
  | "FILE_ROOT_UNKNOWN"
  | "FILE_PATH_DENIED"
  | "FILE_NOT_FOUND"
  | "FILE_NOT_TEXT"
  | "FILE_SEARCH_INDEX_TIMEOUT"
  | "FILE_TOO_LARGE"
  | "FILE_WRITE_DENIED"
  | "FILE_HASH_MISMATCH"
  | "FILE_CONFLICT"
  | "FILE_PATCH_MISMATCH"
  | "FILE_COMMAND_INVALID"
  | "DESKTOP_UI_UNAVAILABLE"
  | "DESKTOP_ELEMENT_NOT_FOUND"
  | "DESKTOP_ACCESSIBILITY_DENIED"
  | "DESKTOP_AGENT_UNAVAILABLE"
  | "DESKTOP_AGENT_BAD_RESPONSE"
  | "DESKTOP_AGENT_OUTPUT_TOO_LARGE"
  | "DESKTOP_AGENT_TIMEOUT"
  | "DESKTOP_AGENT_HEADED_REQUIRED"
  | "DESKTOP_AGENT_POLICY_DENIED"
  | "DESKTOP_AGENT_STALE_REF"
  | "DESKTOP_AGENT_FAILED"
  | "DESKTOP_BROWSER_UNAVAILABLE"
  | "SHELL_ACCESS_DISABLED"
  | "SHELL_ACCESS_DENIED"
  | "SHELL_APPROVAL_REQUIRED"
  | "SHELL_APPROVAL_DENIED"
  | "SHELL_COMMAND_REJECTED"
  | "SHELL_TIMEOUT"
  | "SHELL_OUTPUT_TOO_LARGE"
  | "SHELL_SPAWN_FAILED";

export interface FilePatchHunk {
  old_text: string;
  new_text: string;
  expected_occurrences?: number;
}

export interface FileCommandParams {
  root_id?: string;
  path: string;
  recursive?: boolean;
  encoding?: "utf-8" | "base64" | "auto";
  content?: string;
  expected_hash?: string;
  expected_sha256?: string;
  create_only?: boolean;
  dry_run?: boolean;
  patches?: FilePatchHunk[];
  operation?: string;
  pattern?: string;
  glob?: string;
  output_mode?: string;
}

export interface DesktopCommandPayload {
  command_id: string;
  operation: DesktopOperation;
  params?:
    | DesktopScreenshotParams
    | DesktopStreamStartParams
    | DesktopStreamStopParams
    | DesktopInputParams
    | FileCommandParams
    | ShellExecParams
    | Record<string, unknown>;
}

export interface DesktopResultPayload {
  command_id: string;
  success: boolean;
  /** AuraGo-kompatibles Erfolgsfeld neben `success`. */
  ok?: boolean;
  /** AuraGo-kompatibles Statusfeld neben `success`. */
  status?: "ok" | "error";
  session_id?: string;
  device_id?: string;
  data?: Record<string, unknown> | null;
  error?: string | null;
  error_code?: DesktopErrorCode | null;
}

export interface DesktopCommandContext {
  sessionId?: string;
  deviceId?: string;
}

function readString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }
  return undefined;
}

function normalizeDesktopScreenshotParams(raw: Record<string, unknown>): DesktopScreenshotParams {
  return {
    display_id: readString(raw, "display_id", "displayId"),
    window_id: readString(raw, "window_id", "windowId"),
    format: raw.format === "jpeg" ? "jpeg" : raw.format === "png" ? "png" : undefined,
    quality: typeof raw.quality === "number" ? raw.quality : undefined,
  };
}

function normalizeDesktopStreamStartParams(raw: Record<string, unknown>): DesktopStreamStartParams {
  const base = normalizeDesktopScreenshotParams(raw);
  const fps = typeof raw.fps === "number" && Number.isFinite(raw.fps) ? raw.fps : undefined;
  return {
    ...base,
    fps,
  };
}

function normalizeDesktopStreamStopParams(raw: Record<string, unknown>): DesktopStreamStopParams {
  return {
    stream_id: readString(raw, "stream_id", "streamId"),
  };
}

function isListedCommand(value: string, allowed: readonly string[]): boolean {
  return allowed.includes(value);
}

function readFiniteNumber(raw: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }
  return undefined;
}

function normalizeDesktopAgentObserveParams(
  raw: Record<string, unknown>,
): DesktopAgentObserveParams | null {
  const command = readString(raw, "command");
  if (!command || !isListedCommand(command, DESKTOP_AGENT_OBSERVE_COMMANDS)) {
    return null;
  }
  const params: DesktopAgentObserveParams = {
    command: command as DesktopAgentObserveCommand,
  };
  const app = readString(raw, "app");
  if (app) params.app = app;
  const windowId = readString(raw, "window_id", "windowId");
  if (windowId) params.window_id = windowId;
  const root = readString(raw, "root");
  if (root) params.root = root;
  const surface = readString(raw, "surface");
  if (surface) params.surface = surface;
  if (typeof raw.interactive === "boolean") params.interactive = raw.interactive;
  if (typeof raw.skeleton === "boolean") params.skeleton = raw.skeleton;
  if (typeof raw.compact === "boolean") params.compact = raw.compact;
  const timeout = readFiniteNumber(raw, "timeout_ms", "timeoutMs");
  if (timeout !== undefined) params.timeout_ms = timeout;
  const role = readString(raw, "role");
  if (role) params.role = role;
  const name = readString(raw, "name");
  if (name) params.name = name;
  const ref = readString(raw, "ref");
  if (ref) params.ref = ref;
  return params;
}

function normalizeDesktopAgentActParams(
  raw: Record<string, unknown>,
): DesktopAgentActParams | null {
  const command = readString(raw, "command");
  if (!command || !isListedCommand(command, DESKTOP_AGENT_ACT_COMMANDS)) {
    return null;
  }
  const params: DesktopAgentActParams = { command: command as DesktopAgentActCommand };
  const ref = readString(raw, "ref");
  if (ref) params.ref = ref;
  const text = readString(raw, "text");
  if (text) params.text = text;
  const value = readString(raw, "value");
  if (value) params.value = value;
  const app = readString(raw, "app");
  if (app) params.app = app;
  const windowId = readString(raw, "window_id", "windowId");
  if (windowId) params.window_id = windowId;
  if (raw.headed === true) params.headed = true;
  const key = readString(raw, "key");
  if (key) params.key = key;
  const path = readString(raw, "path");
  if (path) params.path = path;
  const x = readFiniteNumber(raw, "x");
  if (x !== undefined) params.x = x;
  const y = readFiniteNumber(raw, "y");
  if (y !== undefined) params.y = y;
  const width = readFiniteNumber(raw, "width");
  if (width !== undefined) params.width = width;
  const height = readFiniteNumber(raw, "height");
  if (height !== undefined) params.height = height;
  const timeout = readFiniteNumber(raw, "timeout_ms", "timeoutMs");
  if (timeout !== undefined) params.timeout_ms = timeout;
  return params;
}

function normalizeDesktopInputParams(raw: Record<string, unknown>): DesktopInputParams {
  const kind = readString(raw, "kind") ?? "unknown";
  return {
    kind,
    x: typeof raw.x === "number" ? raw.x : undefined,
    y: typeof raw.y === "number" ? raw.y : undefined,
    button:
      raw.button === "left" || raw.button === "right" || raw.button === "middle"
        ? raw.button
        : undefined,
    action:
      raw.action === "down" || raw.action === "up" || raw.action === "click"
        ? raw.action
        : undefined,
    key: readString(raw, "key"),
    code: typeof raw.code === "number" ? raw.code : undefined,
    text: readString(raw, "text"),
    absolute: typeof raw.absolute === "boolean" ? raw.absolute : undefined,
  };
}

export function normalizeDesktopCommandPayload(raw: unknown): DesktopCommandPayload | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const commandId = readString(record, "command_id", "commandId");
  const operation = readString(record, "operation") as DesktopOperation | undefined;
  if (!commandId || !operation) {
    return null;
  }

  const paramsRaw = record.params;
  const paramsRecord =
    paramsRaw && typeof paramsRaw === "object" ? (paramsRaw as Record<string, unknown>) : {};

  let params: DesktopCommandPayload["params"];
  if (operation === "desktop_screenshot") {
    params = normalizeDesktopScreenshotParams(paramsRecord);
  } else if (operation === "desktop_stream_start") {
    params = normalizeDesktopStreamStartParams(paramsRecord);
  } else if (operation === "desktop_stream_stop") {
    params = normalizeDesktopStreamStopParams(paramsRecord);
  } else if (operation === "desktop_input") {
    params = normalizeDesktopInputParams(paramsRecord);
  } else if (operation === "desktop_ui_tree") {
    params = {
      window_id: readString(paramsRecord, "window_id", "windowId"),
    };
  } else if (operation === "desktop_ui_action") {
    params = {
      action: readString(paramsRecord, "action") ?? "click",
      element_id: readString(paramsRecord, "element_id", "elementId") ?? "",
      value: readString(paramsRecord, "value"),
      window_id: readString(paramsRecord, "window_id", "windowId"),
    };
  } else if (operation === "desktop_agent_observe") {
    const observed = normalizeDesktopAgentObserveParams(paramsRecord);
    if (!observed) {
      return null;
    }
    params = observed;
  } else if (operation === "desktop_agent_act") {
    const action = normalizeDesktopAgentActParams(paramsRecord);
    if (!action) {
      return null;
    }
    params = action;
  } else if (operation === "desktop_browser_connect") {
    const port =
      typeof paramsRecord.port === "number" && Number.isFinite(paramsRecord.port)
        ? paramsRecord.port
        : undefined;
    const autoLaunchRaw = paramsRecord.auto_launch ?? paramsRecord.autoLaunch;
    params = {
      endpoint: readString(paramsRecord, "endpoint"),
      port,
      auto_launch: typeof autoLaunchRaw === "boolean" ? autoLaunchRaw : undefined,
      url: readString(paramsRecord, "url"),
    };
  } else if (operation === "desktop_browser_snapshot") {
    const qualityRaw = paramsRecord.quality;
    const formatRaw = readString(paramsRecord, "screenshot_format", "screenshotFormat");
    params = {
      selector: readString(paramsRecord, "selector"),
      include_html: paramsRecord.include_html === true || paramsRecord.includeHtml === true,
      include_screenshot:
        paramsRecord.include_screenshot === true || paramsRecord.includeScreenshot === true,
      screenshot_format:
        formatRaw === "png" || formatRaw === "webp" || formatRaw === "jpeg" ? formatRaw : undefined,
      quality:
        typeof qualityRaw === "number" && Number.isFinite(qualityRaw) ? qualityRaw : undefined,
      full_page: paramsRecord.full_page === true || paramsRecord.fullPage === true,
      tab_id: readString(paramsRecord, "tab_id", "tabId"),
    };
  } else if (operation === "desktop_browser_action") {
    params = {
      action: readString(paramsRecord, "action") ?? "click",
      selector: readString(paramsRecord, "selector"),
      tab_id: readString(paramsRecord, "tab_id", "tabId"),
      value: readString(paramsRecord, "value"),
    };
  } else if (operation === "desktop_browser_list_tabs") {
    params = {};
  } else if (isFileOperation(operation)) {
    params = normalizeFileCommandParams(paramsRecord);
  } else if (isShellOperation(operation)) {
    params = normalizeShellSessionParams(operation, paramsRecord);
  } else if (Object.keys(paramsRecord).length > 0) {
    params = paramsRecord;
  }

  return {
    command_id: commandId,
    operation,
    params,
  };
}

export function canExecuteDesktopCommands(sessionStatus: SessionStatus): boolean {
  return sessionStatus === "accepted" || sessionStatus === "loopback";
}

export function isDesktopInputOperation(operation: string): boolean {
  return (DESKTOP_INPUT_OPERATIONS as readonly string[]).includes(operation);
}

export function isDesktopBrowserOperation(operation: string): boolean {
  return (DESKTOP_BROWSER_OPERATIONS as readonly string[]).includes(operation);
}

export function isDesktopStreamOperation(operation: string): boolean {
  return (DESKTOP_STREAM_OPERATIONS as readonly string[]).includes(operation);
}

export function isFileOperation(operation: string): operation is FileOperation {
  return FILE_OPERATIONS.includes(operation as FileOperation);
}

export function isShellOperation(operation: string): operation is ShellOperation {
  return SHELL_OPERATIONS.includes(operation as ShellOperation);
}

export type ShellKind = "powershell" | "cmd" | "sh" | "bash" | "zsh";

export interface ShellAccessCwd {
  cwdId: string;
  label: string;
  canonicalPath: string;
  pathDisplay: string;
}

export interface ShellAccessSettings {
  enabled: boolean;
  requiresApproval: boolean;
  defaultCwd?: string;
  allowedCwds: ShellAccessCwd[];
  shells: ShellKind[];
  selectedShell: ShellKind;
  maxCommandChars: number;
  maxOutputBytes: number;
  defaultTimeoutMs: number;
  maxTimeoutMs: number;
}

export interface ShellAccessSessionCwd {
  cwd_id: string;
  label: string;
  path_display: string;
}

export interface ShellAccessSessionPayload {
  enabled: boolean;
  requires_approval: boolean;
  default_cwd?: string;
  allowed_cwds: ShellAccessSessionCwd[];
  shells: string[];
  max_command_chars: number;
  max_output_bytes: number;
  default_timeout_ms: number;
  max_timeout_ms: number;
}

export interface ShellExecParams {
  command: string;
  cwd_id?: string;
  cwd?: string;
  timeout_ms?: number;
}

export interface ShellSessionStartParams extends ShellExecParams {
  interactive?: boolean;
  initial_wait_ms?: number;
}

export interface ShellSessionReadParams {
  shell_session_id: string;
  offset?: number;
  limit?: number;
  wait_ms?: number;
  stream?: "stdout" | "stderr";
}

export interface ShellSessionInputParams {
  shell_session_id: string;
  input: string;
  append_newline?: boolean;
}

export interface ShellSessionStopParams {
  shell_session_id: string;
}

export interface ShellExecResult {
  exit_code: number;
  stdout: string;
  stderr: string;
  duration_ms: number;
  timed_out: boolean;
  truncated: boolean;
  cwd_display: string;
  shell: string;
}

export const SHELL_SESSION_START_OPS = ["shell_session_start"] as const;
export const SHELL_SESSION_INPUT_OPS = ["shell_session_input"] as const;
export const SHELL_SESSION_PASSIVE_OPS = [
  "shell_session_read",
  "shell_session_stop",
  "shell_session_list",
] as const;

export function isShellSessionStartOperation(operation: string): boolean {
  return operation === "shell_session_start";
}

export function isShellSessionInputOperation(operation: string): boolean {
  return operation === "shell_session_input";
}

export function isShellSessionPassiveOperation(operation: string): boolean {
  return (SHELL_SESSION_PASSIVE_OPS as readonly string[]).includes(operation);
}

export function shellSessionRequiresApproval(operation: string): boolean {
  return isShellSessionStartOperation(operation) || isShellSessionInputOperation(operation);
}

export const DEFAULT_SHELL_ACCESS_SETTINGS: ShellAccessSettings = {
  enabled: false,
  requiresApproval: true,
  defaultCwd: undefined,
  allowedCwds: [],
  shells: ["powershell", "cmd"],
  selectedShell: "powershell",
  maxCommandChars: 4000,
  maxOutputBytes: 1_048_576,
  defaultTimeoutMs: 30_000,
  maxTimeoutMs: 120_000,
};

export function normalizeShellExecParams(raw: Record<string, unknown>): ShellExecParams {
  return {
    command: readString(raw, "command") ?? "",
    cwd_id: readString(raw, "cwd_id", "cwdId"),
    cwd: readString(raw, "cwd"),
    timeout_ms:
      typeof raw.timeout_ms === "number" && Number.isFinite(raw.timeout_ms)
        ? raw.timeout_ms
        : typeof raw.timeoutMs === "number" && Number.isFinite(raw.timeoutMs)
          ? raw.timeoutMs
          : undefined,
  };
}

export function normalizeShellSessionParams(
  operation: string,
  raw: Record<string, unknown>,
): Record<string, unknown> {
  if (operation === "shell_session_start") {
    const base = normalizeShellExecParams(raw);
    return {
      ...base,
      interactive: raw.interactive === true,
      initial_wait_ms:
        typeof raw.initial_wait_ms === "number" && Number.isFinite(raw.initial_wait_ms)
          ? raw.initial_wait_ms
          : typeof raw.initialWaitMs === "number" && Number.isFinite(raw.initialWaitMs)
            ? raw.initialWaitMs
            : undefined,
    };
  }
  if (operation === "shell_session_read") {
    return {
      shell_session_id:
        readString(raw, "shell_session_id", "shellSessionId", "session_id", "sessionId") ?? "",
      offset:
        typeof raw.offset === "number" && Number.isFinite(raw.offset) ? raw.offset : undefined,
      limit: typeof raw.limit === "number" && Number.isFinite(raw.limit) ? raw.limit : undefined,
      wait_ms:
        typeof raw.wait_ms === "number" && Number.isFinite(raw.wait_ms)
          ? raw.wait_ms
          : typeof raw.waitMs === "number" && Number.isFinite(raw.waitMs)
            ? raw.waitMs
            : undefined,
      stream: raw.stream === "stderr" ? "stderr" : "stdout",
    };
  }
  if (operation === "shell_session_input") {
    return {
      shell_session_id:
        readString(raw, "shell_session_id", "shellSessionId", "session_id", "sessionId") ?? "",
      input: readString(raw, "input") ?? "",
      append_newline:
        raw.append_newline === undefined && raw.appendNewline === undefined
          ? true
          : raw.append_newline === true || raw.appendNewline === true,
    };
  }
  if (operation === "shell_session_stop") {
    return {
      shell_session_id:
        readString(raw, "shell_session_id", "shellSessionId", "session_id", "sessionId") ?? "",
    };
  }
  if (operation === "shell_session_list") {
    return {};
  }
  return { ...normalizeShellExecParams(raw) };
}

export function normalizeFileCommandParams(raw: Record<string, unknown>): FileCommandParams {
  return {
    root_id: readString(raw, "root_id", "rootId"),
    path:
      readString(
        raw,
        "path",
        "file_path",
        "filePath",
        "filepath",
        "relative_path",
        "relativePath",
        "directory",
        "dir",
      ) ?? "",
    recursive: raw.recursive === true,
    encoding:
      raw.encoding === "utf-8" || raw.encoding === "base64" || raw.encoding === "auto"
        ? raw.encoding
        : undefined,
    content: readString(raw, "content"),
    expected_hash: readString(raw, "expected_hash", "expectedHash"),
    expected_sha256: readString(raw, "expected_sha256", "expectedSha256"),
    create_only: raw.create_only === true || raw.createOnly === true,
    dry_run: raw.dry_run === true || raw.dryRun === true,
    patches: Array.isArray(raw.patches)
      ? raw.patches
          .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === "object")
          .map((entry) => ({
            old_text: readString(entry, "old_text", "oldText") ?? "",
            new_text: readString(entry, "new_text", "newText") ?? "",
            expected_occurrences:
              typeof entry.expected_occurrences === "number"
                ? entry.expected_occurrences
                : typeof entry.expectedOccurrences === "number"
                  ? entry.expectedOccurrences
                  : undefined,
          }))
      : undefined,
    operation:
      readString(raw, "operation") ??
      readString(raw, "search_type", "searchType", "search_mode", "searchMode"),
    pattern: readString(raw, "pattern"),
    glob: readString(raw, "glob"),
    output_mode: readString(raw, "output_mode", "outputMode"),
  };
}

/** Resolves file command path; defaults to root (`.`) for list/search when omitted. */
export function resolveFileCommandPath(
  params: Pick<FileCommandParams, "path">,
  options: { defaultPath?: string; required?: boolean } = {},
): string | null {
  const trimmed = params.path?.trim() ?? "";
  if (trimmed) {
    return trimmed;
  }
  if (options.required) {
    return null;
  }
  return options.defaultPath ?? ".";
}

export function requiresLocalDesktopApproval(operation: string, params?: unknown): boolean {
  if (operation === "desktop_browser_action" && isBrowserTabAction(params)) {
    return false;
  }
  return (DESKTOP_INPUT_OPERATIONS as readonly string[]).includes(operation);
}

export function requiresRemoteControlBanner(operation: string, params?: unknown): boolean {
  if (operation === "desktop_browser_action" && isBrowserTabAction(params)) {
    return false;
  }
  return (
    (DESKTOP_INPUT_OPERATIONS as readonly string[]).includes(operation) ||
    operation === "desktop_permission_request" ||
    operation === "desktop_screenshot" ||
    operation === "desktop_stream_start" ||
    operation === "desktop_stream_stop"
  );
}

export interface CertificateProbeResult {
  origin: string;
  subject: string;
  issuer: string;
  not_before: string;
  not_after: string;
  san: string[];
  sha256_fingerprint: string;
  trusted_by_os: boolean;
  validation_error?: string;
}

export interface TrustedCertificateEntry {
  sha256_fingerprint: string;
  trusted_at: string;
  subject: string;
}

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  timestamp: string;
  requestId?: string;
  /** True while chat.response.chunk stream is in progress. */
  streaming?: boolean;
  /** i18n key for system messages (re-translated on locale change). */
  messageKey?: string;
  messageParams?: Record<string, string | number>;
  tone?: "info" | "success" | "error";
  attachments?: ChatAttachmentItem[];
}

export type ThemeMode = "system" | "light" | "dark";

/** Full visual theme (design language), independent of the light/dark mode. */
export type UiTheme =
  | "aurora"
  | "minimal"
  | "blossom"
  | "cyberpunk"
  | "papyrus"
  | "chaos"
  | "blackgloss"
  | "radioactive";

export const UI_THEMES: readonly UiTheme[] = [
  "aurora",
  "minimal",
  "blossom",
  "cyberpunk",
  "papyrus",
  "chaos",
  "blackgloss",
  "radioactive",
] as const;

/** Themes that bring a fixed look and ignore the light/dark mode switch. */
export const FIXED_UI_THEMES: readonly UiTheme[] = [
  "minimal",
  "blossom",
  "cyberpunk",
  "papyrus",
  "chaos",
  "blackgloss",
  "radioactive",
] as const;

export function normalizeUiTheme(value: unknown): UiTheme {
  return UI_THEMES.includes(value as UiTheme) ? (value as UiTheme) : "aurora";
}

export function uiThemeHasFixedScheme(theme: UiTheme): boolean {
  return FIXED_UI_THEMES.includes(theme);
}

export type UiSoundTheme =
  | "soft"
  | "classic"
  | "modern"
  | "warm"
  | "aurora"
  | "minimal"
  | "blossom"
  | "cyberpunk"
  | "papyrus"
  | "chaos"
  | "blackgloss"
  | "radioactive";

export type UiSoundEvent = "send" | "receive" | "success" | "error" | "notice";

export interface UiSoundSettings {
  enabled: boolean;
  theme: UiSoundTheme;
  /** 0–1, Default ~0.2 für dezente Wirkung */
  volume: number;
}

export interface OpenPetsSettings {
  /** OpenPets-Desktop-App bei Agent-Aktivitaet steuern. */
  enabled: boolean;
  /** Optionales Agent-Pet statt Default-Pet (OpenPets Pet-ID). */
  petId: string | null;
  /** Pet auch bei aktiver Sprachsitzung reagieren lassen. */
  reactToSpeech: boolean;
  /** Kurze Statusnachrichten ueber openpets_say senden. */
  showMessages: boolean;
}

export const DEFAULT_OPENPETS_SETTINGS: OpenPetsSettings = {
  enabled: false,
  petId: null,
  reactToSpeech: true,
  showMessages: false,
};

/**
 * Speech pipeline backend: cloud Gemini/Grok duplex, Mistral Voxtral (cloud
 * ASR+TTS via Silero-endpointed utterances), hybrid local ASR + online TTS, or
 * fully offline.
 */
export type SpeechProvider = "gemini_live" | "grok_voice" | "mistral_voice" | "hybrid" | "offline";

export const SPEECH_PROVIDERS: readonly SpeechProvider[] = [
  "gemini_live",
  "grok_voice",
  "mistral_voice",
  "hybrid",
  "offline",
] as const;

/** Voxtral batch ASR model for the Mistral Voice provider. */
export const DEFAULT_MISTRAL_ASR_MODEL = "voxtral-mini-latest";
/** Voxtral TTS model for the Mistral Voice provider. */
export const DEFAULT_MISTRAL_TTS_MODEL = "voxtral-mini-tts-2603";
/** Voxtral realtime ASR model for Phase-2 Mistral Voice. */
export const DEFAULT_MISTRAL_REALTIME_ASR_MODEL = "voxtral-mini-transcribe-realtime-2602";
/** Target streaming delay (ms) for Phase-2 Mistral Voice. */
export const DEFAULT_MISTRAL_STREAMING_DELAY_MS = 480;

export type LocalAsrModel =
  | "whisper_small_de"
  | "sense_voice_int8"
  | "kroko_de"
  | "kroko_en"
  | "kroko_fr"
  | "kroko_es"
  | "kroko_it"
  | "kroko_pt"
  | "kroko_tr";

export type HybridTtsBackend = "piper" | "edge_tts" | "azure" | "supertonic";

export type OfflineTtsBackend = "piper" | "supertonic";

export interface SpeechSettings {
  enabled: boolean;
  /** Which speech stack to use (Google / hybrid / offline). */
  provider: SpeechProvider;
  modelId: string;
  language: string;
  autoSendToAuraGo: boolean;
  agentMode: boolean;
  voiceResponses: boolean;
  voiceName: string;
  /** Local ASR model for hybrid and offline modes. */
  localAsrModel: LocalAsrModel;
  /** Online TTS backend for hybrid mode. */
  hybridTtsBackend: HybridTtsBackend;
  /** Voice id for hybrid online TTS (e.g. de-DE-KatjaNeural). */
  hybridTtsVoice: string;
  /** Piper voice id for offline TTS (e.g. de_DE-thorsten-high). */
  offlineTtsVoice: string;
  /** Offline TTS backend for fully offline mode. */
  offlineTtsBackend: OfflineTtsBackend;
  /** Supertonic preset voice style (e.g. M1, F1); language comes from `language`. */
  supertonicVoice: string;
  /** Voxtral ASR model id for the Mistral Voice provider. */
  mistralAsrModel: string;
  /** Voxtral TTS model id for the Mistral Voice provider. */
  mistralTtsModel: string;
  /** Preset or custom Voxtral voice id (empty → Voxtral default preset). */
  mistralVoiceId: string;
  /** Prefer realtime ASR + streaming TTS (Phase 2); falls back to batch on errors. */
  mistralRealtimeEnabled: boolean;
  /** Voxtral realtime ASR model id when realtime is enabled. */
  mistralRealtimeAsrModel: string;
  /** Target streaming delay (ms) for realtime partials / TTS pacing. */
  mistralTargetStreamingDelayMs: number;
  /** Barge-in (user interruption while AI speaks) detection mode. */
  bargeInMode: "energy" | "silero" | "auto";
}

export const DEFAULT_HYBRID_TTS_VOICE = "de-DE-KatjaNeural";
export const DEFAULT_OFFLINE_TTS_VOICE = "de_DE-thorsten-high";
export const DEFAULT_SUPERTONIC_VOICE = "M1";

export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  enabled: true,
  provider: "gemini_live",
  modelId: "gemini-2.5-flash-native-audio-preview-12-2025",
  language: "de-DE",
  autoSendToAuraGo: false,
  agentMode: false,
  voiceResponses: true,
  voiceName: "Zephyr",
  localAsrModel: "whisper_small_de",
  hybridTtsBackend: "edge_tts",
  hybridTtsVoice: DEFAULT_HYBRID_TTS_VOICE,
  offlineTtsVoice: DEFAULT_OFFLINE_TTS_VOICE,
  offlineTtsBackend: "piper",
  supertonicVoice: DEFAULT_SUPERTONIC_VOICE,
  mistralAsrModel: DEFAULT_MISTRAL_ASR_MODEL,
  mistralTtsModel: DEFAULT_MISTRAL_TTS_MODEL,
  mistralVoiceId: "",
  mistralRealtimeEnabled: true,
  mistralRealtimeAsrModel: DEFAULT_MISTRAL_REALTIME_ASR_MODEL,
  mistralTargetStreamingDelayMs: DEFAULT_MISTRAL_STREAMING_DELAY_MS,
  bargeInMode: "auto",
};

export function normalizeSpeechProvider(value: unknown): SpeechProvider {
  if (
    value === "hybrid" ||
    value === "offline" ||
    value === "gemini_live" ||
    value === "grok_voice" ||
    value === "mistral_voice"
  ) {
    return value;
  }
  return DEFAULT_SPEECH_SETTINGS.provider;
}

export function isGeminiSpeechProvider(provider: SpeechProvider): boolean {
  return provider === "gemini_live";
}

export function isGrokSpeechProvider(provider: SpeechProvider): boolean {
  return provider === "grok_voice";
}

export function isMistralSpeechProvider(provider: SpeechProvider): boolean {
  return provider === "mistral_voice";
}

/** Cloud realtime duplex providers (Gemini Live, Grok Voice) that support agent tool calling. */
export function speechProviderIsCloudRealtime(provider: SpeechProvider): boolean {
  return provider === "gemini_live" || provider === "grok_voice";
}

export function speechProviderRequiresGeminiApiKey(provider: SpeechProvider): boolean {
  return provider === "gemini_live";
}

export function speechProviderRequiresXaiApiKey(provider: SpeechProvider): boolean {
  return provider === "grok_voice";
}

export function speechProviderRequiresMistralApiKey(provider: SpeechProvider): boolean {
  return provider === "mistral_voice";
}

export function speechProviderRequiresCloudApiKey(provider: SpeechProvider): boolean {
  return (
    speechProviderRequiresGeminiApiKey(provider) ||
    speechProviderRequiresXaiApiKey(provider) ||
    speechProviderRequiresMistralApiKey(provider)
  );
}

export const DEFAULT_UI_SOUND_SETTINGS: UiSoundSettings = {
  enabled: true,
  theme: "soft",
  volume: 0.2,
};

export const UI_SOUND_THEMES: readonly UiSoundTheme[] = [
  "soft",
  "classic",
  "modern",
  "warm",
  "aurora",
  "minimal",
  "blossom",
  "cyberpunk",
  "papyrus",
  "chaos",
  "blackgloss",
  "radioactive",
] as const;

export const UI_SOUND_THEME_LABELS: Record<UiSoundTheme, string> = {
  soft: "Soft",
  classic: "Classic",
  modern: "Modern",
  warm: "Warm",
  aurora: "Aurora",
  minimal: "Minimal",
  blossom: "Blossom",
  cyberpunk: "Cyberpunk",
  papyrus: "Papyrus",
  chaos: "Chaos",
  blackgloss: "Black Gloss",
  radioactive: "Radioactive",
};

export function normalizeUiSoundTheme(value: unknown): UiSoundTheme {
  return UI_SOUND_THEMES.includes(value as UiSoundTheme) ? (value as UiSoundTheme) : "soft";
}

/** Default sound set paired with each visual theme. */
export const UI_THEME_SOUND: Record<UiTheme, UiSoundTheme> = {
  aurora: "aurora",
  minimal: "minimal",
  blossom: "blossom",
  cyberpunk: "cyberpunk",
  papyrus: "papyrus",
  chaos: "chaos",
  blackgloss: "blackgloss",
  radioactive: "radioactive",
};

export type FileAccessPermission = "read" | "write";

export interface FileAccessRoot {
  rootId: string;
  label: string;
  canonicalPath: string;
  pathDisplay: string;
  readEnabled: boolean;
  writeEnabled: boolean;
}

export interface FileAccessSettings {
  enabled: boolean;
  maxReadBytes: number;
  maxWriteBytes: number;
  roots: FileAccessRoot[];
}

export interface FileAccessSessionRoot {
  root_id: string;
  label: string;
  path_display: string;
  permissions: FileAccessPermission[];
}

export interface FileAccessSessionPayload {
  enabled: boolean;
  max_read_bytes: number;
  max_write_bytes: number;
  roots: FileAccessSessionRoot[];
}

export const DEFAULT_FILE_ACCESS_SETTINGS: FileAccessSettings = {
  enabled: false,
  maxReadBytes: 8_388_608,
  maxWriteBytes: 8_388_608,
  roots: [],
};

export type LocalAgentProviderSource = "aurago" | "local" | "ollama";

export interface LocalAgentLocalProvider {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** Lokale Ollama-Instanz (nutzt den OpenAI-kompatiblen Endpunkt `/v1`). */
export interface LocalAgentOllamaProvider {
  /** Basis-URL der Ollama-Instanz, z. B. `http://localhost:11434`. */
  baseUrl: string;
  /** Ollama-Modellname, z. B. `llama3.1`. */
  model: string;
}

/** Standard-Basis-URL einer lokalen Ollama-Installation. */
export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";

export interface LocalAgentSettings {
  /** Lokalen Agenten aktivieren (übernimmt Chat-Turns lokal). */
  enabled: boolean;
  /** LLM-Quelle: AuraGo-Providerkatalog, lokaler Provider oder Ollama. */
  providerSource: LocalAgentProviderSource;
  /** Ausgewählter AuraGo-Provider (nur bei providerSource="aurago"). */
  auragoProviderId?: string;
  /** Lokal angelegter Provider (nur bei providerSource="local"). */
  localProvider?: LocalAgentLocalProvider;
  /** Ollama-Instanz (nur bei providerSource="ollama"). */
  ollamaProvider?: LocalAgentOllamaProvider;
  /** Maximale Anzahl Tool-Iterationen pro Turn. */
  maxSteps: number;
}

export const DEFAULT_LOCAL_AGENT_SETTINGS: LocalAgentSettings = {
  enabled: false,
  providerSource: "aurago",
  maxSteps: 8,
};

export interface AppSettings {
  serverUrl: string;
  theme: ThemeMode;
  /** Visuelles Theme (Design-Sprache), unabhängig vom Hell/Dunkel-Modus. */
  uiTheme: UiTheme;
  /** UI-Sprache (`system` folgt der Betriebssystem-Sprache). */
  locale: UiLocaleSetting;
  speech: SpeechSettings;
  /** Dezente UI-Sounds (Nachrichten, Verbindung). */
  uiSounds: UiSoundSettings;
  /** Fenster in den Infobereich minimieren statt beenden. */
  minimizeToTray: boolean;
  /** Globaler Hotkey zum Anzeigen/Fokussieren (leer = deaktiviert). */
  showWindowHotkey: string;
  /** Globaler Hotkey zum Starten/Stoppen von Speech-to-Text (leer = deaktiviert). */
  speechHotkey: string;
  /** Screenshots und Remote-Eingaben über desktop.command erlauben. */
  desktopControlEnabled: boolean;
  /**
   * Extra HTTP(S)-Origins für `fetch_server_asset` und Uploads neben der Server-Origin.
   * Ein Eintrag pro Origin, z. B. `https://cdn.example.com`.
   */
  assetFetchAllowedOrigins: string[];
  /** Browser-Automatisierung (CDP) separat freigeben. */
  browserControlEnabled: boolean;
  /**
   * page-agent im gesteuerten Tab injizieren; der Nutzer steuert die Seite in
   * natürlicher Sprache, LLM-Aufrufe laufen über den AuraGo-Proxy.
   */
  pageAgentEnabled: boolean;
  /**
   * Start-URL für den Chat-Button „Browser mit Page-Agent öffnen“.
   * Leer / ungültig fällt auf about:blank zurück.
   */
  pageAgentStartUrl: string;
  /** Lokale Ordnerfreigaben für Remote-Dateizugriff. */
  fileAccess: FileAccessSettings;
  /** Remote-Shell-Zugriff für AuraGo-Agents. */
  shellAccess: ShellAccessSettings;
  /** TTS-Modus für AuraGo-Chat-Antworten (nicht Gemini Live). */
  chatTtsMode: ChatTtsMode;
  /** Lautsprecher/Stummschaltung für Chat-Sprachausgabe (Statusleiste). */
  chatSpeakerMode: boolean;
  /** OpenPets Desktop-Pet Integration. */
  openPets: OpenPetsSettings;
  /** Reduziert Animationen über prefers-reduced-motion hinaus. */
  reduceMotion: boolean;
  /** Hintergrund-Visualizer während Sprachsitzungen. */
  speechVisualizerEnabled: boolean;
  /** Optionaler lokaler Agent (führt Chat-Turns lokal aus). */
  localAgent: LocalAgentSettings;
  /** Ersteinrichtung abgeschlossen (überlebt App-Updates via plugin-store). */
  onboardingCompleted: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  serverUrl: "ws://127.0.0.1:8080/api/agodesk/ws?insecure_loopback=1",
  theme: "system",
  uiTheme: "aurora",
  locale: "system",
  speech: { ...DEFAULT_SPEECH_SETTINGS },
  uiSounds: { ...DEFAULT_UI_SOUND_SETTINGS },
  minimizeToTray: false,
  showWindowHotkey: "Alt+Shift+G",
  speechHotkey: "Alt+Shift+M",
  desktopControlEnabled: true,
  assetFetchAllowedOrigins: [],
  browserControlEnabled: true,
  pageAgentEnabled: false,
  pageAgentStartUrl: "about:blank",
  fileAccess: { ...DEFAULT_FILE_ACCESS_SETTINGS },
  shellAccess: { ...DEFAULT_SHELL_ACCESS_SETTINGS },
  chatTtsMode: "auto",
  chatSpeakerMode: true,
  openPets: { ...DEFAULT_OPENPETS_SETTINGS },
  reduceMotion: false,
  speechVisualizerEnabled: true,
  localAgent: { ...DEFAULT_LOCAL_AGENT_SETTINGS },
  onboardingCompleted: false,
};

/**
 * Normalizes the page-agent start URL used by the chat "open browser" button.
 * Empty → about:blank. Hosts without a scheme get https://. chrome:// and
 * similar internal URLs are rejected (CDP injection is blocked there).
 */
export function normalizePageAgentStartUrl(raw: unknown): string {
  const fallback = DEFAULT_SETTINGS.pageAgentStartUrl;
  if (typeof raw !== "string") {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return fallback;
  }
  const lower = trimmed.toLowerCase();
  if (lower === "about:blank") {
    return "about:blank";
  }
  if (
    lower.startsWith("chrome:") ||
    lower.startsWith("edge:") ||
    lower.startsWith("devtools:") ||
    lower.startsWith("brave:") ||
    lower.startsWith("view-source:")
  ) {
    return fallback;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed.replace(/^\/+/, "")}`;
}

export const PROTOCOL_VERSION = "agodesk.v1";

export const AGODESK_CLIENT_VERSION = "0.1.14";

export const AGODESK_AGENT_METADATA_CAPABILITY = "chat.agent_metadata";
export const AGODESK_PLAN_UPDATES_CAPABILITY = "chat.plan_updates";
export const AGODESK_AGENT_ACTIVITY_CAPABILITY = "chat.agent_activity";
export const AGODESK_CHAT_SESSIONS_CAPABILITY = "chat.sessions";
export const AGODESK_CHAT_CANCEL_CAPABILITY = "chat.cancel";
export const AGODESK_CHAT_AUDIO_EVENTS_CAPABILITY = "chat.audio_events";
export const AGODESK_CHAT_VOICE_OUTPUT_CAPABILITY = "chat.voice_output";
export const AGODESK_CHAT_VOICE_OUTPUT_STATUS_CAPABILITY = "chat.voice_output_status";
export const AGODESK_CHAT_MEDIA_EVENTS_CAPABILITY = "chat.media_events";
export const AGODESK_CHAT_MEDIA_UPLOAD_CAPABILITY = "chat.media_upload";
export const AGODESK_CHAT_ATTACHMENTS_CAPABILITY = "chat.attachments";
export const AGODESK_KNOWLEDGE_ARCHIVE_UPLOAD_CAPABILITY = "knowledge.archive.upload";
export const AGODESK_INTEGRATIONS_WEBHOSTS_CAPABILITY = "integrations.webhosts";
export const AGODESK_SYSTEM_WARNINGS_CAPABILITY = "system.warnings";
export const AGODESK_VAULT_SECRET_PROMPT_CAPABILITY = "vault.secret.prompt";
export {
  AGODESK_CONFIG_PROVIDERS_READ_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_WRITE_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_OAUTH_CAPABILITY,
} from "./providers-protocol";

export const AGODESK_BASE_CAPABILITIES = [
  "chat.full_response",
  "chat.agent_metadata",
  "chat.plan_updates",
  AGODESK_AGENT_ACTIVITY_CAPABILITY,
  AGODESK_CHAT_SESSIONS_CAPABILITY,
  AGODESK_CHAT_CANCEL_CAPABILITY,
  AGODESK_CHAT_AUDIO_EVENTS_CAPABILITY,
  AGODESK_CHAT_VOICE_OUTPUT_CAPABILITY,
  AGODESK_CHAT_VOICE_OUTPUT_STATUS_CAPABILITY,
  AGODESK_CHAT_MEDIA_EVENTS_CAPABILITY,
  AGODESK_CHAT_MEDIA_UPLOAD_CAPABILITY,
  AGODESK_CHAT_ATTACHMENTS_CAPABILITY,
  AGODESK_KNOWLEDGE_ARCHIVE_UPLOAD_CAPABILITY,
  AGODESK_INTEGRATIONS_WEBHOSTS_CAPABILITY,
  AGODESK_SYSTEM_WARNINGS_CAPABILITY,
  AGODESK_VAULT_SECRET_PROMPT_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_READ_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_WRITE_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_OAUTH_CAPABILITY,
  "persona.assets",
] as const;

export const AGODESK_DESKTOP_CAPABILITIES = [
  "remote.desktop.capture",
  "remote.desktop.stream",
  "remote.desktop.permission_request",
  "remote.desktop.input",
  "remote.desktop.discovery",
  "remote.desktop.ui_automation",
] as const;

export const AGODESK_BROWSER_CAPABILITY = "remote.desktop.browser";

/** Capabilities advertised to AuraGo when desktop control is fully enabled. */
export const AGODESK_CLIENT_CAPABILITIES = [
  "chat.full_response",
  AGODESK_AGENT_METADATA_CAPABILITY,
  AGODESK_PLAN_UPDATES_CAPABILITY,
  AGODESK_AGENT_ACTIVITY_CAPABILITY,
  AGODESK_CHAT_SESSIONS_CAPABILITY,
  AGODESK_CHAT_CANCEL_CAPABILITY,
  AGODESK_CHAT_AUDIO_EVENTS_CAPABILITY,
  AGODESK_CHAT_VOICE_OUTPUT_CAPABILITY,
  AGODESK_CHAT_VOICE_OUTPUT_STATUS_CAPABILITY,
  AGODESK_CHAT_MEDIA_EVENTS_CAPABILITY,
  AGODESK_CHAT_MEDIA_UPLOAD_CAPABILITY,
  AGODESK_CHAT_ATTACHMENTS_CAPABILITY,
  AGODESK_KNOWLEDGE_ARCHIVE_UPLOAD_CAPABILITY,
  AGODESK_INTEGRATIONS_WEBHOSTS_CAPABILITY,
  AGODESK_SYSTEM_WARNINGS_CAPABILITY,
  AGODESK_VAULT_SECRET_PROMPT_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_READ_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_WRITE_CAPABILITY,
  AGODESK_CONFIG_PROVIDERS_OAUTH_CAPABILITY,
  ...AGODESK_DESKTOP_CAPABILITIES,
  "persona.assets",
] as const;

export const AGODESK_LOCAL_AGENT_CAPABILITY = "local.agent";
export const AGODESK_FILE_READ_CAPABILITY = "remote.files.read";
export const AGODESK_FILE_WRITE_CAPABILITY = "remote.files.write";
export const AGODESK_SHELL_EXEC_CAPABILITY = "remote.shell.exec";
export const AGODESK_SHELL_SESSION_CAPABILITY = "remote.shell.session";

export function isLoopbackHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

export function isInsecureLoopbackUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return isLoopbackHost(parsed.hostname) && parsed.searchParams.get("insecure_loopback") === "1";
  } catch {
    return false;
  }
}

export function appendInsecureLoopbackIfNeeded(url: string): string {
  try {
    const parsed = new URL(url);
    if (!isLoopbackHost(parsed.hostname)) {
      return url;
    }
    if (parsed.searchParams.get("insecure_loopback") === "1") {
      return url;
    }
    parsed.searchParams.set("insecure_loopback", "1");
    return parsed.toString();
  } catch {
    return url;
  }
}

export function normalizeTlsHost(host: string): string {
  const trimmed = host.trim().replace(/\.$/, "");
  if (!trimmed) {
    return "";
  }

  const unbracketed =
    trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1) : trimmed;

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(unbracketed)) {
    return unbracketed
      .split(".")
      .map((part) => String(Number(part)))
      .join(".");
  }

  if (unbracketed.includes(":")) {
    return `[${unbracketed}]`;
  }

  return unbracketed.toLowerCase();
}

export function getWsOrigin(url: string): string {
  const parsed = new URL(url);
  const normalizedHost = normalizeTlsHost(parsed.hostname);
  const host = parsed.port ? `${normalizedHost}:${parsed.port}` : normalizedHost;
  return `${parsed.protocol}//${host}`;
}

/** HTTP(S)-Origin for asset fetches — maps ws/wss server URLs to http/https. */
export function getHttpOrigin(url: string): string {
  const parsed = new URL(url);
  const protocol =
    parsed.protocol === "wss:" ? "https:" : parsed.protocol === "ws:" ? "http:" : parsed.protocol;
  const normalizedHost = normalizeTlsHost(parsed.hostname);
  const host = parsed.port ? `${normalizedHost}:${parsed.port}` : normalizedHost;
  return `${protocol}//${host}`;
}

export function isPairingRequired(payload: SystemConnectedPayload): boolean {
  return payload.pairing_required ?? payload.requires_pairing ?? payload.auth_required ?? false;
}

export function canSendChat(
  sessionStatus: SessionStatus,
  connectionStatus: ConnectionStatus,
  sessionId = "",
): boolean {
  if (connectionStatus !== "connected") {
    return false;
  }
  if (sessionStatus === "loopback") {
    return true;
  }
  if (sessionStatus === "accepted") {
    return sessionId.trim().length > 0;
  }
  return false;
}

export function isTlsFatalError(code: string): boolean {
  return (
    code === "TLS_UNTRUSTED_CERTIFICATE" ||
    code === "CERTIFICATE_PIN_MISMATCH" ||
    code === "CERTIFICATE_EXPIRED"
  );
}

export interface PersonaAssetsRequestPayload {
  session_id: string;
}

export interface PersonaAssetsPayload {
  session_id: string;
  persona: string;
  icon_key: string;
  avatar_image_url: string;
  icon_url: string;
  asset_version: string;
  persona_prompt?: string;
}

export function normalizePersonaAssetsPayload(payload: unknown): PersonaAssetsPayload | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sessionId = record.session_id ?? record.sessionId;
  const persona = record.persona;
  const iconKey = record.icon_key ?? record.iconKey;
  const avatarImageUrl = record.avatar_image_url ?? record.avatarImageUrl;
  const iconUrl = record.icon_url ?? record.iconUrl;
  const assetVersion = record.asset_version ?? record.assetVersion;
  const personaPromptRaw = record.persona_prompt ?? record.personaPrompt;

  if (
    typeof sessionId !== "string" ||
    typeof persona !== "string" ||
    typeof iconKey !== "string" ||
    typeof avatarImageUrl !== "string" ||
    typeof iconUrl !== "string" ||
    typeof assetVersion !== "string"
  ) {
    return null;
  }

  const personaPrompt =
    typeof personaPromptRaw === "string" && personaPromptRaw.length > 0
      ? personaPromptRaw
      : undefined;

  return {
    session_id: sessionId,
    persona,
    icon_key: iconKey,
    avatar_image_url: avatarImageUrl,
    icon_url: iconUrl,
    asset_version: assetVersion,
    persona_prompt: personaPrompt,
  };
}

export function resolvePersonaAssetUrl(serverUrl: string, assetUrl: string): string {
  const trimmed = assetUrl.trim();
  if (!trimmed) {
    return "";
  }
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }
  try {
    const origin = getHttpOrigin(serverUrl);
    const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    return `${origin}${path}`;
  } catch {
    return trimmed;
  }
}

export function hasAdvertisedRemoteDesktopCapture(capabilities: readonly string[]): boolean {
  return capabilities.includes("remote.desktop.capture");
}

export function hasAdvertisedFileRead(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_FILE_READ_CAPABILITY);
}

export function hasAdvertisedFileWrite(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_FILE_WRITE_CAPABILITY);
}

export function hasAdvertisedShellExec(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_SHELL_EXEC_CAPABILITY);
}

export function hasAdvertisedCapability(
  capabilities: readonly string[],
  capability: string,
): boolean {
  return capabilities.includes(capability);
}

export function hasAdvertisedAgentMetadata(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_AGENT_METADATA_CAPABILITY);
}

export function hasAdvertisedPlanUpdates(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_PLAN_UPDATES_CAPABILITY);
}

export function hasAdvertisedAgentActivity(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_AGENT_ACTIVITY_CAPABILITY);
}

export function hasAdvertisedShellSession(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_SHELL_SESSION_CAPABILITY);
}

export function hasAdvertisedChatSessions(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_SESSIONS_CAPABILITY);
}

export function hasAdvertisedChatCancel(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_CANCEL_CAPABILITY);
}

export function hasAdvertisedChatAudioEvents(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_AUDIO_EVENTS_CAPABILITY);
}

export function hasAdvertisedChatVoiceOutput(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_VOICE_OUTPUT_CAPABILITY);
}

export function hasAdvertisedChatVoiceOutputStatus(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_VOICE_OUTPUT_STATUS_CAPABILITY);
}

export function hasAdvertisedChatMediaEvents(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_MEDIA_EVENTS_CAPABILITY);
}

export function hasAdvertisedChatMediaUpload(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_MEDIA_UPLOAD_CAPABILITY);
}

export function hasAdvertisedChatAttachments(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_CHAT_ATTACHMENTS_CAPABILITY);
}

/** Server must advertise knowledge.archive.upload before the archive button appears. */
export function hasAdvertisedKnowledgeArchiveUpload(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_KNOWLEDGE_ARCHIVE_UPLOAD_CAPABILITY);
}

export function hasAdvertisedVaultSecretPrompt(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_VAULT_SECRET_PROMPT_CAPABILITY);
}

/** Server must advertise upload + attachments before chat.message with files works. */
export function canUseChatAttachments(capabilities: readonly string[]): boolean {
  return hasAdvertisedChatMediaUpload(capabilities) && hasAdvertisedChatAttachments(capabilities);
}

export function isChatAttachmentNegotiationError(payload: ChatErrorPayload): boolean {
  const code = payload.code.trim().toUpperCase();
  const message = payload.message.trim().toLowerCase();
  return (
    code.startsWith("ATTACHMENT_") ||
    message.includes("chat.attachments") ||
    message.includes("attachments requires")
  );
}

export function resolveChatAttachmentErrorDisplay(
  payload: ChatErrorPayload,
  capabilities: readonly string[],
): { text: string; messageKey?: "chatView.error.attachmentsNotSupported" } {
  if (!isChatAttachmentNegotiationError(payload)) {
    return { text: payload.message };
  }
  if (!canUseChatAttachments(capabilities)) {
    return { text: "", messageKey: "chatView.error.attachmentsNotSupported" };
  }
  const serverText = payload.message.trim() || payload.code;
  return { text: serverText };
}

export function hasAdvertisedIntegrationsWebhosts(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_INTEGRATIONS_WEBHOSTS_CAPABILITY);
}

export function hasAdvertisedSystemWarnings(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_SYSTEM_WARNINGS_CAPABILITY);
}

export function auragoServerTtsAvailable(capabilities: readonly string[]): boolean {
  return hasAdvertisedChatVoiceOutput(capabilities) && hasAdvertisedChatAudioEvents(capabilities);
}

export function buildFileAccessSessionPayload(
  fileAccess: FileAccessSettings,
): FileAccessSessionPayload | undefined {
  if (!fileAccess.enabled) {
    return undefined;
  }

  const roots = fileAccess.roots
    .filter((root) => root.readEnabled || root.writeEnabled)
    .map((root) => ({
      root_id: root.rootId,
      label: root.label,
      path_display: root.pathDisplay,
      permissions: [
        ...(root.readEnabled ? (["read"] as const) : []),
        ...(root.writeEnabled ? (["write"] as const) : []),
      ],
    }));

  if (roots.length === 0) {
    return undefined;
  }

  return {
    enabled: true,
    max_read_bytes: fileAccess.maxReadBytes,
    max_write_bytes: fileAccess.maxWriteBytes,
    roots,
  };
}

export function shellAccessIsConfigured(settings: ShellAccessSettings): boolean {
  return settings.enabled && settings.allowedCwds.length > 0;
}

export function buildShellAccessSessionPayload(
  shellAccess: ShellAccessSettings,
): ShellAccessSessionPayload | undefined {
  if (!shellAccessIsConfigured(shellAccess)) {
    return undefined;
  }

  const allowedCwds = shellAccess.allowedCwds.map((cwd) => ({
    cwd_id: cwd.cwdId,
    label: cwd.label,
    path_display: cwd.pathDisplay,
  }));

  const defaultCwd =
    shellAccess.defaultCwd && allowedCwds.some((cwd) => cwd.cwd_id === shellAccess.defaultCwd)
      ? shellAccess.defaultCwd
      : allowedCwds[0]?.cwd_id;

  return {
    enabled: true,
    requires_approval: shellAccess.requiresApproval,
    ...(defaultCwd ? { default_cwd: defaultCwd } : {}),
    allowed_cwds: allowedCwds,
    shells: shellAccess.shells,
    max_command_chars: shellAccess.maxCommandChars,
    max_output_bytes: shellAccess.maxOutputBytes,
    default_timeout_ms: shellAccess.defaultTimeoutMs,
    max_timeout_ms: shellAccess.maxTimeoutMs,
  };
}

export function hasAdvertisedLocalAgent(capabilities: readonly string[]): boolean {
  return hasAdvertisedCapability(capabilities, AGODESK_LOCAL_AGENT_CAPABILITY);
}

export const AGODESK_AGENT_DESKTOP_CAPABILITY = "remote.desktop.agent";

export function agodeskClientCapabilities(
  desktopControlEnabled = true,
  fileAccess: FileAccessSettings = DEFAULT_FILE_ACCESS_SETTINGS,
  browserControlEnabled = false,
  shellAccess: ShellAccessSettings = DEFAULT_SHELL_ACCESS_SETTINGS,
  localAgentEnabled = false,
  agentDesktopAvailable = false,
): string[] {
  const caps: string[] = [
    "chat.full_response",
    AGODESK_AGENT_METADATA_CAPABILITY,
    AGODESK_PLAN_UPDATES_CAPABILITY,
    AGODESK_AGENT_ACTIVITY_CAPABILITY,
    AGODESK_CHAT_SESSIONS_CAPABILITY,
    AGODESK_CHAT_CANCEL_CAPABILITY,
    AGODESK_CHAT_AUDIO_EVENTS_CAPABILITY,
    AGODESK_CHAT_VOICE_OUTPUT_CAPABILITY,
    AGODESK_CHAT_VOICE_OUTPUT_STATUS_CAPABILITY,
    AGODESK_CHAT_MEDIA_EVENTS_CAPABILITY,
    AGODESK_CHAT_MEDIA_UPLOAD_CAPABILITY,
    AGODESK_CHAT_ATTACHMENTS_CAPABILITY,
    AGODESK_KNOWLEDGE_ARCHIVE_UPLOAD_CAPABILITY,
    AGODESK_INTEGRATIONS_WEBHOSTS_CAPABILITY,
    AGODESK_SYSTEM_WARNINGS_CAPABILITY,
    AGODESK_VAULT_SECRET_PROMPT_CAPABILITY,
    AGODESK_CONFIG_PROVIDERS_READ_CAPABILITY,
    AGODESK_CONFIG_PROVIDERS_WRITE_CAPABILITY,
    AGODESK_CONFIG_PROVIDERS_OAUTH_CAPABILITY,
  ];

  if (desktopControlEnabled) {
    caps.push(...AGODESK_DESKTOP_CAPABILITIES);
  }

  if (desktopControlEnabled && browserControlEnabled) {
    caps.push(AGODESK_BROWSER_CAPABILITY);
  }

  if (desktopControlEnabled && agentDesktopAvailable) {
    caps.push(AGODESK_AGENT_DESKTOP_CAPABILITY);
  }

  const filePayload = buildFileAccessSessionPayload(fileAccess);
  if (filePayload) {
    const hasRead = filePayload.roots.some((root) => root.permissions.includes("read"));
    const hasWrite = filePayload.roots.some((root) => root.permissions.includes("write"));
    if (hasRead) {
      caps.push(AGODESK_FILE_READ_CAPABILITY);
    }
    if (hasWrite) {
      caps.push(AGODESK_FILE_WRITE_CAPABILITY);
    }
  }

  if (buildShellAccessSessionPayload(shellAccess)) {
    caps.push(AGODESK_SHELL_EXEC_CAPABILITY);
    caps.push(AGODESK_SHELL_SESSION_CAPABILITY);
  }

  if (localAgentEnabled) {
    caps.push(AGODESK_LOCAL_AGENT_CAPABILITY);
  }

  caps.push("persona.assets");
  return caps;
}
