<script lang="ts">
  import { get } from "svelte/store";
  import { onDestroy, onMount } from "svelte";
  import { fade } from "svelte/transition";
  import InputBox from "./InputBox.svelte";
  import MessageList from "./MessageList.svelte";
  import StatusBar from "./StatusBar.svelte";
  import type { Component } from "svelte";
  import type { SettingsSavePayload } from "./SettingsView.svelte";
  import ApprovalRail from "./ApprovalRail.svelte";
  import VaultSecretPromptModal from "./VaultSecretPromptModal.svelte";
  import ArtifactInspectorPanel from "./ArtifactInspectorPanel.svelte";
  import ChatHistoryPanel from "./ChatHistoryPanel.svelte";
  import IntegrationsPanel from "./IntegrationsPanel.svelte";
  import SystemWarningsPanel from "./SystemWarningsPanel.svelte";
  import {
    closeIntegrationEmbed,
    isIntegrationEmbedAvailable,
    isIntegrationPreviewOpen,
    openAuraGoDesktop,
    openIntegrationPreview,
  } from "../services/integration-embed";
  import { chatMessages } from "../stores/chat";
  import { settings } from "../stores/settings";
  import { sessionState } from "../stores/session";
  import { personaState } from "../stores/persona";
  import { refreshPersonaAssetsIfMissing } from "../services/persona-flow";
  import { connectionStatus } from "../stores/connection";
  import { speechState } from "../stores/speech";
  import { i18n } from "../i18n";
  import { getTranslateFn } from "../i18n/store";
  import type { MessageKey } from "../i18n/types";
  import { toastService } from "../services/toast";
  import { dur } from "../services/motion";
  import { enterFade, exitFade } from "../services/ui-transitions";
  import { getAppVersion } from "../services/get-app-version";
  import {
    checkForUpdates,
    dismissUpdate,
    installUpdate,
    isUpdateBannerVisible,
    updateState,
  } from "../services/update-flow";
  import { countInboxBadge, deriveInboxItems, selectApproval } from "../services/chrome-placement";
  import { loadSettings, saveSettings, markOnboardingCompleted } from "../services/settings";
  import { applyOpenPetsSettings } from "../services/openpets-flow";
  import { openPetsContext } from "../stores/openpets-context";
  import { cycleTheme, destroyThemeListener } from "../services/theme";
  import { saveTrustedCertificateForServer } from "../services/tls";
  import { openExternalUrl } from "../services/open-external-url";
  import { applyMinimizeToTraySetting } from "../services/tray";
  import { applyShowWindowHotkey } from "../services/show-window-hotkey";
  import { applySpeechHotkey, setSpeechHotkeyToggleHandler } from "../services/speech-hotkey";
  import {
    sendChatMessageWithConversation,
    stopActiveChatRequest,
  } from "../services/chat-outbound";
  import { addFilesToKnowledgeArchive } from "../services/knowledge-archive-flow";
  import { cancelVaultSecret, submitVaultSecret } from "../services/vault-secret-prompt-flow";
  import {
    cancelLocalAgentTurn,
    localAgentReady,
    localAgentTurnActive,
  } from "../services/local-agent";
  import {
    createNewChatConversation,
    loadChatConversation,
  } from "../services/chat-conversation-flow";
  import { chatConversationState } from "../stores/chat-conversation";
  import { chatMediaState } from "../stores/chat-media-state";
  import { chatMediaPlaybackState } from "../services/chat-media-playback";
  import {
    refreshIntegrationsWebhosts,
    refreshSystemWarnings,
  } from "../services/agodesk-features-bootstrap";
  import {
    buildSystemWarningAcknowledgeMessage,
    initSystemWarningsPersist,
    recordAllSystemWarningAcknowledgements,
    recordSystemWarningAcknowledgement,
  } from "../services/system-warnings-flow";
  import { deliverSpeechTranscript } from "../services/speech-delivery";
  import { deriveCompanionPresence } from "../services/companion-presence";
  import OnboardingFlow from "./OnboardingFlow.svelte";
  import { applyLocaleSetting } from "../i18n/store";
  import type { UiLocaleSetting } from "../i18n/locales";
  import { shouldShowOnboarding } from "../services/onboarding";
  import { deriveCompanionState } from "../services/companion-state";
  import { stopSpeechSession, toggleSpeechSession } from "../services/speech-flow";
  import { interruptLocalSpeechPlayback } from "../services/local-speech-tts";
  import { stopAllChatAssistantTts } from "../services/chat-audio";
  import {
    notifyAuraGoVoiceOutputStatus,
    resolveChatSpeakerMode,
  } from "../services/chat-voice-output-status";
  import { isDevAsrPlaceholder, parseDevAsrDurationMs } from "../services/speech-sidecar";
  import type { SpeechToolContext } from "../services/speech-tool-router";
  import {
    retryStoredPairing,
    sendPairingSessionStart,
    unpairDevice,
    handleSessionError,
  } from "../services/session-flow";
  import {
    clearRemoteControlState,
    flushPendingInputCommands,
    rejectPendingInputCommands,
  } from "../services/desktop-flow";
  import {
    approvePendingShellCommand,
    denyPendingShellCommands,
    shellApprovalState,
  } from "../services/shell-flow";
  import { controlPermissionStatus, setInputApproval } from "../services/desktop";
  import { playUiSound } from "../services/ui-sounds";
  import { invokeShellSessionList, invokeShellSessionStop } from "../services/shell-commands";
  import { emitLocalActivity } from "../services/agent-activity-inbound";
  import {
    createChatWsInboundContext,
    createSystemMessageAppender,
    handleChatWsMessage,
  } from "../services/chat-ws-inbound";
  import { connectChatWebSocket, createWebSocketService } from "../services/chat-ws-connect";
  import { isChatError } from "../services/websocket";
  import { chatPlanState, isChatPlanPanelVisible } from "../stores/chat-plan";
  import { activityTimelineState, isActivityTimelineVisible } from "../stores/activity-timeline";
  import { artifactInspectorState, isArtifactInspectorVisible } from "../stores/artifact-inspector";
  import { agentMoodState } from "../stores/agent-mood";
  import { activeSkillState } from "../stores/active-skill";
  import type {
    AppSettings,
    CertificateProbeResult,
    ClientErrorCode,
    WsMessage,
  } from "../types/protocol";
  import {
    canSendChat,
    AGODESK_CLIENT_VERSION,
    hasAdvertisedAgentActivity,
    hasAdvertisedChatSessions,
    hasAdvertisedChatMediaEvents,
    hasAdvertisedChatMediaUpload,
    canUseChatAttachments,
    hasAdvertisedKnowledgeArchiveUpload,
    hasAdvertisedIntegrationsWebhosts,
    hasAdvertisedPlanUpdates,
    hasAdvertisedRemoteDesktopCapture,
    hasAdvertisedSystemWarnings,
    isTlsFatalError,
    resolvePersonaAssetUrl,
    speechProviderIsCloudRealtime,
  } from "../types/protocol";

  let pending = $state(false);
  let SettingsViewLazy = $state<Component | null>(null);
  let settingsViewRequested = false;
  let CertificateTrustModalLazy = $state<Component | null>(null);
  let IntegrationEmbedModalLazy = $state<Component | null>(null);
  let SpeechBackgroundVisualizerLazy = $state<Component | null>(null);
  let settingsOpen = $state(false);
  let settingsShellEl = $state<HTMLElement | undefined>();
  let settingsInitialSection = $state<
    | "connection"
    | "device"
    | "appearance"
    | "openpets"
    | "language"
    | "desktop"
    | "files"
    | "speech"
    | "about"
    | undefined
  >(undefined);
  let pairingBusy = $state(false);
  let desktopOpening = $state(false);
  let pairingFocusRequest = $state(0);
  let planDismissed = $state(false);
  let remoteOperation = $state("");
  let remoteHeaded = $state(false);
  let certModalOpen = $state(false);
  let tlsErrorCode = $state<ClientErrorCode | null>(null);
  let composerDraft = $state("");
  let embedModalOpen = $state(false);
  let onboardingOpen = $state(false);
  let onboardingLocale = $state<UiLocaleSetting>("system");
  let onboardingServerUrl = $state("");
  let onboardingSpeechEnabled = $state(false);
  let onboardingPairingToken = $state("");
  let coldStartShell = $state(true);
  let embedModalUrl = $state("");
  let embedModalTitle = $state("");
  let appVersion = $state(AGODESK_CLIENT_VERSION);
  const integrationPreviewNative = isIntegrationEmbedAvailable();
  let wsService = createWebSocketService();
  let prevConnection: typeof $connectionStatus | null = null;
  let pageAgentBusy = $state(false);

  const chatConversationReady = $derived(
    !$chatConversationState.switching &&
      (!hasAdvertisedChatSessions($sessionState.advertisedCapabilities) ||
        Boolean($chatConversationState.activeConversationId) ||
        $chatConversationState.legacyChatMode),
  );

  const chatSpeakerEnabled = $derived(resolveChatSpeakerMode($settings));

  const chatAllowed = $derived(
    canSendChat($sessionState.status, $connectionStatus, $sessionState.sessionId) &&
      !pending &&
      !localAgentTurnActive() &&
      chatConversationReady,
  );

  const stopVisible = $derived(
    $chatConversationState.requestInFlight ||
      localAgentTurnActive() ||
      $chatMediaPlaybackState.playing,
  );

  const historyEnabled = $derived(hasAdvertisedChatSessions($sessionState.advertisedCapabilities));

  const mediaEnabled = $derived(hasAdvertisedChatMediaEvents($sessionState.advertisedCapabilities));

  const attachmentsEnabled = $derived(
    hasAdvertisedChatMediaUpload($sessionState.advertisedCapabilities),
  );

  const attachmentsFullyNegotiated = $derived(
    canUseChatAttachments($sessionState.advertisedCapabilities),
  );

  const attachmentLimits = $derived($sessionState.attachmentLimits);

  const knowledgeArchiveEnabled = $derived(
    hasAdvertisedKnowledgeArchiveUpload($sessionState.advertisedCapabilities),
  );

  const knowledgeArchiveLimits = $derived($sessionState.knowledgeArchiveLimits);

  const integrationsEnabled = $derived(
    hasAdvertisedIntegrationsWebhosts($sessionState.advertisedCapabilities),
  );

  const warningsEnabled = $derived(
    hasAdvertisedSystemWarnings($sessionState.advertisedCapabilities),
  );

  const activeMediaItems = $derived.by(() => {
    const conversationId = $chatConversationState.activeConversationId;
    if (!conversationId) {
      return [];
    }
    return $chatMediaState.mediaByConversation.get(conversationId) ?? [];
  });

  const streamingActive = $derived($chatMessages.some((message) => message.streaming === true));

  const companionPresence = $derived(
    deriveCompanionPresence({
      connectionStatus: $connectionStatus,
      sessionStatus: $sessionState.status,
      requestInFlight: pending || streamingActive || $chatConversationState.requestInFlight,
      speechActive: $speechState.isActive,
      speechErrorMessage: $speechState.errorMessage || $speechState.vadError,
    }),
  );

  const companionState = $derived(
    deriveCompanionState({
      connectionStatus: $connectionStatus,
      sessionStatus: $sessionState.status,
      requestInFlight: pending || streamingActive || $chatConversationState.requestInFlight,
      speech: $speechState,
    }),
  );

  const speechAllowed = $derived($settings.speech.enabled);

  const approvalKind = $derived(
    selectApproval({
      certModalOpen,
      desktopControlEnabled: $settings.desktopControlEnabled,
      remoteControlPending: $sessionState.remoteControlPending,
      remoteControlActive: $sessionState.remoteControlActive,
      shellPending: $shellApprovalState.pending,
      hasShellRequest: $shellApprovalState.request !== null,
      sessionStatus: $sessionState.status,
    }),
  );

  const inboxItems = $derived(
    deriveInboxItems({
      warnings: $chatMediaState.systemWarnings,
      update: { status: $updateState.status, dismissed: $updateState.dismissed },
      speechErrorMessage: $speechState.errorMessage,
      vadError: $speechState.vadError,
      plan: $chatPlanState.plan,
      activities: $activityTimelineState.activities,
      activityDismissed: $activityTimelineState.dismissed,
    }),
  );
  const inboxBadge = $derived(countInboxBadge(inboxItems));
  const inboxAvailable = $derived(warningsEnabled || inboxItems.length > 0);

  const updateBannerVisible = $derived(isUpdateBannerVisible($updateState));

  const chatPlanVisible = $derived(
    hasAdvertisedPlanUpdates($sessionState.advertisedCapabilities) &&
      isChatPlanPanelVisible($chatPlanState.plan) &&
      !planDismissed,
  );

  const activityTimelineVisible = $derived(
    hasAdvertisedAgentActivity($sessionState.advertisedCapabilities) &&
      isActivityTimelineVisible(
        $activityTimelineState.activities,
        $activityTimelineState.dismissed,
      ),
  );

  const artifactInspectorVisible = $derived(isArtifactInspectorVisible($artifactInspectorState));

  const headerPanelOpen = $derived(
    $chatConversationState.historyOpen ||
      $chatMediaState.integrationsOpen ||
      $chatMediaState.warningsOpen,
  );

  const inputHint = $derived.by(() => {
    const t = getTranslateFn();
    if (certModalOpen) {
      return t("chatView.hint.tlsRequired");
    }
    if ($connectionStatus !== "connected") {
      return t("chatView.hint.noConnection");
    }
    if ($sessionState.status === "awaiting_pairing") {
      return t("chatView.hint.pairRequired");
    }
    if ($sessionState.status === "pairing") {
      return t("chatView.hint.authenticating");
    }
    if ($sessionState.status === "error") {
      return $sessionState.errorMessage || t("chatView.hint.sessionError");
    }
    if (pending) {
      return t("chatView.hint.awaitingResponse");
    }
    if (hasAdvertisedChatSessions($sessionState.advertisedCapabilities) && !chatConversationReady) {
      return t("chatView.hint.conversationLoading");
    }
    if ($chatConversationState.legacyChatMode) {
      return t("chatView.hint.legacyChatMode");
    }
    if (attachmentsEnabled && !attachmentsFullyNegotiated) {
      return t("inputBox.attachments.negotiationPending");
    }
    return "";
  });

  function addSystemMessage(
    key: MessageKey,
    params?: Record<string, string | number>,
    tone: "info" | "success" | "error" = "info",
  ): void {
    createSystemMessageAppender()(key, params, tone);
  }

  function createDesktopResultSender() {
    return async (resultMessage: WsMessage) => {
      await wsService.send(resultMessage);
    };
  }

  function handleTlsError(code: ClientErrorCode): void {
    if (!isTlsFatalError(code)) {
      return;
    }
    tlsErrorCode = code;
    certModalOpen = true;
  }

  function resetPlanAndMoodState(): void {
    chatPlanState.reset();
    activityTimelineState.reset();
    agentMoodState.reset();
    activeSkillState.reset();
  }

  function setPendingState(value: boolean): void {
    pending = value;
    openPetsContext.setPending(value);
  }

  function createWsInboundContext() {
    return createChatWsInboundContext(wsService, $settings.serverUrl, {
      addSystemMessage,
      setPending: setPendingState,
      setPairingBusy: (value) => {
        pairingBusy = value;
      },
      setComposerDraft: (value) => {
        composerDraft = value;
      },
      setRemoteOperation: (value, headed) => {
        remoteOperation = value;
        if (headed === true || headed === false) {
          remoteHeaded = headed;
        }
        openPetsContext.setRemoteOperation(value);
      },
      resetPlanAndMoodState,
      wsSend: (message) => wsService.send(message),
    });
  }

  async function handleIncomingMessage(message: WsMessage): Promise<void> {
    await handleChatWsMessage(message, createWsInboundContext());
    if (isChatError(message)) {
      openPetsContext.markRequestFailed();
    }
  }

  async function connect(url: string, options?: { pinnedFingerprint?: string }): Promise<void> {
    certModalOpen = false;
    tlsErrorCode = null;
    pending = false;
    openPetsContext.reset();

    await wsService.disconnect().catch(() => {});
    wsService = createWebSocketService();

    try {
      await connectChatWebSocket(wsService, {
        url,
        pinnedFingerprint: options?.pinnedFingerprint,
        onMessage: handleIncomingMessage,
        onTlsError: handleTlsError,
        onConnectionError: (message) => {
          chatMessages.addMessage({
            id: crypto.randomUUID(),
            role: "system",
            text: message,
            timestamp: new Date().toISOString(),
            tone: "error",
          });
        },
      });
    } catch (error) {
      addSystemMessage("chatView.error.connectFailed", undefined, "error");
      void error;
    }
  }

  async function handleInstallUpdate(): Promise<void> {
    try {
      await installUpdate();
    } catch {
      toastService.show({
        type: "error",
        message: getTranslateFn()("update.toast.failed"),
      });
    }
  }

  async function init(): Promise<void> {
    appVersion = await getAppVersion();
    await initSystemWarningsPersist();
    void checkForUpdates({ silent: true });

    const loaded = await loadSettings();
    await applyOpenPetsSettings(loaded.openPets);
    await applyMinimizeToTraySetting(loaded.minimizeToTray);
    await applyShowWindowHotkey(loaded.showWindowHotkey);
    setSpeechHotkeyToggleHandler(() => void handleSpeechToggle());
    await applySpeechHotkey(loaded.speechHotkey);
    await connect(loaded.serverUrl);
  }

  async function handleSaveSettings(next: AppSettings): Promise<void> {
    const previous = get(settings);
    const previousSpeakerMode = resolveChatSpeakerMode(previous);
    const nextSpeakerMode = resolveChatSpeakerMode(next);

    if (!nextSpeakerMode && previousSpeakerMode !== nextSpeakerMode) {
      stopAllChatAssistantTts();
      interruptLocalSpeechPlayback();
    }

    await saveSettings(next);
    await applyOpenPetsSettings(next.openPets);
    await applyMinimizeToTraySetting(next.minimizeToTray);
    const hotkeyResult = await applyShowWindowHotkey(next.showWindowHotkey);
    if (!hotkeyResult.ok) {
      toastService.show({
        type: "error",
        message: getTranslateFn()("chatView.error.showWindowHotkey"),
      });
    }
    const speechHotkeyResult = await applySpeechHotkey(next.speechHotkey);
    if (!speechHotkeyResult.ok) {
      const speechError =
        speechHotkeyResult.error === "hotkey_owned_by_show-window"
          ? getTranslateFn()("chatView.error.speechHotkeyConflict")
          : getTranslateFn()("chatView.error.speechHotkey");
      toastService.show({
        type: "error",
        message: speechError,
      });
    }

    if (previousSpeakerMode !== nextSpeakerMode) {
      const reason = nextSpeakerMode ? "user_enabled" : "user_disabled";
      await notifyAuraGoVoiceOutputStatus(wsService, reason, nextSpeakerMode);
    }

    if (!next.speech.enabled) {
      await stopSpeechSession();
    }
    if (!next.desktopControlEnabled) {
      await setInputApproval(false).catch(() => {});
      clearRemoteControlState();
      await rejectPendingInputCommands(createDesktopResultSender(), {
        sessionId: $sessionState.sessionId,
        deviceId: $sessionState.deviceId,
      }).catch(() => {});
    }
    if (!next.shellAccess.enabled || next.shellAccess.allowedCwds.length === 0) {
      await denyPendingShellCommands(createDesktopResultSender(), {
        sessionId: $sessionState.sessionId,
        deviceId: $sessionState.deviceId,
      }).catch(() => {});
    }
    await connect(next.serverUrl);
  }

  function ensureSettingsView(): void {
    if (SettingsViewLazy || settingsViewRequested) {
      return;
    }
    settingsViewRequested = true;
    void import("./SettingsView.svelte")
      .then((mod) => {
        SettingsViewLazy = mod.default;
      })
      .catch(() => {
        settingsViewRequested = false;
      });
  }

  // SettingsView is a large lazy chunk. Compile and fetch it with the chat,
  // so the first open does not sit on the loading skeleton.
  ensureSettingsView();

  function ensureCertificateTrustModal(): void {
    if (CertificateTrustModalLazy) {
      return;
    }
    void import("./CertificateTrustModal.svelte").then((mod) => {
      CertificateTrustModalLazy = mod.default;
    });
  }

  function ensureIntegrationEmbedModal(): void {
    if (IntegrationEmbedModalLazy) {
      return;
    }
    void import("./IntegrationEmbedModal.svelte").then((mod) => {
      IntegrationEmbedModalLazy = mod.default;
    });
  }

  function ensureSpeechBackgroundVisualizer(): void {
    if (SpeechBackgroundVisualizerLazy) {
      return;
    }
    void import("./SpeechBackgroundVisualizer.svelte").then((mod) => {
      SpeechBackgroundVisualizerLazy = mod.default;
    });
  }

  $effect(() => {
    if (certModalOpen) {
      ensureCertificateTrustModal();
    }
    if (embedModalOpen && !integrationPreviewNative) {
      ensureIntegrationEmbedModal();
    }
    if ($speechState.isActive) {
      ensureSpeechBackgroundVisualizer();
    }
  });

  function openSettings(section?: typeof settingsInitialSection): void {
    settingsInitialSection = section;
    ensureSettingsView();
    settingsOpen = true;
  }

  function closeAllHeaderPanels(): void {
    chatConversationState.setHistoryOpen(false);
    chatMediaState.setIntegrationsOpen(false);
    chatMediaState.setWarningsOpen(false);
  }

  function handlePairDevice(): void {
    pairingFocusRequest += 1;
  }

  async function handleToggleTheme(): Promise<void> {
    const nextTheme = cycleTheme($settings.theme);
    await saveSettings({ ...$settings, theme: nextTheme });
  }

  async function handleToggleVoiceOutput(): Promise<void> {
    const current = get(settings);
    const nextSpeakerMode = !current.chatSpeakerMode;
    if (!nextSpeakerMode) {
      stopAllChatAssistantTts();
      interruptLocalSpeechPlayback();
    }
    playUiSound("notice");
    await notifyAuraGoVoiceOutputStatus(
      wsService,
      nextSpeakerMode ? "user_enabled" : "user_disabled",
      nextSpeakerMode,
    );
    await saveSettings({
      ...current,
      chatSpeakerMode: nextSpeakerMode,
    });
  }

  async function handlePair(token: string): Promise<void> {
    pairingBusy = true;
    try {
      await sendPairingSessionStart(wsService, token, $settings.serverUrl);
    } catch (error) {
      pairingBusy = false;
      await handleSessionError(
        error instanceof Error ? error.message : getTranslateFn()("chatView.error.pairingFailed"),
      );
    }
  }

  async function handleRetryPairing(): Promise<void> {
    pairingBusy = true;
    try {
      await retryStoredPairing(wsService, $settings.serverUrl);
    } catch (error) {
      pairingBusy = false;
      await handleSessionError(
        error instanceof Error ? error.message : getTranslateFn()("chatView.error.reconnectFailed"),
      );
    }
  }

  async function handleUnpair(): Promise<void> {
    await unpairDevice($settings.serverUrl);
    await connect($settings.serverUrl);
  }

  async function handleTrustCertificate(probe: CertificateProbeResult): Promise<void> {
    await saveTrustedCertificateForServer($settings.serverUrl, {
      sha256_fingerprint: probe.sha256_fingerprint,
      trusted_at: new Date().toISOString(),
      subject: probe.subject,
    });
    certModalOpen = false;
    tlsErrorCode = null;
    await connect($settings.serverUrl);
  }

  function handleOpenBrowser(url: string): void {
    void openExternalUrl(url);
  }

  function buildSpeechToolContext(): SpeechToolContext {
    return {
      sessionId: $sessionState.sessionId,
      connectionStatus: $connectionStatus,
      sessionStatus: $sessionState.status,
      remoteControlActive: $sessionState.remoteControlActive,
      remoteControlPending: $sessionState.remoteControlPending,
      canSendChat: chatAllowed,
      desktopControlEnabled: $settings.desktopControlEnabled,
      browserControlEnabled: $settings.browserControlEnabled,
      getDesktopPermissionStatus: async () =>
        (await controlPermissionStatus()) as unknown as Record<string, unknown>,
      sendToAuraGo: async (text) => {
        await sendChatMessageWithConversation(wsService, $sessionState.sessionId, text);
      },
      onStopListening: () => stopSpeechSession(),
      onSystemNotice: (text) => {
        chatMessages.addMessage({
          id: crypto.randomUUID(),
          role: "system",
          text,
          timestamp: new Date().toISOString(),
        });
      },
    };
  }

  async function handleSpeechTranscript(text: string): Promise<void> {
    const toolCapableRealtime = speechProviderIsCloudRealtime($settings.speech.provider);
    if ($settings.speech.agentMode && toolCapableRealtime) {
      return;
    }

    if (isDevAsrPlaceholder(text)) {
      const durationMs = parseDevAsrDurationMs(text);
      addSystemMessage(
        "speechDelivery.devAsrNotice",
        { duration: String(durationMs ?? "?") },
        "info",
      );
      return;
    }

    try {
      await deliverSpeechTranscript(text, {
        autoSendToAuraGo: $settings.speech.autoSendToAuraGo,
        canSendChat: chatAllowed,
        sessionId: $sessionState.sessionId,
        sendMessage: (message) => wsService.send(message),
        onComposerDraft: (draft) => {
          composerDraft = draft;
        },
        onSystemNotice: (notice) => {
          chatMessages.addMessage({
            id: crypto.randomUUID(),
            role: "system",
            text: notice,
            timestamp: new Date().toISOString(),
          });
        },
        onPending: () => {
          setPendingState(true);
        },
      });
    } catch (error) {
      toastService.show({
        type: "error",
        message: getTranslateFn()("chatView.error.speechTranscriptFailed"),
      });
      void error;
    }
  }

  async function handleSpeechToggle(): Promise<void> {
    await toggleSpeechSession($settings.speech, {
      onFinalTranscript: (text) => handleSpeechTranscript(text),
      getToolContext: () => buildSpeechToolContext(),
      getAgentContext: () => ({
        connectionStatus: $connectionStatus,
        sessionStatus: $sessionState.status,
        remoteControlActive: $sessionState.remoteControlActive,
        remoteControlPending: $sessionState.remoteControlPending,
        canSendChat: chatAllowed,
      }),
      onAssistantText: (text) => {
        chatMessages.addMessage({
          id: crypto.randomUUID(),
          role: "assistant",
          text,
          timestamp: new Date().toISOString(),
        });
        playUiSound("receive");
      },
      onBargeIn: () => {
        // POC: give a small audible/tactile cue that the interruption was registered
        playUiSound("receive");
        // The core interrupt + state reset happens inside speech-flow / detector
      },
    });
  }

  async function handleApproveRemote(): Promise<void> {
    try {
      await setInputApproval(true);
      sessionState.setRemoteControlActive(true);
      sessionState.setRemoteControlPending(false);
      const hasCapture = hasAdvertisedRemoteDesktopCapture($sessionState.advertisedCapabilities);
      addSystemMessage(
        hasCapture
          ? "chatView.remoteControl.approvedWithCapture"
          : "chatView.remoteControl.approvedNoCapture",
        undefined,
        "success",
      );
      await flushPendingInputCommands(createDesktopResultSender(), true, {
        sessionId: $sessionState.sessionId,
        deviceId: $sessionState.deviceId,
      });
    } catch {
      addSystemMessage("chatView.error.localApprovalFailed", undefined, "error");
    }
  }

  async function handleDenyRemote(): Promise<void> {
    await setInputApproval(false);
    sessionState.setRemoteControlPending(false);
    sessionState.setRemoteControlActive(false);
    await rejectPendingInputCommands(createDesktopResultSender(), {
      sessionId: $sessionState.sessionId,
      deviceId: $sessionState.deviceId,
    });
  }

  async function handleStopRemote(): Promise<void> {
    await setInputApproval(false);
    sessionState.setRemoteControlActive(false);
    sessionState.setRemoteControlPending(false);
    await rejectPendingInputCommands(createDesktopResultSender(), {
      sessionId: $sessionState.sessionId,
      deviceId: $sessionState.deviceId,
    });
  }

  async function handleApproveShell(): Promise<void> {
    const commandId = $shellApprovalState.request?.commandId;
    if (!commandId) return;
    try {
      await approvePendingShellCommand(commandId);
      addSystemMessage("chatView.shellApproval.approved", undefined, "success");
    } catch {
      addSystemMessage("chatView.error.shellApprovalFailed", undefined, "error");
    }
  }

  async function handleDenyShell(): Promise<void> {
    await denyPendingShellCommands(createDesktopResultSender(), {
      sessionId: $sessionState.sessionId,
      deviceId: $sessionState.deviceId,
    });
    addSystemMessage("chatView.shellApproval.denied", undefined, "info");
  }

  async function handleStopSessionFromShell(): Promise<void> {
    await denyPendingShellCommands(createDesktopResultSender(), {
      sessionId: $sessionState.sessionId,
      deviceId: $sessionState.deviceId,
    });
    await wsService.disconnect();
    addSystemMessage("chatView.shellApproval.sessionStopped", undefined, "info");
  }

  async function handleSubmit(text: string, files?: File[]): Promise<void> {
    if (!chatAllowed) {
      return;
    }
    setPendingState(true);
    try {
      await sendChatMessageWithConversation(wsService, $sessionState.sessionId, text, { files });
      playUiSound("send");
      // Local turns clear pending only when finished (not handed off — then chat.response
      // keeps requestInFlight until AuraGo answers).
      if (localAgentReady() && !$chatConversationState.requestInFlight) {
        setPendingState(false);
      }
    } catch (error) {
      setPendingState(false);
      openPetsContext.markRequestFailed();
      chatMessages.addMessage({
        id: crypto.randomUUID(),
        role: "system",
        text:
          error instanceof Error
            ? error.message
            : getTranslateFn()("chatView.error.messageSendFailed"),
        timestamp: new Date().toISOString(),
        tone: "error",
      });
    }
  }

  async function handleOpenPageAgent(): Promise<void> {
    if (pageAgentBusy) {
      return;
    }
    pageAgentBusy = true;
    try {
      const { openPageAgentBrowserTab } = await import("../services/page-agent");
      await openPageAgentBrowserTab();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toastService.show({
        type: "error",
        message: getTranslateFn()("chatView.pageAgent.failed", { message }),
      });
    } finally {
      pageAgentBusy = false;
    }
  }

  async function handleAddToKnowledgeArchive(files: File[]): Promise<void> {
    if (!knowledgeArchiveEnabled || !$sessionState.sessionId || files.length === 0) {
      return;
    }
    toastService.show({
      type: "info",
      message: getTranslateFn()("chatView.knowledgeArchive.processing", {
        count: String(files.length),
      }),
    });
    try {
      const result = await addFilesToKnowledgeArchive(
        (message) => wsService.send(message),
        $settings.serverUrl,
        $sessionState.sessionId,
        files,
      );
      if (result.failedCount > 0) {
        toastService.show({
          type: "error",
          message: getTranslateFn()("chatView.knowledgeArchive.failed", {
            count: String(result.failedCount),
          }),
        });
      }
      if (result.readyCount > 0) {
        toastService.show({
          type: "success",
          message: getTranslateFn()("chatView.knowledgeArchive.ready", {
            count: String(result.readyCount),
          }),
        });
      }
      if (result.processingCount > 0 && result.failedCount === 0 && result.readyCount === 0) {
        toastService.show({
          type: "info",
          message: getTranslateFn()("chatView.knowledgeArchive.stillProcessing", {
            count: String(result.processingCount),
          }),
        });
      }
    } catch (error) {
      toastService.show({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : getTranslateFn()("chatView.knowledgeArchive.error"),
      });
    }
  }

  async function handleStopRequest(): Promise<void> {
    setPendingState(false);
    await stopActiveChatRequest(wsService);
  }

  async function handleNewChat(): Promise<void> {
    if (!historyEnabled || !$sessionState.sessionId || $chatConversationState.switching) {
      return;
    }
    setPendingState(false);
    cancelLocalAgentTurn();
    chatConversationState.setHistoryOpen(false);
    try {
      await createNewChatConversation(wsService, $sessionState.sessionId);
    } catch {
      addSystemMessage("chatOutbound.error.conversationNotReady", undefined, "error");
    }
  }

  async function handleLoadConversation(conversationId: string): Promise<void> {
    if (!$sessionState.sessionId || $chatConversationState.switching) {
      return;
    }
    setPendingState(false);
    cancelLocalAgentTurn();
    chatConversationState.setHistoryOpen(false);
    try {
      await loadChatConversation(wsService, $sessionState.sessionId, conversationId);
    } catch {
      addSystemMessage("chatOutbound.error.conversationNotReady", undefined, "error");
    }
  }

  function handleToggleHistory(): void {
    const next = !$chatConversationState.historyOpen;
    chatConversationState.setHistoryOpen(next);
    if (next) {
      chatMediaState.setIntegrationsOpen(false);
      chatMediaState.setWarningsOpen(false);
    }
  }

  function handleToggleIntegrations(): void {
    const next = !$chatMediaState.integrationsOpen;
    chatMediaState.setIntegrationsOpen(next);
    if (next) {
      chatConversationState.setHistoryOpen(false);
      chatMediaState.setWarningsOpen(false);
      void refreshIntegrationsWebhosts(wsService);
    }
  }

  function handleToggleWarnings(): void {
    const next = !$chatMediaState.warningsOpen;
    chatMediaState.setWarningsOpen(next);
    if (next) {
      chatConversationState.setHistoryOpen(false);
      chatMediaState.setIntegrationsOpen(false);
      void refreshSystemWarnings(wsService);
    }
  }

  async function handleOpenDesktop(): Promise<void> {
    if (desktopOpening) return;
    closeAllHeaderPanels();
    desktopOpening = true;
    try {
      await openAuraGoDesktop($settings.serverUrl);
    } catch {
      toastService.show({ type: "error", message: $i18n("statusBar.auragoDesktop.error") });
    } finally {
      desktopOpening = false;
    }
  }

  function handleOpenEmbedded(url: string, title?: string): void {
    if (url === resolvePersonaAssetUrl($settings.serverUrl, "/desktop")) {
      void handleOpenDesktop();
      return;
    }
    if (integrationPreviewNative) {
      void openIntegrationPreview(url, title).then((opened) => {
        if (!opened) {
          void openExternalUrl(url);
        }
      });
      return;
    }
    embedModalUrl = url;
    embedModalTitle = title ?? "";
    embedModalOpen = true;
  }

  async function handleAcknowledgeWarning(id: string): Promise<void> {
    if (!$sessionState.sessionId) {
      return;
    }
    await recordSystemWarningAcknowledgement($settings.serverUrl, id);
    await wsService.send(buildSystemWarningAcknowledgeMessage($sessionState.sessionId, { id }));
  }

  async function handleAcknowledgeAllWarnings(): Promise<void> {
    if (!$sessionState.sessionId) {
      return;
    }
    const ids = $chatMediaState.systemWarnings.map((warning) => warning.id);
    await recordAllSystemWarningAcknowledgements($settings.serverUrl, ids);
    await wsService.send(
      buildSystemWarningAcknowledgeMessage($sessionState.sessionId, { all: true }),
    );
  }

  $effect(() => {
    const session = $sessionState;
    if (session.status !== "accepted" && session.status !== "loopback") {
      return;
    }
    refreshPersonaAssetsIfMissing(wsService, session.sessionId, $personaState);
    void $personaState.persona;
  });

  $effect(() => {
    void $chatPlanState.requestId;
    planDismissed = false;
  });

  $effect(() => {
    const conn = $connectionStatus;
    const prev = prevConnection;
    if (prev === "connected" && conn !== "connected" && pending) {
      setPendingState(false);
      toastService.show({
        type: "error",
        message: getTranslateFn()("chatView.connectionLost"),
      });
    }
    prevConnection = conn;
  });

  // Reopening settings during the fade-out resumes the same shell element: its outro is aborted
  // without an event, so the `is-leaving` class added in onoutrostart has to be cleared here.
  $effect(() => {
    if (settingsOpen) settingsShellEl?.classList.remove("is-leaving");
  });

  // Centralized Escape handling (priority: cert > embed > panels > settings)
  $effect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (certModalOpen) {
        e.preventDefault();
        certModalOpen = false;
      } else if (embedModalOpen) {
        e.preventDefault();
        embedModalOpen = false;
      } else if (integrationPreviewNative && isIntegrationPreviewOpen()) {
        e.preventDefault();
        void closeIntegrationEmbed();
      } else if (headerPanelOpen) {
        e.preventDefault();
        closeAllHeaderPanels();
      } else if (settingsOpen) {
        e.preventDefault();
        settingsOpen = false;
        settingsInitialSection = undefined;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  onMount(() => {
    onboardingServerUrl = $settings.serverUrl;
    onboardingLocale = $settings.locale;
    onboardingSpeechEnabled = $settings.speech.enabled;
    void (async () => {
      onboardingOpen = await shouldShowOnboarding(get(settings));
      window.setTimeout(() => {
        coldStartShell = false;
      }, 700);
      await init();
    })();
  });

  onDestroy(() => {
    void wsService.disconnect();
    void stopSpeechSession();
    destroyThemeListener();
  });
</script>

<div class="app-shell">
  <OnboardingFlow
    open={onboardingOpen}
    locale={onboardingLocale}
    serverUrl={onboardingServerUrl}
    speechEnabled={onboardingSpeechEnabled}
    pairingToken={onboardingPairingToken}
    busy={pairingBusy}
    onLocaleChange={(next) => {
      onboardingLocale = next;
      void applyLocaleSetting(next);
    }}
    onServerUrlChange={(next) => {
      onboardingServerUrl = next;
    }}
    onSpeechEnabledChange={(next) => {
      onboardingSpeechEnabled = next;
    }}
    onPairingTokenChange={(next) => {
      onboardingPairingToken = next;
    }}
    onConnect={() => {
      void handleSaveSettings({
        ...get(settings),
        serverUrl: onboardingServerUrl,
        locale: onboardingLocale,
        speech: { ...get(settings).speech, enabled: onboardingSpeechEnabled },
      }).then(() => void connect(onboardingServerUrl));
    }}
    onPair={() => {
      pairingBusy = true;
      void sendPairingSessionStart(wsService, onboardingPairingToken, onboardingServerUrl).finally(
        () => {
          pairingBusy = false;
        },
      );
    }}
    onComplete={() => {
      void (async () => {
        await markOnboardingCompleted();
        onboardingOpen = false;
        await handleSaveSettings({
          ...get(settings),
          serverUrl: onboardingServerUrl,
          locale: onboardingLocale,
          speech: { ...get(settings).speech, enabled: onboardingSpeechEnabled },
        });
      })();
    }}
    onSkip={() => {
      void (async () => {
        await markOnboardingCompleted();
        onboardingOpen = false;
      })();
    }}
  />

  <ApprovalRail
    kind={approvalKind}
    compact={settingsOpen}
    remotePending={$sessionState.remoteControlPending}
    remoteActive={$sessionState.remoteControlActive}
    {remoteOperation}
    {remoteHeaded}
    onApproveRemote={() => void handleApproveRemote()}
    onDenyRemote={() => void handleDenyRemote()}
    onStopRemote={() => void handleStopRemote()}
    shellCommand={$shellApprovalState.request?.command ?? ""}
    shellCwdLabel={$shellApprovalState.request?.cwdLabel ?? ""}
    shellCwdDisplay={$shellApprovalState.request?.cwdDisplay ?? ""}
    shellTimeoutMs={$shellApprovalState.request?.timeoutMs ?? 0}
    onApproveShell={() => void handleApproveShell()}
    onDenyShell={() => void handleDenyShell()}
    onStopShellSession={() => void handleStopSessionFromShell()}
    {pairingBusy}
    pairingServerUrl={$settings.serverUrl}
    pairingErrorMessage={$sessionState.errorMessage}
    {pairingFocusRequest}
    onPair={(token) => void handlePair(token)}
    onUnpair={() => void handleUnpair()}
  />

  {#if settingsOpen}
    {#if SettingsViewLazy}
      <div
        bind:this={settingsShellEl}
        class="settings-shell view-transition-enter"
        out:fade|global={{ duration: dur("--dur-2") }}
        onoutrostart={(event) => event.currentTarget.classList.add("is-leaving")}
      >
        <SettingsViewLazy
          initialSection={settingsInitialSection}
          serverUrl={$settings.serverUrl}
          theme={$settings.theme}
          uiTheme={$settings.uiTheme}
          locale={$settings.locale}
          speech={$settings.speech}
          uiSounds={$settings.uiSounds}
          minimizeToTray={$settings.minimizeToTray}
          showWindowHotkey={$settings.showWindowHotkey}
          speechHotkey={$settings.speechHotkey}
          desktopControlEnabled={$settings.desktopControlEnabled}
          assetFetchAllowedOrigins={$settings.assetFetchAllowedOrigins}
          browserControlEnabled={$settings.browserControlEnabled}
          pageAgentEnabled={$settings.pageAgentEnabled}
          pageAgentStartUrl={$settings.pageAgentStartUrl}
          fileAccess={$settings.fileAccess}
          shellAccess={$settings.shellAccess}
          chatTtsMode={$settings.chatTtsMode}
          openPets={$settings.openPets}
          reduceMotion={$settings.reduceMotion}
          speechVisualizerEnabled={$settings.speechVisualizerEnabled}
          localAgent={$settings.localAgent}
          connectionStatus={$connectionStatus}
          sessionStatus={$sessionState.status}
          sessionId={$sessionState.sessionId}
          sessionError={$sessionState.errorMessage}
          advertisedCapabilities={$sessionState.advertisedCapabilities}
          remoteControlActive={$sessionState.remoteControlActive}
          {appVersion}
          onBack={() => {
            settingsOpen = false;
            settingsInitialSection = undefined;
          }}
          onSave={async (next: SettingsSavePayload) => {
            await handleSaveSettings({ ...get(settings), ...next });
          }}
          onReconnect={() => void connect($settings.serverUrl)}
          onRetryPairing={() => void handleRetryPairing()}
          onUnpair={() => void handleUnpair()}
          onOpenTlsTrust={() => {
            certModalOpen = true;
          }}
          wsSend={(message: WsMessage) => wsService.send(message)}
        />
      </div>
    {:else}
      <div class="settings-loading view-transition-enter" aria-busy="true">
        <div class="settings-skeleton ui-skeleton"></div>
        <p>{$i18n("settings.loading")}</p>
      </div>
    {/if}
  {:else}
    <div class="chat-view" class:cold-start-shell={coldStartShell}>
      {#if SpeechBackgroundVisualizerLazy && $settings.speechVisualizerEnabled}
        <SpeechBackgroundVisualizerLazy
          active={$speechState.isActive}
          status={$speechState.status}
        />
      {/if}
      <div class="chat-header-area">
        {#if headerPanelOpen}
          <button
            type="button"
            class="header-panel-backdrop"
            aria-label={$i18n("common.close")}
            onclick={closeAllHeaderPanels}
            in:fade={enterFade()}
            out:fade={exitFade()}
          ></button>
        {/if}
        <StatusBar
          serverUrl={$settings.serverUrl}
          theme={$settings.theme}
          sessionStatus={$sessionState.status}
          connectionStatus={$connectionStatus}
          advertisedCapabilities={$sessionState.advertisedCapabilities}
          desktopControlEnabled={$settings.desktopControlEnabled}
          {desktopOpening}
          onOpenDesktop={() => void handleOpenDesktop()}
          minimizeToTray={$settings.minimizeToTray}
          voiceResponsesEnabled={chatSpeakerEnabled}
          {historyEnabled}
          historyActive={$chatConversationState.historyOpen}
          {integrationsEnabled}
          integrationsActive={$chatMediaState.integrationsOpen}
          integrationsCount={$chatMediaState.integrationWebhosts.length}
          warningsEnabled={inboxAvailable}
          warningsActive={$chatMediaState.warningsOpen}
          warningsUnacknowledged={inboxBadge}
          onOpenSettings={() => openSettings()}
          onFocusPairing={handlePairDevice}
          onReconnect={() => void connect($settings.serverUrl)}
          onToggleTheme={() => void handleToggleTheme()}
          onToggleVoiceOutput={() => void handleToggleVoiceOutput()}
          onToggleHistory={handleToggleHistory}
          onToggleIntegrations={handleToggleIntegrations}
          onToggleWarnings={handleToggleWarnings}
          companionTone={companionPresence.tone}
          {companionState}
          speechActive={$speechState.isActive}
          requestInFlight={pending || streamingActive || $chatConversationState.requestInFlight}
        />

        <ChatHistoryPanel
          visible={historyEnabled && $chatConversationState.historyOpen}
          sessions={$chatConversationState.sessions}
          activeConversationId={$chatConversationState.activeConversationId}
          onSelect={(conversationId) => void handleLoadConversation(conversationId)}
          onNewChat={() => void handleNewChat()}
          onClose={() => chatConversationState.setHistoryOpen(false)}
        />

        <IntegrationsPanel
          visible={integrationsEnabled && $chatMediaState.integrationsOpen}
          webhosts={$chatMediaState.integrationWebhosts}
          serverUrl={$settings.serverUrl}
          onClose={() => chatMediaState.setIntegrationsOpen(false)}
          onOpenEmbedded={handleOpenEmbedded}
        />

        <SystemWarningsPanel
          visible={inboxAvailable && $chatMediaState.warningsOpen}
          items={inboxItems}
          warnings={$chatMediaState.systemWarnings}
          unacknowledged={$chatMediaState.warningUnacknowledged}
          updateVisible={updateBannerVisible}
          updateVersion={$updateState.version ?? ""}
          updateNotes={$updateState.notes ?? ""}
          updateStatus={$updateState.status}
          updateProgress={$updateState.progress ?? 0}
          onInstallUpdate={() => void handleInstallUpdate()}
          onDismissUpdate={() => dismissUpdate()}
          speechError={$speechState.errorMessage || $speechState.vadError}
          onDismissSpeechError={() => speechState.clearInboxErrors()}
          plan={$chatPlanState.plan}
          planRequestId={$chatPlanState.requestId}
          planVisible={chatPlanVisible}
          activities={$activityTimelineState.activities}
          activityVisible={activityTimelineVisible}
          onDismissPlan={() => (planDismissed = true)}
          onDismissActivity={() => activityTimelineState.dismiss()}
          onStopShell={(activity) => {
            void (async () => {
              try {
                const sessions = await invokeShellSessionList();
                const match = sessions.find(
                  (session) =>
                    session.status === "running" &&
                    (session.command === activity.title ||
                      activity.summary?.includes(session.shell_session_id)),
                );
                const target = match ?? sessions.find((session) => session.status === "running");
                if (target) {
                  await invokeShellSessionStop({ shellSessionId: target.shell_session_id });
                  emitLocalActivity({
                    activity_id: activity.activity_id,
                    kind: "shell",
                    phase: "cancelled",
                    title: activity.title,
                    summary: target.shell_session_id,
                    finished_at: new Date().toISOString(),
                  });
                }
              } catch {
                // ignore stop failures in UI path
              }
            })();
          }}
          onClose={() => chatMediaState.setWarningsOpen(false)}
          onAcknowledge={(id) => void handleAcknowledgeWarning(id)}
          onAcknowledgeAll={() => void handleAcknowledgeAllWarnings()}
        />

        <ArtifactInspectorPanel
          visible={artifactInspectorVisible}
          item={$artifactInspectorState.selected}
          activeTab={$artifactInspectorState.activeTab}
          serverUrl={$settings.serverUrl}
          onClose={() => artifactInspectorState.close()}
          onTabChange={(tab) => artifactInspectorState.setTab(tab)}
        />
      </div>

      <MessageList
        awaitingResponse={pending && !streamingActive}
        sessionStatus={$sessionState.status}
        connectionStatus={$connectionStatus}
        speechActive={$speechState.isActive}
        speechErrorMessage={$speechState.errorMessage || $speechState.vadError}
        {mediaEnabled}
        mediaItems={activeMediaItems}
        serverUrl={$settings.serverUrl}
        onOpenEmbedded={handleOpenEmbedded}
        onPairDevice={handlePairDevice}
      />

      <InputBox
        disabled={!chatAllowed}
        hint={inputHint}
        bind:draft={composerDraft}
        speechTranscript={$speechState.partialTranscript}
        vadLoading={$speechState.vadLoading}
        speechStatus={$speechState.status}
        speechEnabled={speechAllowed}
        {stopVisible}
        showFootnote={$chatMessages.length === 0}
        {attachmentsEnabled}
        attachmentLimits={attachmentLimits ?? undefined}
        {knowledgeArchiveEnabled}
        knowledgeArchiveLimits={knowledgeArchiveLimits ?? undefined}
        pageAgentEnabled={$settings.pageAgentEnabled}
        {pageAgentBusy}
        onSpeechToggle={() => void handleSpeechToggle()}
        onOpenPageAgent={() => void handleOpenPageAgent()}
        onStop={() => void handleStopRequest()}
        onSubmit={(text, files) => void handleSubmit(text, files)}
        onAddToKnowledge={(files) => void handleAddToKnowledgeArchive(files)}
      />
    </div>
  {/if}

  <VaultSecretPromptModal
    onSubmit={(secret: string) =>
      void submitVaultSecret((m: WsMessage) => wsService.send(m), secret)}
    onCancel={() => void cancelVaultSecret((m: WsMessage) => wsService.send(m))}
  />

  {#if CertificateTrustModalLazy}
    <CertificateTrustModalLazy
      open={certModalOpen}
      serverUrl={$settings.serverUrl}
      errorCode={tlsErrorCode}
      onClose={() => (certModalOpen = false)}
      onTrust={(probe: CertificateProbeResult) => void handleTrustCertificate(probe)}
      onOpenBrowser={handleOpenBrowser}
    />
  {/if}

  {#if !integrationPreviewNative && IntegrationEmbedModalLazy}
    <IntegrationEmbedModalLazy
      open={embedModalOpen}
      url={embedModalUrl}
      title={embedModalTitle}
      onClose={() => (embedModalOpen = false)}
    />
  {/if}
</div>

<style>
  .settings-loading {
    display: grid;
    place-items: center;
    gap: var(--space-3);
    flex: 1;
    min-height: 0;
    color: var(--color-text-muted);
    font-size: 0.95rem;
  }

  .settings-shell {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  /* While the settings view fades out, the chat view already lays out underneath it. */
  .settings-shell:global(.is-leaving) {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
  }

  .settings-skeleton {
    width: min(18rem, 70%);
    height: 1rem;
    border-radius: var(--radius-full);
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    flex: 1;
    width: 100%;
    height: 100%;
    min-height: 0;
    position: relative;
    overflow: hidden;
    border-radius: inherit;
  }

  .chat-view {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    height: 100%;
    position: relative;
    overflow: hidden;
    animation: view-enter 400ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
  }

  @keyframes view-enter {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .chat-view > :not(.speech-bg) {
    position: relative;
    z-index: 1;
  }

  .chat-header-area {
    position: relative;
    flex-shrink: 0;
    z-index: 6;
  }

  .header-panel-backdrop {
    position: fixed;
    inset: 0;
    z-index: 4;
    border: none;
    padding: 0;
    margin: 0;
    background: color-mix(in srgb, var(--color-backdrop) 35%, transparent);
    cursor: default;
  }

  @media (prefers-reduced-motion: reduce) {
    .chat-view,
    .settings-loading {
      animation: none;
    }
  }
</style>
