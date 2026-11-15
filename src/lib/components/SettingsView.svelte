<script lang="ts">
  import type {
    AppSettings,
    ChatTtsMode,
    ConnectionStatus,
    FileAccessRoot,
    FileAccessSettings,
    LocalAgentSettings,
    LocalAgentProviderSource,
    OpenPetsSettings,
    SessionStatus,
    ShellAccessSettings,
    SpeechSettings,
    ThemeMode,
    UiSoundSettings,
    UiSoundTheme,
    UiTheme,
  } from "../types/protocol";
  import {
    AGODESK_CLIENT_VERSION,
    DEFAULT_FILE_ACCESS_SETTINGS,
    DEFAULT_LOCAL_AGENT_SETTINGS,
    DEFAULT_OLLAMA_BASE_URL,
    DEFAULT_OPENPETS_SETTINGS,
    DEFAULT_SHELL_ACCESS_SETTINGS,
    DEFAULT_SPEECH_SETTINGS,
    DEFAULT_UI_SOUND_SETTINGS,
    UI_SOUND_THEMES,
    UI_THEMES,
    UI_THEME_SOUND,
    normalizePageAgentStartUrl,
    getWsOrigin,
    SPEECH_PROVIDERS,
    type SpeechProvider,
    type LocalAsrModel,
    isGeminiSpeechProvider,
    isGrokSpeechProvider,
    isMistralSpeechProvider,
    speechProviderIsCloudRealtime,
    hasAdvertisedFileRead,
    hasAdvertisedFileWrite,
    hasAdvertisedShellExec,
    shellAccessIsConfigured,
  } from "../types/protocol";
  import {
    DEFAULT_GROK_VOICE_MODEL,
    DEFAULT_GROK_VOICE_NAME,
    GROK_VOICE_OPTIONS,
    grokVoiceOptionLabel,
    mergeGrokVoiceOptions,
    type GrokVoiceOption,
  } from "../types/grok-voice";
  import {
    APP_LOCALES,
    LOCALE_LABELS,
    applyLocaleSetting,
    getTranslateFn,
    i18n,
    type UiLocaleSetting,
  } from "../i18n";
  import type { MessageKey } from "../i18n/types";
  import { spotlight } from "../actions/spotlight";
  import { loadDeviceId } from "../services/credentials";
  import {
    clearGeminiApiKey,
    hasGeminiApiKey,
    loadGeminiApiKey,
    saveGeminiApiKey,
  } from "../services/gemini-credentials";
  import {
    clearXaiApiKey,
    hasXaiApiKey,
    listXaiTtsVoices,
    saveXaiApiKey,
  } from "../services/xai-credentials";
  import {
    clearMistralApiKey,
    hasMistralApiKey,
    listMistralVoices,
    saveMistralApiKey,
    testMistralApiKey,
    type MistralVoiceOption,
  } from "../services/mistral-credentials";
  import {
    testGeminiConnection,
    testGrokConnection,
    testLocalSpeechTts,
  } from "../services/speech-flow";
  import { testMistralSpeechTts } from "../services/mistral-tts";
  import { applyTheme, applyUiTheme } from "../services/theme";
  import { originFromEvent, runThemeTransition } from "../services/theme-transition";
  import LlmProvidersSection from "./LlmProvidersSection.svelte";
  import { providersState } from "../stores/providers";
  import { fetchConfigProvidersList } from "../services/providers-flow";
  import type { WsMessage } from "../types/protocol";
  import {
    speechAsrStatus,
    speechTtsStatus,
    speechSupertonicStatus,
    downloadSpeechAsrModel,
    downloadSpeechPiperVoice,
    downloadSpeechTtsModel,
    listenSpeechModelDownload,
    type SpeechAsrStatus,
    type SpeechTtsStatus,
    type SpeechSupertonicStatus,
  } from "../services/speech-sidecar";
  import {
    defaultLocalAsrModelForAppLocale,
    KROKO_ASR_MODELS,
    LEGACY_ASR_MODELS,
    prefersKrokoForAppLocale,
    prefersSenseVoiceForAppLocale,
  } from "../services/local-asr-model";
  import {
    applySpeechLocaleDefaults,
    edgeTtsVoicesForSpeechLanguage,
    localTtsTestPhraseForAppLocale,
    piperVoicesForSpeechLanguage,
    speechLanguageForAppLocale,
    supertonicVoices,
    supertonicLangForSpeechLanguage,
  } from "../services/speech-locale";
  import { piperVoiceCandidateOrder, resolveReadyPiperVoice } from "../services/speech-piper-voice";
  import { collectHostInfo, probeBrowserConnection, type HostInfo } from "../services/desktop";
  import {
    buildPathDisplay,
    cloneFileAccessSettings,
    createFileAccessRootId,
  } from "../services/file-access";
  import { buildShellCwdFromFolder, cloneShellAccessSettings } from "../services/shell-access";
  import { canonicalizeFolderPath, pickFolderPath } from "../services/file-commands";
  import {
    GEMINI_API_KEY_URL,
    XAI_API_KEY_URL,
    openExternalUrl,
  } from "../services/open-external-url";
  import { SERVER_PRESETS } from "../services/settings-presets";
  import { normalizeServerUrl } from "../services/server-url";
  import { previewUiSoundTheme } from "../services/ui-sounds";
  import { toastService } from "../services/toast";
  import { checkForUpdates } from "../services/update-flow";
  import {
    fetchOpenPetsPets,
    fetchOpenPetsStatus,
    resolveOpenPetsPetLabel,
    type OpenPetsPetListItem,
    type OpenPetsStatusResult,
  } from "../services/openpets-flow";
  import { fade } from "svelte/transition";
  import { exitFade } from "../services/ui-transitions";
  import WindowControls from "./WindowControls.svelte";
  import SettingsHealthSummary from "./SettingsHealthSummary.svelte";
  import HotkeyField from "./HotkeyField.svelte";
  import { DEFAULT_SPEECH_HOTKEY, analyzeSpeechHotkey } from "../services/speech-hotkey";
  import { analyzeShowWindowHotkey } from "../services/show-window-hotkey";
  import { isDesktopShell } from "../services/window-controls";
  import { onMount } from "svelte";

  export type SettingsSavePayload = Pick<
    AppSettings,
    | "serverUrl"
    | "theme"
    | "uiTheme"
    | "locale"
    | "speech"
    | "uiSounds"
    | "minimizeToTray"
    | "showWindowHotkey"
    | "speechHotkey"
    | "desktopControlEnabled"
    | "assetFetchAllowedOrigins"
    | "browserControlEnabled"
    | "pageAgentEnabled"
    | "pageAgentStartUrl"
    | "fileAccess"
    | "shellAccess"
    | "chatTtsMode"
    | "openPets"
    | "reduceMotion"
    | "speechVisualizerEnabled"
    | "localAgent"
  >;

  const GEMINI_VOICE_OPTIONS = ["Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Aoede"] as const;

  const KROKO_ASR_MODEL_LIST = KROKO_ASR_MODELS;
  const LEGACY_ASR_MODEL_LIST = LEGACY_ASR_MODELS;

  const THEME_MODES: ThemeMode[] = ["system", "light", "dark"];
  const CHAT_TTS_MODES: ChatTtsMode[] = ["auto", "aurago", "frontend", "off"];

  type SettingsSection =
    | "connection"
    | "device"
    | "appearance"
    | "openpets"
    | "language"
    | "desktop"
    | "files"
    | "shell"
    | "speech"
    | "llmProviders"
    | "localAgent"
    | "about";

  type SpeechSubSection = "provider" | "asr" | "tts" | "tests";

  interface Props {
    serverUrl?: string;
    theme?: ThemeMode;
    uiTheme?: UiTheme;
    locale?: UiLocaleSetting;
    speech?: SpeechSettings;
    uiSounds?: UiSoundSettings;
    minimizeToTray?: boolean;
    showWindowHotkey?: string;
    speechHotkey?: string;
    desktopControlEnabled?: boolean;
    assetFetchAllowedOrigins?: string[];
    browserControlEnabled?: boolean;
    pageAgentEnabled?: boolean;
    pageAgentStartUrl?: string;
    fileAccess?: FileAccessSettings;
    shellAccess?: ShellAccessSettings;
    chatTtsMode?: ChatTtsMode;
    openPets?: OpenPetsSettings;
    reduceMotion?: boolean;
    speechVisualizerEnabled?: boolean;
    localAgent?: LocalAgentSettings;
    connectionStatus?: ConnectionStatus;
    sessionStatus?: SessionStatus;
    sessionId?: string;
    sessionError?: string;
    advertisedCapabilities?: string[];
    remoteControlActive?: boolean;
    appVersion?: string;
    initialSection?: SettingsSection;
    onBack?: () => void;
    onSave?: (settings: SettingsSavePayload) => void | Promise<void>;
    onReconnect?: () => void;
    onRetryPairing?: () => void;
    onUnpair?: () => void;
    onOpenTlsTrust?: () => void;
    wsSend?: (message: WsMessage) => Promise<void>;
  }

  let {
    serverUrl = "",
    theme = "system",
    uiTheme = "aurora",
    locale = "system",
    speech = DEFAULT_SPEECH_SETTINGS,
    uiSounds = DEFAULT_UI_SOUND_SETTINGS,
    minimizeToTray = false,
    showWindowHotkey = "Alt+Shift+G",
    speechHotkey = DEFAULT_SPEECH_HOTKEY,
    desktopControlEnabled = true,
    assetFetchAllowedOrigins = [],
    browserControlEnabled = false,
    pageAgentEnabled = false,
    pageAgentStartUrl = "about:blank",
    fileAccess = DEFAULT_FILE_ACCESS_SETTINGS,
    shellAccess = DEFAULT_SHELL_ACCESS_SETTINGS,
    chatTtsMode = "auto",
    openPets = DEFAULT_OPENPETS_SETTINGS,
    reduceMotion = false,
    speechVisualizerEnabled = true,
    localAgent = DEFAULT_LOCAL_AGENT_SETTINGS,
    connectionStatus = "disconnected",
    sessionStatus = "idle",
    sessionId = "",
    sessionError = "",
    advertisedCapabilities = [],
    remoteControlActive = false,
    appVersion = AGODESK_CLIENT_VERSION,
    initialSection = undefined,
    onBack,
    onSave,
    onReconnect,
    onRetryPairing,
    onUnpair,
    onOpenTlsTrust,
    wsSend,
  }: Props = $props();

  let activeSection = $state<SettingsSection>("connection");
  let speechSubSection = $state<SpeechSubSection>("provider");
  let settingsContentEl = $state<HTMLElement | null>(null);
  let draftUrl = $state("");
  let draftTheme = $state<ThemeMode>("system");
  let draftUiTheme = $state<UiTheme>("aurora");
  let draftLocale = $state<UiLocaleSetting>("system");
  let draftMinimizeToTray = $state(false);
  let draftShowWindowHotkey = $state("Alt+Shift+G");
  let draftSpeechHotkey = $state(DEFAULT_SPEECH_HOTKEY);
  let draftDesktopControlEnabled = $state(true);
  let draftAssetFetchAllowedOriginsText = $state("");
  let draftBrowserControlEnabled = $state(false);
  let draftPageAgentEnabled = $state(false);
  let draftPageAgentStartUrl = $state("about:blank");
  let draftFileAccess = $state<FileAccessSettings>(
    cloneFileAccessSettings(DEFAULT_FILE_ACCESS_SETTINGS),
  );
  let draftShellAccess = $state<ShellAccessSettings>(
    cloneShellAccessSettings(DEFAULT_SHELL_ACCESS_SETTINGS),
  );
  let draftChatTtsMode = $state<ChatTtsMode>("auto");
  let draftOpenPetsEnabled = $state(false);
  let draftOpenPetsPetId = $state<string>("");
  let draftOpenPetsReactToSpeech = $state(true);
  let draftOpenPetsShowMessages = $state(false);
  let openPetsStatus = $state<OpenPetsStatusResult | null>(null);
  let openPetsPets = $state<OpenPetsPetListItem[]>([]);
  let openPetsDefaultPetId = $state<string | null>(null);
  let openPetsCatalogBusy = $state(false);
  let draftSpeech = $state<SpeechSettings>({ ...DEFAULT_SPEECH_SETTINGS });
  let draftUiSoundEnabled = $state(true);
  let draftUiSoundTheme = $state<UiSoundTheme>("soft");
  let draftUiSoundVolume = $state(0.2);
  let draftReduceMotion = $state(false);
  let draftSpeechVisualizerEnabled = $state(true);
  let draftLocalAgentEnabled = $state(false);
  let draftLocalAgentProviderSource = $state<LocalAgentProviderSource>("aurago");
  let draftLocalAgentAuragoProviderId = $state("");
  let draftLocalAgentLocalName = $state("");
  let draftLocalAgentLocalBaseUrl = $state("");
  let draftLocalAgentLocalApiKey = $state("");
  let draftLocalAgentLocalModel = $state("");
  let draftLocalAgentOllamaBaseUrl = $state(DEFAULT_OLLAMA_BASE_URL);
  let draftLocalAgentOllamaModel = $state("");
  let draftLocalAgentMaxSteps = $state(DEFAULT_LOCAL_AGENT_SETTINGS.maxSteps);
  let ollamaModelOptions = $state<string[]>([]);
  let ollamaModelsLoading = $state(false);
  let ollamaModelsError = $state("");
  let deviceId = $state<string | null>(null);
  let hostInfo = $state<HostInfo | null>(null);
  let dirty = $state(false);
  let saving = $state(false);
  let sectionSearch = $state("");
  let updateCheckBusy = $state(false);

  let backButtonEl = $state<HTMLButtonElement | null>(null);

  let apiKeyInput = $state("");
  let apiKeyStored = $state(false);
  let apiKeyBusy = $state(false);
  let apiKeyMessage = $state("");
  let apiKeyMessageTone = $state<"success" | "error" | "">("");

  let xaiApiKeyInput = $state("");
  let xaiApiKeyStored = $state(false);
  let xaiApiKeyBusy = $state(false);
  let xaiApiKeyMessage = $state("");
  let xaiApiKeyMessageTone = $state<"success" | "error" | "">("");
  let grokVoiceCatalog = $state<GrokVoiceOption[]>(
    mergeGrokVoiceOptions([], DEFAULT_GROK_VOICE_NAME),
  );
  let grokVoicesLoading = $state(false);
  let grokVoicesMessage = $state("");

  let mistralApiKeyInput = $state("");
  let mistralApiKeyStored = $state(false);
  let mistralApiKeyBusy = $state(false);
  let mistralApiKeyMessage = $state("");
  let mistralApiKeyMessageTone = $state<"success" | "error" | "">("");
  let mistralVoiceCatalog = $state<MistralVoiceOption[]>([]);
  let mistralVoicesLoading = $state(false);
  let mistralVoicesMessage = $state("");

  let browserTestBusy = $state(false);
  let browserTestMessage = $state("");
  let browserTestTone = $state<"success" | "error" | "">("");

  const sections = $derived(
    (
      [
        ["connection", "settings.section.connection.label", "settings.section.connection.hint"],
        ["device", "settings.section.device.label", "settings.section.device.hint"],
        ["appearance", "settings.section.appearance.label", "settings.section.appearance.hint"],
        ["openpets", "settings.section.openpets.label", "settings.section.openpets.hint"],
        ["language", "settings.section.language.label", "settings.section.language.hint"],
        ["desktop", "settings.section.desktop.label", "settings.section.desktop.hint"],
        ["files", "settings.section.files.label", "settings.section.files.hint"],
        ["shell", "settings.section.shell.label", "settings.section.shell.hint"],
        ["speech", "settings.section.speech.label", "settings.section.speech.hint"],
        [
          "llmProviders",
          "settings.section.llmProviders.label",
          "settings.section.llmProviders.hint",
        ],
        ["localAgent", "settings.section.localAgent.label", "settings.section.localAgent.hint"],
        ["about", "settings.section.about.label", "settings.section.about.hint"],
      ] as const
    ).map(([id, labelKey, hintKey]) => ({
      id: id as SettingsSection,
      label: $i18n(labelKey),
      hint: $i18n(hintKey),
    })),
  );

  const filteredSections = $derived.by(() => {
    const query = sectionSearch.trim().toLowerCase();
    if (!query) {
      return sections;
    }
    return sections.filter(
      (section) =>
        section.label.toLowerCase().includes(query) || section.hint.toLowerCase().includes(query),
    );
  });

  const serverOrigin = $derived.by(() => {
    try {
      return getWsOrigin(normalizeServerUrl(draftUrl));
    } catch {
      return getTranslateFn()("common.emDash");
    }
  });

  const isSecureServer = $derived(/^wss:/i.test(normalizeServerUrl(draftUrl)));

  const uiSoundVolumePercent = $derived(Math.round(draftUiSoundVolume * 100));

  const speechAgentConflict = $derived(
    draftSpeech.enabled && draftSpeech.agentMode && !draftSpeech.autoSendToAuraGo,
  );

  const isGeminiSpeechSelected = $derived(isGeminiSpeechProvider(draftSpeech.provider));
  const isGrokSpeechSelected = $derived(isGrokSpeechProvider(draftSpeech.provider));
  const isMistralSpeechSelected = $derived(isMistralSpeechProvider(draftSpeech.provider));
  const isCloudRealtimeSpeechSelected = $derived(
    speechProviderIsCloudRealtime(draftSpeech.provider),
  );
  const grokVoiceSelectOptions = $derived(
    mergeGrokVoiceOptions(grokVoiceCatalog, draftSpeech.voiceName),
  );
  const isHybridSpeechSelected = $derived(draftSpeech.provider === "hybrid");
  const isOfflineSpeechSelected = $derived(draftSpeech.provider === "offline");
  const usesLocalAsr = $derived(isHybridSpeechSelected || isOfflineSpeechSelected);
  const usesPiperTts = $derived(
    (isOfflineSpeechSelected && draftSpeech.offlineTtsBackend === "piper") ||
      (isHybridSpeechSelected && draftSpeech.hybridTtsBackend === "piper"),
  );
  const isSupertonicSelected = $derived(
    (isOfflineSpeechSelected && draftSpeech.offlineTtsBackend === "supertonic") ||
      (isHybridSpeechSelected && draftSpeech.hybridTtsBackend === "supertonic"),
  );
  const recommendedLocalAsrModel = $derived(defaultLocalAsrModelForAppLocale(draftLocale));
  const draftSpeechLanguage = $derived(speechLanguageForAppLocale(draftLocale));
  const hybridTtsVoiceOptions = $derived(edgeTtsVoicesForSpeechLanguage(draftSpeechLanguage));
  const offlineTtsVoiceOptions = $derived(piperVoicesForSpeechLanguage(draftSpeechLanguage));
  const supertonicVoiceOptions = $derived(supertonicVoices());
  const supertonicLangCode = $derived(supertonicLangForSpeechLanguage(draftSpeechLanguage));
  const showLocalAsrModelHint = $derived(
    usesLocalAsr && draftSpeech.localAsrModel !== recommendedLocalAsrModel,
  );

  const speechSubSections = $derived.by(() => {
    const items: { id: SpeechSubSection; labelKey: MessageKey }[] = [
      { id: "provider", labelKey: "settings.speech.subsection.provider" },
    ];
    if (draftSpeech.enabled && usesLocalAsr) {
      items.push({ id: "asr", labelKey: "settings.speech.subsection.asr" });
    }
    if (draftSpeech.enabled && (isHybridSpeechSelected || isOfflineSpeechSelected)) {
      items.push({ id: "tts", labelKey: "settings.speech.subsection.tts" });
    }
    if (draftSpeech.enabled && (isCloudRealtimeSpeechSelected || isMistralSpeechSelected)) {
      items.push({ id: "tests", labelKey: "settings.speech.subsection.tests" });
    }
    return items;
  });

  let asrStatus: SpeechAsrStatus | null = $state(null);
  let asrStatusLoading = $state(false);
  let asrDownloading = $state(false);
  let asrDownloadProgress = $state(0);
  let asrDownloadPhase = $state<"downloading" | "extracting" | "complete" | "error" | null>(null);
  let asrDownloadError = $state<string | null>(null);
  let ttsStatus: SpeechTtsStatus | null = $state(null);
  let ttsStatusLoading = $state(false);
  let supertonicStatus: SpeechSupertonicStatus | null = $state(null);
  let supertonicStatusLoading = $state(false);
  let supertonicDownloading = $state(false);
  let supertonicDownloadProgress = $state(0);
  let supertonicDownloadError = $state<string | null>(null);
  let ttsDownloading = $state(false);
  let ttsDownloadProgress = $state(0);
  let ttsDownloadPhase = $state<"downloading" | "extracting" | "complete" | "error" | null>(null);
  let ttsDownloadError = $state<string | null>(null);
  let ttsTestSampleText = $state(localTtsTestPhraseForAppLocale("system"));
  let ttsTestBusy = $state(false);
  let mistralTtsTestBusy = $state(false);
  let mistralTtsTestMessage = $state("");
  let mistralTtsTestTone = $state<"success" | "error">("success");
  let ttsTestMessage = $state("");
  let ttsTestTone = $state<"success" | "error" | "">("");

  function connectionLabel(status: ConnectionStatus): string {
    return $i18n(`connection.status.${status}` as MessageKey);
  }

  function sessionLabel(status: SessionStatus): string {
    return $i18n(`session.status.${status}` as MessageKey);
  }

  const fileReadRequested = $derived(
    draftFileAccess.enabled && draftFileAccess.roots.some((root) => root.readEnabled),
  );
  const fileWriteRequested = $derived(
    draftFileAccess.enabled && draftFileAccess.roots.some((root) => root.writeEnabled),
  );
  const fileReadNegotiated = $derived(hasAdvertisedFileRead(advertisedCapabilities));
  const fileWriteNegotiated = $derived(hasAdvertisedFileWrite(advertisedCapabilities));
  const fileNegotiationMismatch = $derived(
    (fileReadRequested && !fileReadNegotiated) || (fileWriteRequested && !fileWriteNegotiated),
  );

  const shellConfiguredLocally = $derived(
    draftShellAccess.enabled && draftShellAccess.allowedCwds.length > 0,
  );
  const shellNegotiated = $derived(hasAdvertisedShellExec(advertisedCapabilities));
  const shellNegotiationMismatch = $derived(shellConfiguredLocally && !shellNegotiated);

  const shellOptions = $derived(
    draftShellAccess.shells.length > 0
      ? draftShellAccess.shells
      : DEFAULT_SHELL_ACCESS_SETTINGS.shells,
  );

  function themeIcon(mode: ThemeMode): string {
    if (mode === "system") return "◐";
    if (mode === "light") return "☀";
    return "☾";
  }

  const UI_THEME_LIST = UI_THEMES;

  /** Drei Vorschau-Farbpunkte je Theme für die Galerie. */
  const UI_THEME_PREVIEW: Record<UiTheme, [string, string, string]> = {
    aurora: ["#8b5cf6", "#22d3ee", "#34d399"],
    minimal: ["#0b0b0d", "#52525b", "#f4f4f5"],
    blossom: ["#f472b6", "#c084fc", "#fbbf24"],
    cyberpunk: ["#00f0ff", "#ff4500", "#faff00"],
    papyrus: ["#5e3c20", "#c9a227", "#e9dec4"],
    chaos: ["#7e22ce", "#9d174d", "#0f766e"],
    blackgloss: ["#050506", "#2a2b31", "#c9ccd6"],
    radioactive: ["#0a1402", "#39ff14", "#e8ff00"],
  };

  function selectUiTheme(next: UiTheme, event?: MouseEvent): void {
    const apply = () => {
      draftUiTheme = next;
      // Sound-Set automatisch koppeln (danach manuell änderbar).
      draftUiSoundTheme = UI_THEME_SOUND[next];
      // Live-Vorschau sofort anwenden.
      applyUiTheme(next);
      markDirty();
    };
    // Same theme again: nothing to reveal, and a view transition would swallow clicks while it runs.
    if (next === draftUiTheme) {
      apply();
      return;
    }
    // The new theme spreads from the clicked card (instant without the API or with reduced motion).
    runThemeTransition(apply, event ? originFromEvent(event) : null);
  }

  $effect(() => {
    if (initialSection) {
      activeSection = initialSection;
    }
  });

  // A new section starts at the top, not at the scroll offset of the previous one.
  $effect(() => {
    void activeSection;
    if (settingsContentEl) settingsContentEl.scrollTop = 0;
  });

  $effect(() => {
    if (!speechSubSections.some((section) => section.id === speechSubSection)) {
      speechSubSection = "provider";
    }
  });

  $effect(() => {
    if (!dirty) {
      draftUrl = serverUrl;
      draftTheme = theme;
      draftUiTheme = uiTheme;
      draftLocale = locale;
      draftMinimizeToTray = minimizeToTray;
      draftShowWindowHotkey = showWindowHotkey;
      draftSpeechHotkey = speechHotkey;
      draftDesktopControlEnabled = desktopControlEnabled;
      draftAssetFetchAllowedOriginsText = assetFetchAllowedOrigins.join("\n");
      draftBrowserControlEnabled = browserControlEnabled;
      draftPageAgentEnabled = pageAgentEnabled;
      draftPageAgentStartUrl = pageAgentStartUrl;
      draftFileAccess = cloneFileAccessSettings(fileAccess);
      draftShellAccess = cloneShellAccessSettings(shellAccess);
      draftChatTtsMode = chatTtsMode;
      draftOpenPetsEnabled = openPets.enabled;
      draftOpenPetsPetId = openPets.petId ?? "";
      draftOpenPetsReactToSpeech = openPets.reactToSpeech;
      draftOpenPetsShowMessages = openPets.showMessages;
      draftSpeech = { ...DEFAULT_SPEECH_SETTINGS, ...speech };
      draftUiSoundEnabled = uiSounds.enabled;
      draftUiSoundTheme = uiSounds.theme;
      draftUiSoundVolume = uiSounds.volume;
      draftReduceMotion = reduceMotion;
      draftSpeechVisualizerEnabled = speechVisualizerEnabled;
      draftLocalAgentEnabled = localAgent.enabled;
      draftLocalAgentProviderSource = localAgent.providerSource;
      draftLocalAgentAuragoProviderId = localAgent.auragoProviderId ?? "";
      draftLocalAgentLocalName = localAgent.localProvider?.name ?? "";
      draftLocalAgentLocalBaseUrl = localAgent.localProvider?.baseUrl ?? "";
      draftLocalAgentLocalApiKey = localAgent.localProvider?.apiKey ?? "";
      draftLocalAgentLocalModel = localAgent.localProvider?.model ?? "";
      draftLocalAgentOllamaBaseUrl = localAgent.ollamaProvider?.baseUrl ?? DEFAULT_OLLAMA_BASE_URL;
      draftLocalAgentOllamaModel = localAgent.ollamaProvider?.model ?? "";
      draftLocalAgentMaxSteps = localAgent.maxSteps;
      // Prefer prop over draftLocale so this effect does not re-run on radio clicks.
      ttsTestSampleText = localTtsTestPhraseForAppLocale(locale);
    }
  });

  $effect(() => {
    void loadDeviceId(serverUrl).then((id) => {
      deviceId = id;
    });
    void collectHostInfo()
      .then((info) => {
        hostInfo = info;
      })
      .catch(() => {
        hostInfo = null;
      });
  });

  $effect(() => {
    if (activeSection !== "openpets") {
      return;
    }
    void refreshOpenPetsPanel();
  });

  $effect(() => {
    if (activeSection !== "localAgent") {
      return;
    }
    if (!wsSend || !sessionId || $providersState.providers.length > 0) {
      return;
    }
    void fetchConfigProvidersList(wsSend, sessionId).catch(() => {
      // Provider list is optional here; the manual provider-id field still works.
    });
  });

  async function refreshOpenPetsPanel(): Promise<void> {
    openPetsCatalogBusy = true;
    try {
      const [status, catalog] = await Promise.all([fetchOpenPetsStatus(), fetchOpenPetsPets()]);
      openPetsStatus = status;
      openPetsDefaultPetId = catalog.defaultPetId ?? null;
      openPetsPets = catalog.pets.filter((pet) => !pet.broken);
    } catch {
      openPetsStatus = {
        reachable: false,
        enabled: draftOpenPetsEnabled,
        unavailableReason: "OpenPets desktop app or local IPC is unavailable.",
      };
      openPetsPets = [];
      openPetsDefaultPetId = null;
    } finally {
      openPetsCatalogBusy = false;
    }
  }

  $effect(() => {
    void refreshApiKeyStatus();
  });

  $effect(() => {
    if (!usesLocalAsr || !draftSpeech.enabled) {
      asrStatus = null;
      return;
    }
    void refreshAsrStatus(draftSpeech.localAsrModel);
  });

  $effect(() => {
    if (!usesPiperTts || !draftSpeech.enabled) {
      ttsStatus = null;
      return;
    }
    void refreshTtsStatus(draftSpeech.offlineTtsVoice);
  });

  $effect(() => {
    if (!isSupertonicSelected || !draftSpeech.enabled) {
      supertonicStatus = null;
      return;
    }
    void refreshSupertonicStatus();
  });

  $effect(() => {
    if (!usesPiperTts || !draftSpeech.enabled) {
      return;
    }
    const preferred = draftSpeech.offlineTtsVoice;
    const language = draftSpeechLanguage;
    void resolveReadyPiperVoice(language, preferred).then((ready) => {
      if (ready && ready !== draftSpeech.offlineTtsVoice) {
        draftSpeech = { ...draftSpeech, offlineTtsVoice: ready };
        markDirty();
      }
    });
  });

  async function refreshAsrStatus(model: LocalAsrModel): Promise<void> {
    asrStatusLoading = true;
    try {
      asrStatus = await speechAsrStatus(model);
    } catch {
      asrStatus = null;
    } finally {
      asrStatusLoading = false;
    }
  }

  async function ensureAsrModelDownload(model: LocalAsrModel): Promise<void> {
    if (asrDownloading) return;

    await refreshAsrStatus(model);
    if (asrStatus?.ready) return;

    asrDownloading = true;
    asrDownloadProgress = 0;
    asrDownloadPhase = "downloading";
    asrDownloadError = null;

    const unlisten = await listenSpeechModelDownload((progress) => {
      if (progress.model_id !== model) return;
      asrDownloadProgress = progress.progress;
      asrDownloadPhase = progress.phase;
      if (progress.phase === "error" && progress.message) {
        asrDownloadError = progress.message;
      }
    });

    try {
      await downloadSpeechAsrModel(model);
      await refreshAsrStatus(model);
      if (asrStatus?.ready) {
        asrDownloadError = null;
        asrDownloadPhase = "complete";
      }
    } catch (error) {
      await refreshAsrStatus(model);
      if (asrStatus?.ready) {
        asrDownloadError = null;
        asrDownloadPhase = "complete";
      } else {
        asrDownloadError = error instanceof Error ? error.message : String(error);
        asrDownloadPhase = "error";
      }
    } finally {
      asrDownloading = false;
      unlisten();
    }
  }

  async function handleLocalAsrModelChange(model: LocalAsrModel): Promise<void> {
    markDirty();
    await ensureAsrModelDownload(model);
  }

  async function refreshTtsStatus(voice: string): Promise<void> {
    ttsStatusLoading = true;
    try {
      ttsStatus = await speechTtsStatus(voice);
    } catch {
      ttsStatus = null;
    } finally {
      ttsStatusLoading = false;
    }
  }

  async function refreshSupertonicStatus(): Promise<void> {
    supertonicStatusLoading = true;
    try {
      supertonicStatus = await speechSupertonicStatus();
    } catch {
      supertonicStatus = null;
    } finally {
      supertonicStatusLoading = false;
    }
  }

  async function ensureSupertonicDownload(): Promise<void> {
    if (supertonicDownloading) return;

    await refreshSupertonicStatus();
    if (supertonicStatus?.ready) return;

    supertonicDownloading = true;
    supertonicDownloadProgress = 0;
    supertonicDownloadError = null;

    const unlisten = await listenSpeechModelDownload((progress) => {
      if (progress.model_id !== "supertonic_3") return;
      supertonicDownloadProgress = progress.progress;
      if (progress.phase === "error" && progress.message) {
        supertonicDownloadError = progress.message;
      }
    });

    try {
      await downloadSpeechTtsModel("supertonic_3");
      await refreshSupertonicStatus();
      if (supertonicStatus?.ready) {
        supertonicDownloadError = null;
      }
    } catch (error) {
      await refreshSupertonicStatus();
      if (supertonicStatus?.ready) {
        supertonicDownloadError = null;
      } else {
        supertonicDownloadError = error instanceof Error ? error.message : String(error);
      }
    } finally {
      supertonicDownloading = false;
      unlisten();
    }
  }

  async function ensurePiperVoiceDownload(voice: string): Promise<void> {
    if (ttsDownloading) return;

    await refreshTtsStatus(voice);
    if (ttsStatus?.ready) return;

    const candidates = piperVoiceCandidateOrder(draftSpeechLanguage, voice);
    if (candidates.length === 0) {
      return;
    }

    ttsDownloading = true;
    ttsDownloadProgress = 0;
    ttsDownloadPhase = "downloading";
    ttsDownloadError = null;

    let activeVoice = candidates[0] ?? voice;
    const unlisten = await listenSpeechModelDownload((progress) => {
      if (progress.model_id !== activeVoice) return;
      ttsDownloadProgress = progress.progress;
      ttsDownloadPhase = progress.phase;
      if (progress.phase === "error" && progress.message) {
        ttsDownloadError = progress.message;
      }
    });

    try {
      for (const candidate of candidates) {
        activeVoice = candidate;
        await refreshTtsStatus(candidate);
        if (ttsStatus?.ready) {
          if (candidate !== draftSpeech.offlineTtsVoice) {
            draftSpeech = { ...draftSpeech, offlineTtsVoice: candidate };
            markDirty();
          }
          ttsDownloadError = null;
          ttsDownloadPhase = "complete";
          return;
        }

        ttsDownloadProgress = 0;
        ttsDownloadPhase = "downloading";
        ttsDownloadError = null;

        try {
          await downloadSpeechPiperVoice(candidate);
        } catch (error) {
          ttsDownloadError = error instanceof Error ? error.message : String(error);
          ttsDownloadPhase = "error";
          continue;
        }

        await refreshTtsStatus(candidate);
        if (ttsStatus?.ready) {
          if (candidate !== draftSpeech.offlineTtsVoice) {
            draftSpeech = { ...draftSpeech, offlineTtsVoice: candidate };
            markDirty();
          }
          ttsDownloadError = null;
          ttsDownloadPhase = "complete";
          return;
        }
      }
    } finally {
      ttsDownloading = false;
      unlisten();
    }
  }

  async function handleOfflineTtsVoiceChange(voice: string): Promise<void> {
    draftSpeech = { ...draftSpeech, offlineTtsVoice: voice };
    markDirty();
    await ensurePiperVoiceDownload(voice);
  }

  async function refreshApiKeyStatus(): Promise<void> {
    apiKeyStored = await hasGeminiApiKey();
    if (!apiKeyInput.trim()) {
      const stored = await loadGeminiApiKey();
      if (stored) {
        apiKeyInput = "";
      }
    }
    xaiApiKeyStored = await hasXaiApiKey();
    if (isGrokSpeechProvider(draftSpeech.provider) && xaiApiKeyStored) {
      void refreshGrokVoiceCatalog();
    }
    mistralApiKeyStored = await hasMistralApiKey();
    if (isMistralSpeechProvider(draftSpeech.provider) && mistralApiKeyStored) {
      void refreshMistralVoiceCatalog();
    }
  }

  async function refreshMistralVoiceCatalog(): Promise<void> {
    if (!isDesktopShell()) {
      mistralVoiceCatalog = [];
      return;
    }
    mistralVoicesLoading = true;
    mistralVoicesMessage = "";
    try {
      if (!(await hasMistralApiKey())) {
        mistralVoiceCatalog = [];
        mistralVoicesMessage = $i18n("settings.speech.mistralVoices.needKey");
        return;
      }
      mistralVoiceCatalog = await listMistralVoices();
      mistralVoicesMessage = $i18n("settings.speech.mistralVoices.loaded", {
        count: String(mistralVoiceCatalog.length),
      });
    } catch (error) {
      mistralVoiceCatalog = [];
      const detail = error instanceof Error ? error.message : String(error);
      mistralVoicesMessage = detail.trim()
        ? `${$i18n("settings.speech.mistralVoices.loadFailed")} ${detail.trim()}`
        : $i18n("settings.speech.mistralVoices.loadFailed");
    } finally {
      mistralVoicesLoading = false;
    }
  }

  async function refreshGrokVoiceCatalog(): Promise<void> {
    if (!isDesktopShell()) {
      grokVoiceCatalog = mergeGrokVoiceOptions([], draftSpeech.voiceName);
      return;
    }
    grokVoicesLoading = true;
    grokVoicesMessage = "";
    try {
      if (!(await hasXaiApiKey())) {
        grokVoiceCatalog = mergeGrokVoiceOptions([], draftSpeech.voiceName);
        grokVoicesMessage = $i18n("settings.speech.grokVoices.needKey");
        return;
      }
      const remote = await listXaiTtsVoices();
      grokVoiceCatalog = mergeGrokVoiceOptions(remote, draftSpeech.voiceName);
      grokVoicesMessage = $i18n("settings.speech.grokVoices.loaded", {
        count: String(grokVoiceCatalog.length),
      });
    } catch (error) {
      grokVoiceCatalog = mergeGrokVoiceOptions([], draftSpeech.voiceName);
      const detail = error instanceof Error ? error.message : String(error ?? "");
      grokVoicesMessage = detail.trim()
        ? `${$i18n("settings.speech.grokVoices.loadFailed")} ${detail.trim()}`
        : $i18n("settings.speech.grokVoices.loadFailed");
    } finally {
      grokVoicesLoading = false;
    }
  }

  function setXaiApiKeyFeedback(key: MessageKey, tone: "success" | "error"): void {
    xaiApiKeyMessage = $i18n(key);
    xaiApiKeyMessageTone = tone;
  }

  async function handleSaveXaiApiKey(): Promise<void> {
    const trimmed = xaiApiKeyInput.trim();
    if (!trimmed) {
      setXaiApiKeyFeedback("settings.speech.xaiApiKey.error.empty", "error");
      return;
    }

    xaiApiKeyBusy = true;
    try {
      await saveXaiApiKey(trimmed);
      xaiApiKeyStored = true;
      xaiApiKeyInput = "";
      setXaiApiKeyFeedback("settings.speech.xaiApiKey.success.saved", "success");
    } catch {
      setXaiApiKeyFeedback("settings.speech.xaiApiKey.error.saveFailed", "error");
    } finally {
      xaiApiKeyBusy = false;
    }
  }

  async function handleRemoveXaiApiKey(): Promise<void> {
    xaiApiKeyBusy = true;
    try {
      await clearXaiApiKey();
      xaiApiKeyStored = false;
      xaiApiKeyInput = "";
      setXaiApiKeyFeedback("settings.speech.xaiApiKey.success.removed", "success");
    } catch {
      setXaiApiKeyFeedback("settings.speech.xaiApiKey.error.removeFailed", "error");
    } finally {
      xaiApiKeyBusy = false;
    }
  }

  async function handleTestXaiApiKey(): Promise<void> {
    xaiApiKeyBusy = true;
    setXaiApiKeyFeedback("settings.speech.xaiApiKey.testing", "success");
    try {
      if (xaiApiKeyInput.trim()) {
        await saveXaiApiKey(xaiApiKeyInput.trim());
        xaiApiKeyStored = true;
        xaiApiKeyInput = "";
      }
      if (!(await hasXaiApiKey())) {
        setXaiApiKeyFeedback("settings.speech.xaiApiKey.error.testNoKey", "error");
        return;
      }
      // Local-only by default: does not call xAI (avoids 429 from repeated test clicks).
      // Network check only if Shift is held while clicking would need a separate control;
      // keep simple: no network here.
      const message = await testGrokConnection(
        { ...draftSpeech, provider: "grok_voice" },
        { network: false },
      );
      xaiApiKeyMessage = message;
      xaiApiKeyMessageTone = "success";
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : typeof error === "string" ? error : "";
      const lower = detail.toLowerCase();
      if (lower.includes("429") || lower.includes("rate-limit") || lower.includes("too many")) {
        xaiApiKeyMessage = detail.trim() || $i18n("settings.speech.xaiApiKey.error.rateLimited");
      } else {
        xaiApiKeyMessage = detail.trim()
          ? `${$i18n("settings.speech.xaiApiKey.error.testFailed")} ${detail.trim()}`
          : $i18n("settings.speech.xaiApiKey.error.testFailed");
      }
      xaiApiKeyMessageTone = "error";
    } finally {
      xaiApiKeyBusy = false;
    }
  }

  async function handleTestXaiApiKeyNetwork(): Promise<void> {
    xaiApiKeyBusy = true;
    setXaiApiKeyFeedback("settings.speech.xaiApiKey.testing", "success");
    try {
      if (!(await hasXaiApiKey())) {
        setXaiApiKeyFeedback("settings.speech.xaiApiKey.error.testNoKey", "error");
        return;
      }
      const message = await testGrokConnection(
        { ...draftSpeech, provider: "grok_voice" },
        { network: true },
      );
      xaiApiKeyMessage = message;
      xaiApiKeyMessageTone = "success";
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : typeof error === "string" ? error : "";
      xaiApiKeyMessage = detail.trim() || $i18n("settings.speech.xaiApiKey.error.testFailed");
      xaiApiKeyMessageTone = "error";
    } finally {
      xaiApiKeyBusy = false;
    }
  }

  function setMistralApiKeyFeedback(key: MessageKey, tone: "success" | "error"): void {
    mistralApiKeyMessage = $i18n(key);
    mistralApiKeyMessageTone = tone;
  }

  async function handleSaveMistralApiKey(): Promise<void> {
    const trimmed = mistralApiKeyInput.trim();
    if (!trimmed) {
      setMistralApiKeyFeedback("settings.speech.mistralApiKey.error.empty", "error");
      return;
    }
    mistralApiKeyBusy = true;
    try {
      await saveMistralApiKey(trimmed);
      mistralApiKeyStored = true;
      mistralApiKeyInput = "";
      setMistralApiKeyFeedback("settings.speech.mistralApiKey.success.saved", "success");
      void refreshMistralVoiceCatalog();
    } catch {
      setMistralApiKeyFeedback("settings.speech.mistralApiKey.error.saveFailed", "error");
    } finally {
      mistralApiKeyBusy = false;
    }
  }

  async function handleRemoveMistralApiKey(): Promise<void> {
    mistralApiKeyBusy = true;
    try {
      await clearMistralApiKey();
      mistralApiKeyStored = false;
      mistralApiKeyInput = "";
      setMistralApiKeyFeedback("settings.speech.mistralApiKey.success.removed", "success");
    } catch {
      setMistralApiKeyFeedback("settings.speech.mistralApiKey.error.removeFailed", "error");
    } finally {
      mistralApiKeyBusy = false;
    }
  }

  async function handleTestMistralApiKey(network: boolean): Promise<void> {
    mistralApiKeyBusy = true;
    setMistralApiKeyFeedback("settings.speech.mistralApiKey.testing", "success");
    try {
      if (mistralApiKeyInput.trim()) {
        await saveMistralApiKey(mistralApiKeyInput.trim());
        mistralApiKeyStored = true;
        mistralApiKeyInput = "";
      }
      if (!(await hasMistralApiKey())) {
        setMistralApiKeyFeedback("settings.speech.mistralApiKey.error.testNoKey", "error");
        return;
      }
      const result = await testMistralApiKey({ network });
      mistralApiKeyMessage = result.message;
      mistralApiKeyMessageTone = "success";
      void refreshMistralVoiceCatalog();
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : typeof error === "string" ? error : "";
      mistralApiKeyMessage =
        detail.trim() || $i18n("settings.speech.mistralApiKey.error.testFailed");
      mistralApiKeyMessageTone = "error";
    } finally {
      mistralApiKeyBusy = false;
    }
  }

  function handleAppLocaleChange(next: UiLocaleSetting): void {
    // Mark dirty first so the props→draft sync effect cannot overwrite the choice.
    dirty = true;
    draftLocale = next;
    void applyLocaleSetting(next);
    draftSpeech = applySpeechLocaleDefaults(
      {
        ...draftSpeech,
        localAsrModel: defaultLocalAsrModelForAppLocale(next),
      },
      next,
    );
    ttsTestSampleText = localTtsTestPhraseForAppLocale(next);
    if (usesLocalAsr) {
      void refreshAsrStatus(draftSpeech.localAsrModel);
    }
    if (usesPiperTts) {
      void refreshTtsStatus(draftSpeech.offlineTtsVoice);
    }
    if (isSupertonicSelected) {
      void refreshSupertonicStatus();
    }
  }

  function markDirty(): void {
    dirty = true;
  }

  function applyPreset(url: string): void {
    draftUrl = url;
    markDirty();
  }

  function buildSavePayload(): SettingsSavePayload {
    return {
      serverUrl: normalizeServerUrl(draftUrl.trim()),
      theme: draftTheme,
      uiTheme: draftUiTheme,
      locale: draftLocale,
      speech: { ...draftSpeech },
      uiSounds: {
        enabled: draftUiSoundEnabled,
        theme: draftUiSoundTheme,
        volume: draftUiSoundVolume,
      },
      minimizeToTray: draftMinimizeToTray,
      showWindowHotkey: draftShowWindowHotkey.trim(),
      speechHotkey: draftSpeechHotkey.trim(),
      desktopControlEnabled: draftDesktopControlEnabled,
      assetFetchAllowedOrigins: draftAssetFetchAllowedOriginsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      browserControlEnabled: draftBrowserControlEnabled,
      pageAgentEnabled: draftPageAgentEnabled,
      pageAgentStartUrl: normalizePageAgentStartUrl(draftPageAgentStartUrl),
      fileAccess: cloneFileAccessSettings(draftFileAccess),
      shellAccess: cloneShellAccessSettings(draftShellAccess),
      chatTtsMode: draftChatTtsMode,
      openPets: {
        enabled: draftOpenPetsEnabled,
        petId: draftOpenPetsPetId.trim() || null,
        reactToSpeech: draftOpenPetsReactToSpeech,
        showMessages: draftOpenPetsShowMessages,
      },
      reduceMotion: draftReduceMotion,
      speechVisualizerEnabled: draftSpeechVisualizerEnabled,
      localAgent: buildLocalAgentDraft(),
    };
  }

  function buildLocalAgentDraft(): LocalAgentSettings {
    const trimmedProviderId = draftLocalAgentAuragoProviderId.trim();
    const localProvider = {
      name: draftLocalAgentLocalName.trim(),
      baseUrl: draftLocalAgentLocalBaseUrl.trim(),
      apiKey: draftLocalAgentLocalApiKey,
      model: draftLocalAgentLocalModel.trim(),
    };
    const hasLocalProvider =
      localProvider.name || localProvider.baseUrl || localProvider.model || localProvider.apiKey;
    const ollamaProvider = {
      baseUrl: draftLocalAgentOllamaBaseUrl.trim() || DEFAULT_OLLAMA_BASE_URL,
      model: draftLocalAgentOllamaModel.trim(),
    };
    const hasOllamaProvider = ollamaProvider.model.length > 0;
    return {
      enabled: draftLocalAgentEnabled,
      providerSource: draftLocalAgentProviderSource,
      ...(trimmedProviderId ? { auragoProviderId: trimmedProviderId } : {}),
      ...(hasLocalProvider ? { localProvider } : {}),
      ...(hasOllamaProvider ? { ollamaProvider } : {}),
      maxSteps: draftLocalAgentMaxSteps,
    };
  }

  async function loadOllamaModels(): Promise<void> {
    ollamaModelsError = "";
    ollamaModelsLoading = true;
    try {
      const base = (draftLocalAgentOllamaBaseUrl.trim() || DEFAULT_OLLAMA_BASE_URL).replace(
        /\/+$/,
        "",
      );
      const root = base.endsWith("/v1") ? base.slice(0, -3) : base;
      const response = await fetch(`${root}/api/tags`);
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      const data = (await response.json()) as { models?: Array<{ name?: string }> };
      const names = (data.models ?? [])
        .map((entry) => (typeof entry?.name === "string" ? entry.name : ""))
        .filter((name) => name.length > 0);
      ollamaModelOptions = names;
      if (names.length === 0) {
        ollamaModelsError = $i18n("settings.localAgent.ollama.loadModels.empty");
      }
    } catch {
      ollamaModelOptions = [];
      ollamaModelsError = $i18n("settings.localAgent.ollama.loadModels.error");
    } finally {
      ollamaModelsLoading = false;
    }
  }

  function discardChanges(): void {
    // Live-Vorschau des Themes zurücksetzen.
    applyUiTheme(uiTheme);
    applyTheme(theme);
    dirty = false;
  }

  async function save(): Promise<void> {
    if (!dirty || saving) {
      return;
    }

    saving = true;
    try {
      await onSave?.(buildSavePayload());
      dirty = false;
      toastService.show({
        type: "success",
        message: $i18n("settings.saveSuccess"),
      });
      onBack?.();
    } catch (error) {
      console.error("[agodesk:settings] save failed", error);
      toastService.show({
        type: "error",
        message: $i18n("settings.saveError"),
      });
    } finally {
      saving = false;
    }
  }

  function truncate(value: string, max = 28): string {
    if (!value || value.length <= max) {
      return value || getTranslateFn()("common.emDash");
    }
    return `${value.slice(0, max)}…`;
  }

  function setSpeechAutoSend(enabled: boolean): void {
    draftSpeech = {
      ...draftSpeech,
      autoSendToAuraGo: enabled,
      agentMode: enabled ? false : draftSpeech.agentMode,
    };
    markDirty();
  }

  function setSpeechProvider(provider: SpeechProvider): void {
    const next: SpeechSettings = {
      ...draftSpeech,
      provider,
    };
    if (provider === "grok_voice") {
      if (!next.modelId.includes("grok-voice")) {
        next.modelId = DEFAULT_GROK_VOICE_MODEL;
      }
      const geminiVoices = GEMINI_VOICE_OPTIONS as readonly string[];
      if (geminiVoices.includes(next.voiceName) || !next.voiceName.trim()) {
        next.voiceName = DEFAULT_GROK_VOICE_NAME;
      } else {
        next.voiceName = next.voiceName.trim().toLowerCase();
      }
      void refreshGrokVoiceCatalog();
    } else if (provider === "gemini_live") {
      if (next.modelId.includes("grok-voice")) {
        next.modelId = DEFAULT_SPEECH_SETTINGS.modelId;
      }
      // Leaving Grok: reset only if current voice looks like a Grok id (lowercase builtin/custom).
      const current = next.voiceName.trim().toLowerCase();
      if (
        current &&
        !GEMINI_VOICE_OPTIONS.some((v) => v.toLowerCase() === current) &&
        (GROK_VOICE_OPTIONS as readonly string[]).includes(current)
      ) {
        next.voiceName = DEFAULT_SPEECH_SETTINGS.voiceName;
      }
    }
    draftSpeech = next;
    markDirty();
  }

  function setSpeechAgentMode(enabled: boolean): void {
    draftSpeech = {
      ...draftSpeech,
      agentMode: enabled,
      autoSendToAuraGo: enabled ? false : draftSpeech.autoSendToAuraGo,
    };
    markDirty();
  }

  async function addFileRoot(): Promise<void> {
    const picked = await pickFolderPath();
    if (!picked) {
      return;
    }

    try {
      const canonical = await canonicalizeFolderPath(picked);
      const segments = canonical.replace(/\\/g, "/").split("/").filter(Boolean);
      const label = segments[segments.length - 1] ?? canonical;
      const root: FileAccessRoot = {
        rootId: createFileAccessRootId(label),
        label,
        canonicalPath: canonical,
        pathDisplay: buildPathDisplay(canonical),
        readEnabled: true,
        writeEnabled: false,
      };
      draftFileAccess = {
        ...draftFileAccess,
        roots: [...draftFileAccess.roots, root],
      };
      markDirty();
    } catch (error) {
      console.error("[agodesk:settings] add folder failed", error);
    }
  }

  async function addShellCwd(): Promise<void> {
    const picked = await pickFolderPath();
    if (!picked) {
      return;
    }

    try {
      const canonical = await canonicalizeFolderPath(picked);
      const segments = canonical.replace(/\\/g, "/").split("/").filter(Boolean);
      const label = segments[segments.length - 1] ?? canonical;
      const cwd = buildShellCwdFromFolder(label, canonical);
      draftShellAccess = {
        ...draftShellAccess,
        allowedCwds: [...draftShellAccess.allowedCwds, cwd],
        defaultCwd: draftShellAccess.defaultCwd ?? cwd.cwdId,
      };
      markDirty();
    } catch (error) {
      console.error("[agodesk:settings] add shell cwd failed", error);
    }
  }

  function removeShellCwd(cwdId: string): void {
    const nextCwds = draftShellAccess.allowedCwds.filter((cwd) => cwd.cwdId !== cwdId);
    draftShellAccess = {
      ...draftShellAccess,
      allowedCwds: nextCwds,
      defaultCwd:
        draftShellAccess.defaultCwd === cwdId ? nextCwds[0]?.cwdId : draftShellAccess.defaultCwd,
      enabled: nextCwds.length > 0 ? draftShellAccess.enabled : false,
    };
    markDirty();
  }

  function updateShellCwdLabel(cwdId: string, label: string): void {
    draftShellAccess = {
      ...draftShellAccess,
      allowedCwds: draftShellAccess.allowedCwds.map((cwd) =>
        cwd.cwdId === cwdId ? { ...cwd, label } : cwd,
      ),
    };
    markDirty();
  }

  function onShellEnabledChange(event: Event): void {
    const checked = (event.currentTarget as HTMLInputElement).checked;
    if (checked && draftShellAccess.allowedCwds.length === 0) {
      return;
    }
    draftShellAccess = { ...draftShellAccess, enabled: checked };
    markDirty();
  }

  function removeFileRoot(rootId: string): void {
    draftFileAccess = {
      ...draftFileAccess,
      roots: draftFileAccess.roots.filter((root) => root.rootId !== rootId),
    };
    markDirty();
  }

  function updateFileRoot(
    rootId: string,
    patch: Partial<Pick<FileAccessRoot, "label" | "readEnabled" | "writeEnabled">>,
  ): void {
    draftFileAccess = {
      ...draftFileAccess,
      roots: draftFileAccess.roots.map((root) =>
        root.rootId === rootId ? { ...root, ...patch } : root,
      ),
    };
    markDirty();
  }

  function setApiKeyFeedback(key: MessageKey, tone: "success" | "error"): void {
    apiKeyMessage = $i18n(key);
    apiKeyMessageTone = tone;
  }

  async function handleSaveApiKey(): Promise<void> {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setApiKeyFeedback("settings.speech.apiKey.error.empty", "error");
      return;
    }

    apiKeyBusy = true;
    try {
      await saveGeminiApiKey(trimmed);
      apiKeyStored = true;
      apiKeyInput = "";
      setApiKeyFeedback("settings.speech.apiKey.success.saved", "success");
    } catch {
      setApiKeyFeedback("settings.speech.apiKey.error.saveFailed", "error");
    } finally {
      apiKeyBusy = false;
    }
  }

  async function handleRemoveApiKey(): Promise<void> {
    apiKeyBusy = true;
    try {
      await clearGeminiApiKey();
      apiKeyStored = false;
      apiKeyInput = "";
      setApiKeyFeedback("settings.speech.apiKey.success.removed", "success");
    } catch {
      setApiKeyFeedback("settings.speech.apiKey.error.removeFailed", "error");
    } finally {
      apiKeyBusy = false;
    }
  }

  async function handleTestApiKey(): Promise<void> {
    apiKeyBusy = true;
    setApiKeyFeedback("settings.speech.apiKey.testing", "success");
    try {
      const key = apiKeyInput.trim() || (await loadGeminiApiKey());
      if (!key) {
        setApiKeyFeedback("settings.speech.apiKey.error.testNoKey", "error");
        return;
      }
      await testGeminiConnection(draftSpeech, key);
      setApiKeyFeedback("settings.speech.apiKey.success.test", "success");
    } catch {
      setApiKeyFeedback("settings.speech.apiKey.error.testFailed", "error");
    } finally {
      apiKeyBusy = false;
    }
  }

  async function handleTestLocalTts(): Promise<void> {
    ttsTestBusy = true;
    ttsTestTone = "success";
    ttsTestMessage = $i18n("settings.speech.ttsTest.testing");
    try {
      const result = await testLocalSpeechTts(draftSpeech, ttsTestSampleText);
      if (result.ok) {
        ttsTestTone = "success";
        ttsTestMessage = $i18n("settings.speech.ttsTest.success", {
          backend: result.backend ?? $i18n("common.emDash"),
          voice: result.voice ?? $i18n("common.emDash"),
        });
        return;
      }
      ttsTestTone = "error";
      ttsTestMessage = $i18n("settings.speech.ttsTest.failed", {
        message: result.error ?? $i18n("settings.speech.ttsTest.unknownError"),
      });
    } catch (error) {
      ttsTestTone = "error";
      ttsTestMessage = $i18n("settings.speech.ttsTest.failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      ttsTestBusy = false;
    }
  }

  async function handleTestMistralTts(): Promise<void> {
    mistralTtsTestBusy = true;
    mistralTtsTestTone = "success";
    mistralTtsTestMessage = $i18n("settings.speech.mistralTtsTest.testing");
    try {
      const sample =
        ttsTestSampleText.trim() || $i18n("settings.speech.mistralTtsTest.defaultPhrase");
      const result = await testMistralSpeechTts(draftSpeech, sample);
      if (result.ok) {
        mistralTtsTestTone = "success";
        mistralTtsTestMessage = $i18n("settings.speech.mistralTtsTest.success", {
          bytes: String(result.bytes ?? 0),
        });
        if (result.playedNatively) {
          mistralTtsTestMessage += " [WinMM]";
        }
        return;
      }
      mistralTtsTestTone = "error";
      mistralTtsTestMessage = $i18n("settings.speech.mistralTtsTest.failed", {
        message: result.error ?? $i18n("settings.speech.ttsTest.unknownError"),
      });
    } catch (error) {
      mistralTtsTestTone = "error";
      mistralTtsTestMessage = $i18n("settings.speech.mistralTtsTest.failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      mistralTtsTestBusy = false;
    }
  }

  async function handleTestBrowserConnection(): Promise<void> {
    if (!isDesktopShell()) {
      browserTestTone = "error";
      browserTestMessage = $i18n("settings.desktop.browser.testUnavailable");
      return;
    }

    browserTestBusy = true;
    browserTestTone = "success";
    browserTestMessage = $i18n("settings.desktop.browser.testing");
    try {
      const result = await probeBrowserConnection({ port: 9222, auto_launch: true });
      if (!result.success) {
        browserTestTone = "error";
        browserTestMessage = $i18n("settings.desktop.browser.testFailed", {
          message: result.message,
        });
        return;
      }

      browserTestTone = "success";
      browserTestMessage = $i18n("settings.desktop.browser.testSuccess", {
        endpoint: result.endpoint ?? $i18n("common.emDash"),
        launched: result.launched ? $i18n("settings.desktop.browser.testLaunchedSuffix") : "",
      });
    } catch {
      browserTestTone = "error";
      browserTestMessage = $i18n("settings.desktop.browser.testFailed", {
        message: $i18n("settings.desktop.browser.testUnknownError"),
      });
    } finally {
      browserTestBusy = false;
    }
  }

  function handlePreviewUiSound(theme: UiSoundTheme): void {
    previewUiSoundTheme(theme);
  }

  async function handleCheckForUpdates(): Promise<void> {
    if (updateCheckBusy) {
      return;
    }

    updateCheckBusy = true;
    try {
      const result = await checkForUpdates({ silent: false });
      if (result === "upToDate") {
        toastService.show({
          type: "success",
          message: getTranslateFn()("update.toast.upToDate"),
        });
      } else if (result === "error") {
        toastService.show({
          type: "error",
          message: getTranslateFn()("update.toast.failed"),
        });
      }
    } finally {
      updateCheckBusy = false;
    }
  }

  // Quick win: focus back button when settings view is shown (for keyboard users)
  onMount(() => {
    // small delay for layout
    setTimeout(() => {
      backButtonEl?.focus();
    }, 20);
  });
</script>

<div class="settings-page">
  <header class="settings-header">
    <button
      bind:this={backButtonEl}
      type="button"
      class="ui-btn ui-btn-secondary back-button"
      onclick={() => onBack?.()}
    >
      {$i18n("settings.back")}
    </button>
    <div class="header-body" data-tauri-drag-region>
      <div class="header-copy">
        <h1>{$i18n("settings.title")}</h1>
        <p>{$i18n("settings.subtitle")}</p>
      </div>
    </div>
    <div class="header-actions">
      {#if dirty}
        <span class="dirty-badge ui-chip ui-enter-rise" data-tone="warning">
          {$i18n("settings.unsavedBadge")}
        </span>
      {/if}
      {#if dirty}
        <button
          type="button"
          class="ui-btn ui-btn-secondary"
          onclick={() => {
            discardChanges();
            onBack?.();
          }}
          disabled={saving}
        >
          {$i18n("settings.footer.discard")}
        </button>
      {/if}
      <button
        type="button"
        class="ui-btn ui-btn-primary"
        onclick={() => void save()}
        disabled={!dirty || saving}
        title={$i18n("settings.saveReconnectHint")}
      >
        {$i18n("settings.saveAndConnect")}
      </button>
      <WindowControls minimizeToTray={draftMinimizeToTray} />
    </div>
  </header>

  <div class="settings-health-shell">
    <SettingsHealthSummary
      {connectionStatus}
      {sessionStatus}
      speechEnabled={draftSpeech.enabled}
      speechProvider={draftSpeech.provider}
      fileAccessEnabled={draftFileAccess.enabled}
      fileRootCount={draftFileAccess.roots.length}
      shellAccessEnabled={draftShellAccess.enabled}
      shellCwdCount={draftShellAccess.allowedCwds.length}
      openPetsEnabled={draftOpenPetsEnabled}
      localAgentEnabled={draftLocalAgentEnabled}
      localAgentNegotiated={advertisedCapabilities.includes("local.agent")}
      {dirty}
    />
  </div>

  <div class="settings-layout">
    <nav class="settings-nav" aria-label={$i18n("settings.navAriaLabel")}>
      <label class="nav-search">
        <span class="sr-only">{$i18n("settings.search.label")}</span>
        <input
          type="search"
          class="ui-input"
          bind:value={sectionSearch}
          placeholder={$i18n("settings.search.placeholder")}
        />
      </label>
      {#each filteredSections as section (section.id)}
        <button
          type="button"
          class="nav-item"
          class:active={activeSection === section.id}
          aria-current={activeSection === section.id ? "page" : undefined}
          onclick={() => (activeSection = section.id)}
        >
          <span class="nav-label">{section.label}</span>
          <span class="nav-hint">{section.hint}</span>
        </button>
      {/each}
    </nav>

    <div class="settings-content" bind:this={settingsContentEl}>
      {#key activeSection}
        <div class="section-panel">
          {#if activeSection === "connection"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.connection.websocket.title")}</h2>
                <p>{$i18n("settings.connection.websocket.description")}</p>
              </div>

              <label class="field">
                <span class="field-label">{$i18n("settings.connection.serverUrl.label")}</span>
                <input
                  type="url"
                  bind:value={draftUrl}
                  oninput={markDirty}
                  placeholder={$i18n("settings.connection.serverUrl.placeholder")}
                />
              </label>

              <p class="help">{$i18n("settings.connection.serverUrl.help")}</p>

              <label class="field">
                <span class="field-label">{$i18n("settings.connection.assetAllowlist.label")}</span>
                <textarea
                  class="ui-input"
                  rows="3"
                  bind:value={draftAssetFetchAllowedOriginsText}
                  oninput={markDirty}
                  placeholder={$i18n("settings.connection.assetAllowlist.placeholder")}
                ></textarea>
              </label>
              <p class="help">{$i18n("settings.connection.assetAllowlist.help")}</p>

              <div class="preset-grid">
                {#each SERVER_PRESETS as preset (preset.id)}
                  <button
                    type="button"
                    class="preset-card"
                    class:selected={draftUrl === preset.url}
                    use:spotlight
                    onclick={() => applyPreset(preset.url)}
                  >
                    <strong>{$i18n(preset.labelKey as MessageKey)}</strong>
                    <span>{$i18n(preset.descriptionKey as MessageKey)}</span>
                  </button>
                {/each}
              </div>
            </section>

            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.connection.status.title")}</h2>
              </div>

              <dl class="info-grid">
                <div>
                  <dt>{$i18n("settings.connection.status.label")}</dt>
                  <dd>
                    <span class="ui-chip" data-tone={connectionStatus}>
                      {connectionLabel(connectionStatus)}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>{$i18n("settings.connection.origin.label")}</dt>
                  <dd><code>{serverOrigin}</code></dd>
                </div>
                <div>
                  <dt>{$i18n("settings.connection.transport.label")}</dt>
                  <dd>
                    {isSecureServer
                      ? $i18n("settings.connection.transport.wss")
                      : $i18n("settings.connection.transport.ws")}
                  </dd>
                </div>
                <div>
                  <dt>{$i18n("settings.connection.session.label")}</dt>
                  <dd>
                    <span class="ui-chip" data-tone={sessionStatus}>
                      {sessionLabel(sessionStatus)}
                    </span>
                  </dd>
                </div>
              </dl>

              <div class="action-row">
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  onclick={() => onReconnect?.()}
                >
                  {$i18n("settings.connection.reconnect")}
                </button>
                {#if isSecureServer}
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => onOpenTlsTrust?.()}
                  >
                    {$i18n("settings.connection.checkTlsCert")}
                  </button>
                {/if}
              </div>
            </section>
          {/if}

          {#if activeSection === "device"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.device.title")}</h2>
                <p>{$i18n("settings.device.description")}</p>
              </div>

              <dl class="info-grid">
                <div>
                  <dt>{$i18n("settings.device.deviceId.label")}</dt>
                  <dd>
                    <code>
                      {deviceId ?? $i18n("settings.device.deviceId.notPaired")}
                    </code>
                  </dd>
                </div>
                <div>
                  <dt>{$i18n("settings.device.sessionId.label")}</dt>
                  <dd><code title={sessionId}>{truncate(sessionId, 36)}</code></dd>
                </div>
                <div>
                  <dt>{$i18n("settings.device.pairingStatus.label")}</dt>
                  <dd>{sessionLabel(sessionStatus)}</dd>
                </div>
                {#if hostInfo}
                  <div>
                    <dt>{$i18n("settings.device.hostname.label")}</dt>
                    <dd>{hostInfo.hostname}</dd>
                  </div>
                  <div>
                    <dt>{$i18n("settings.device.platform.label")}</dt>
                    <dd>{hostInfo.platform} / {hostInfo.arch}</dd>
                  </div>
                {/if}
              </dl>

              {#if sessionError}
                <p class="error-box">{sessionError}</p>
              {/if}

              <div class="action-row">
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  onclick={() => onRetryPairing?.()}
                >
                  {$i18n("settings.device.retrySession")}
                </button>
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary ui-btn-danger"
                  onclick={() => onUnpair?.()}
                >
                  {$i18n("settings.device.unpair")}
                </button>
              </div>
            </section>
          {/if}

          {#if activeSection === "appearance"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.appearance.uiTheme.title")}</h2>
                <p>{$i18n("settings.appearance.uiTheme.description")}</p>
              </div>

              <div class="ui-theme-grid">
                {#each UI_THEME_LIST as themeId (themeId)}
                  <button
                    type="button"
                    class="ui-theme-card"
                    class:selected={draftUiTheme === themeId}
                    use:spotlight
                    aria-pressed={draftUiTheme === themeId}
                    onclick={(event) => selectUiTheme(themeId, event)}
                  >
                    <span class="ui-theme-dots" aria-hidden="true">
                      {#each UI_THEME_PREVIEW[themeId] as dot (dot)}
                        <span class="ui-theme-dot" style={`background:${dot}`}></span>
                      {/each}
                    </span>
                    <strong>{$i18n(`uiTheme.${themeId}` as MessageKey)}</strong>
                    <span class="ui-theme-desc">
                      {$i18n(`uiTheme.${themeId}.description` as MessageKey)}
                    </span>
                  </button>
                {/each}
              </div>
            </section>

            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.appearance.title")}</h2>
                <p>{$i18n("settings.appearance.description")}</p>
              </div>

              {#if draftUiTheme === "aurora"}
                <div class="theme-grid">
                  {#each THEME_MODES as mode (mode)}
                    <label
                      class="theme-card"
                      class:selected={draftTheme === mode}
                      data-theme-preview={mode}
                      use:spotlight
                    >
                      <input
                        type="radio"
                        bind:group={draftTheme}
                        value={mode}
                        onchange={() => {
                          // A radio change has no click point: cross-fade instead of the reveal.
                          runThemeTransition(() => {
                            applyTheme(draftTheme);
                            markDirty();
                          });
                        }}
                      />
                      <span class="theme-icon" aria-hidden="true">{themeIcon(mode)}</span>
                      <strong>{$i18n(`theme.${mode}` as MessageKey)}</strong>
                      <span>{$i18n(`theme.${mode}.description` as MessageKey)}</span>
                    </label>
                  {/each}
                </div>
              {:else}
                <p class="help">{$i18n("settings.appearance.uiTheme.fixedHint")}</p>
              {/if}
            </section>

            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.appearance.motion.title")}</h2>
                <p>{$i18n("settings.appearance.motion.description")}</p>
              </div>

              <label class="field checkbox-field">
                <input type="checkbox" bind:checked={draftReduceMotion} onchange={markDirty} />
                <span>{$i18n("settings.appearance.reduceMotion")}</span>
              </label>

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftSpeechVisualizerEnabled}
                  onchange={markDirty}
                />
                <span>{$i18n("settings.appearance.speechVisualizer")}</span>
              </label>
            </section>

            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.appearance.uiSounds.title")}</h2>
                <p>{$i18n("settings.appearance.uiSounds.description")}</p>
              </div>

              <label class="field checkbox-field">
                <input type="checkbox" bind:checked={draftUiSoundEnabled} onchange={markDirty} />
                <span>{$i18n("settings.appearance.uiSounds.enable")}</span>
              </label>

              <div class="sound-theme-grid">
                {#each UI_SOUND_THEMES as soundTheme (soundTheme)}
                  <label
                    class="sound-theme-card"
                    class:selected={draftUiSoundTheme === soundTheme}
                    use:spotlight
                  >
                    <input
                      type="radio"
                      bind:group={draftUiSoundTheme}
                      value={soundTheme}
                      onchange={markDirty}
                    />
                    <strong>{$i18n(`uiSoundTheme.${soundTheme}` as MessageKey)}</strong>
                    <button
                      type="button"
                      class="ui-btn ui-btn-secondary sound-preview-btn"
                      onclick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handlePreviewUiSound(soundTheme);
                      }}
                    >
                      {$i18n("settings.appearance.uiSounds.preview")}
                    </button>
                  </label>
                {/each}
              </div>

              <label class="field">
                <span class="field-label">
                  {$i18n("settings.appearance.uiSounds.volume", {
                    percent: uiSoundVolumePercent,
                  })}
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  bind:value={draftUiSoundVolume}
                  oninput={markDirty}
                  disabled={!draftUiSoundEnabled}
                />
              </label>
            </section>

            <section class="ui-card">
              <label class="field checkbox-field">
                <input type="checkbox" bind:checked={draftMinimizeToTray} onchange={markDirty} />
                <span>{$i18n("settings.appearance.minimizeToTray")}</span>
              </label>
              <p class="help">{$i18n("settings.appearance.minimizeToTray.help")}</p>
            </section>

            {#if isDesktopShell()}
              <section class="ui-card">
                <div class="card-header">
                  <h2>{$i18n("settings.appearance.showWindowHotkey.title")}</h2>
                  <p>{$i18n("settings.appearance.showWindowHotkey.help")}</p>
                </div>
                <HotkeyField
                  value={draftShowWindowHotkey}
                  onchange={(next) => {
                    draftShowWindowHotkey = next;
                    markDirty();
                  }}
                />
              </section>
            {/if}
          {/if}

          {#if activeSection === "openpets"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.openpets.title")}</h2>
                <p>{$i18n("settings.openpets.description")}</p>
              </div>

              <label class="field toggle-field">
                <span class="field-label">{$i18n("settings.openpets.enable")}</span>
                <input type="checkbox" bind:checked={draftOpenPetsEnabled} onchange={markDirty} />
              </label>

              <p class="field-help">{$i18n("settings.openpets.requirement")}</p>

              <label class="field">
                <span class="field-label">{$i18n("settings.openpets.pet.label")}</span>
                <select
                  class="ui-input"
                  bind:value={draftOpenPetsPetId}
                  onchange={markDirty}
                  disabled={openPetsCatalogBusy || openPetsPets.length === 0}
                >
                  <option value="">{$i18n("settings.openpets.pet.default")}</option>
                  {#each openPetsPets as pet (pet.id)}
                    <option value={pet.id}>{pet.displayName}</option>
                  {/each}
                </select>
                <span class="field-help">{$i18n("settings.openpets.pet.help")}</span>
              </label>

              <label class="field toggle-field">
                <span class="field-label">{$i18n("settings.openpets.reactToSpeech")}</span>
                <input
                  type="checkbox"
                  bind:checked={draftOpenPetsReactToSpeech}
                  onchange={markDirty}
                />
              </label>

              <label class="field toggle-field">
                <span class="field-label">{$i18n("settings.openpets.showMessages")}</span>
                <input
                  type="checkbox"
                  bind:checked={draftOpenPetsShowMessages}
                  onchange={markDirty}
                />
              </label>

              <div class="status-block">
                {#if openPetsCatalogBusy}
                  <p>{$i18n("settings.openpets.status.loading")}</p>
                {:else if openPetsStatus?.reachable}
                  <p>
                    {$i18n("settings.openpets.status.reachable", {
                      version: openPetsStatus.appVersion ?? "?",
                      pet: resolveOpenPetsPetLabel(
                        openPetsStatus,
                        openPetsPets,
                        openPetsDefaultPetId,
                      ),
                    })}
                  </p>
                {:else}
                  <p class="status-warning">
                    {$i18n("settings.openpets.status.unavailable")}
                  </p>
                {/if}
              </div>
            </section>
          {/if}

          {#if activeSection === "language"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.language.title")}</h2>
                <p>{$i18n("settings.language.description")}</p>
              </div>

              <div class="locale-grid">
                <label class="locale-card" class:selected={draftLocale === "system"} use:spotlight>
                  <input
                    type="radio"
                    name="app-locale"
                    checked={draftLocale === "system"}
                    onchange={() => handleAppLocaleChange("system")}
                  />
                  <strong>{$i18n("locale.setting.system")}</strong>
                </label>
                {#each APP_LOCALES as appLocale (appLocale)}
                  <label
                    class="locale-card"
                    class:selected={draftLocale === appLocale}
                    use:spotlight
                  >
                    <input
                      type="radio"
                      name="app-locale"
                      checked={draftLocale === appLocale}
                      onchange={() => handleAppLocaleChange(appLocale)}
                    />
                    <strong>{LOCALE_LABELS[appLocale]}</strong>
                  </label>
                {/each}
              </div>
            </section>
          {/if}

          {#if activeSection === "desktop"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.desktop.title")}</h2>
                <p>{$i18n("settings.desktop.description")}</p>
              </div>

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftDesktopControlEnabled}
                  onchange={markDirty}
                />
                <span>{$i18n("settings.desktop.enable")}</span>
              </label>

              <p class="help">{$i18n("settings.desktop.disabledHelp")}</p>

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftBrowserControlEnabled}
                  onchange={markDirty}
                  disabled={!draftDesktopControlEnabled}
                />
                <span>{$i18n("settings.desktop.browser.enable")}</span>
              </label>

              <p class="help">{$i18n("settings.desktop.browser.disabledHelp")}</p>
              <p class="help">{$i18n("settings.desktop.browser.setupHelp")}</p>

              {#if draftBrowserControlEnabled && draftDesktopControlEnabled}
                {#if browserTestMessage}
                  <p
                    class="api-key-message"
                    class:success={browserTestTone === "success"}
                    class:error={browserTestTone === "error"}
                  >
                    {browserTestMessage}
                  </p>
                {/if}
                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestBrowserConnection()}
                    disabled={browserTestBusy}
                  >
                    {$i18n("settings.desktop.browser.test")}
                  </button>
                </div>
              {/if}

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftPageAgentEnabled}
                  onchange={markDirty}
                  disabled={!draftBrowserControlEnabled || !draftDesktopControlEnabled}
                />
                <span>{$i18n("settings.desktop.pageAgent.enable")}</span>
              </label>

              <p class="help">{$i18n("settings.desktop.pageAgent.help")}</p>

              {#if draftPageAgentEnabled}
                <label class="field">
                  <span class="field-label"
                    >{$i18n("settings.desktop.pageAgent.startUrl.label")}</span
                  >
                  <input
                    type="text"
                    class="ui-input"
                    bind:value={draftPageAgentStartUrl}
                    oninput={markDirty}
                    placeholder={$i18n("settings.desktop.pageAgent.startUrl.placeholder")}
                    disabled={!draftBrowserControlEnabled || !draftDesktopControlEnabled}
                  />
                </label>
                <p class="help">{$i18n("settings.desktop.pageAgent.startUrl.help")}</p>
              {/if}

              <dl class="info-grid">
                <div>
                  <dt>{$i18n("settings.desktop.status.label")}</dt>
                  <dd>
                    <span
                      class="ui-chip"
                      data-tone={draftDesktopControlEnabled ? "accepted" : "idle"}
                    >
                      {draftDesktopControlEnabled
                        ? $i18n("settings.desktop.status.enabled")
                        : $i18n("settings.desktop.status.disabled")}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.screenshots.label")}</dt>
                  <dd>{$i18n("settings.desktop.screenshots.value")}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.discovery.label")}</dt>
                  <dd>{$i18n("settings.desktop.discovery.value")}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.uiAutomation.label")}</dt>
                  <dd>{$i18n("settings.desktop.uiAutomation.value")}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.input.label")}</dt>
                  <dd>{$i18n("settings.desktop.input.value")}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.browser.label")}</dt>
                  <dd>{$i18n("settings.desktop.browser.value")}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.desktop.remoteControl.label")}</dt>
                  <dd>
                    <span class="ui-chip" data-tone={remoteControlActive ? "accepted" : "idle"}>
                      {remoteControlActive
                        ? $i18n("settings.desktop.remoteControl.granted")
                        : $i18n("settings.desktop.remoteControl.inactive")}
                    </span>
                  </dd>
                </div>
              </dl>

              <p class="help">{$i18n("settings.desktop.approvalHelp")}</p>
              <p class="help warn">{$i18n("settings.desktop.auragoApprovalWarn")}</p>
            </section>
          {/if}

          {#if activeSection === "files"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.fileAccess.title")}</h2>
                <p>{$i18n("settings.fileAccess.description")}</p>
              </div>

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftFileAccess.enabled}
                  onchange={markDirty}
                />
                <span>{$i18n("settings.fileAccess.enable")}</span>
              </label>

              <p class="help">{$i18n("settings.fileAccess.disabledHelp")}</p>

              {#if fileReadRequested || fileWriteRequested}
                <dl class="info-grid compact negotiation-grid">
                  <div>
                    <dt>{$i18n("settings.fileAccess.negotiated.title")}</dt>
                    <dd class="negotiation-chips">
                      {#if fileReadRequested}
                        {#if fileReadNegotiated}
                          <span class="ui-chip" data-tone="connected">
                            remote.files.read — {$i18n("settings.fileAccess.negotiated.readOk")}
                          </span>
                        {:else}
                          <span class="ui-chip" data-tone="error">
                            remote.files.read — {$i18n("settings.fileAccess.negotiated.missing")}
                          </span>
                        {/if}
                      {/if}
                      {#if fileWriteRequested}
                        {#if fileWriteNegotiated}
                          <span class="ui-chip" data-tone="connected">
                            remote.files.write — {$i18n("settings.fileAccess.negotiated.writeOk")}
                          </span>
                        {:else}
                          <span class="ui-chip" data-tone="error">
                            remote.files.write — {$i18n("settings.fileAccess.negotiated.missing")}
                          </span>
                        {/if}
                      {/if}
                    </dd>
                  </div>
                </dl>
                {#if fileNegotiationMismatch && (sessionStatus === "accepted" || sessionStatus === "loopback")}
                  <p class="help warn">{$i18n("settings.fileAccess.negotiated.reconnectHint")}</p>
                  <div class="action-row">
                    <button
                      type="button"
                      class="ui-btn ui-btn-secondary"
                      onclick={() => onReconnect?.()}
                    >
                      {$i18n("settings.connection.reconnect")}
                    </button>
                  </div>
                {/if}
              {/if}

              <div class="limits-row">
                <label class="field">
                  <span class="field-label">{$i18n("settings.fileAccess.limits.read")}</span>
                  <input
                    type="number"
                    min="1"
                    bind:value={draftFileAccess.maxReadBytes}
                    oninput={markDirty}
                    disabled={!draftFileAccess.enabled}
                  />
                </label>
                <label class="field">
                  <span class="field-label">{$i18n("settings.fileAccess.limits.write")}</span>
                  <input
                    type="number"
                    min="1"
                    bind:value={draftFileAccess.maxWriteBytes}
                    oninput={markDirty}
                    disabled={!draftFileAccess.enabled}
                  />
                </label>
              </div>

              {#if draftFileAccess.roots.length === 0}
                <p class="help">{$i18n("settings.fileAccess.roots.empty")}</p>
              {:else}
                <ul class="file-roots-list">
                  {#each draftFileAccess.roots as root (root.rootId)}
                    <li class="file-root-row">
                      <div class="file-root-fields">
                        <label class="field compact">
                          <span class="field-label">
                            {$i18n("settings.fileAccess.roots.label")}
                          </span>
                          <input
                            type="text"
                            value={root.label}
                            oninput={(event) =>
                              updateFileRoot(root.rootId, {
                                label: (event.currentTarget as HTMLInputElement).value,
                              })}
                          />
                        </label>
                        <div class="field compact">
                          <span class="field-label">
                            {$i18n("settings.fileAccess.roots.path")}
                          </span>
                          <code class="path-display" title={root.canonicalPath}>
                            {buildPathDisplay(root.canonicalPath)}
                          </code>
                        </div>
                        <div class="field compact">
                          <span class="field-label">
                            {$i18n("settings.fileAccess.roots.rootId")}
                          </span>
                          <code class="path-display" title={root.rootId}>
                            {root.rootId}
                          </code>
                        </div>
                      </div>
                      <div class="file-root-perms">
                        <label class="checkbox-field inline">
                          <input
                            type="checkbox"
                            checked={root.readEnabled}
                            onchange={(event) =>
                              updateFileRoot(root.rootId, {
                                readEnabled: (event.currentTarget as HTMLInputElement).checked,
                              })}
                          />
                          <span>{$i18n("settings.fileAccess.roots.read")}</span>
                        </label>
                        <label class="checkbox-field inline">
                          <input
                            type="checkbox"
                            checked={root.writeEnabled}
                            onchange={(event) =>
                              updateFileRoot(root.rootId, {
                                writeEnabled: (event.currentTarget as HTMLInputElement).checked,
                              })}
                          />
                          <span>{$i18n("settings.fileAccess.roots.write")}</span>
                        </label>
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary ui-btn-danger"
                          onclick={() => removeFileRoot(root.rootId)}
                        >
                          {$i18n("settings.fileAccess.roots.remove")}
                        </button>
                      </div>
                    </li>
                  {/each}
                </ul>
              {/if}

              <div class="action-row">
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  onclick={() => void addFileRoot()}
                  disabled={!draftFileAccess.enabled}
                >
                  {$i18n("settings.fileAccess.roots.add")}
                </button>
              </div>
            </section>
          {/if}

          {#if activeSection === "shell"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.shellAccess.title")}</h2>
                <p>{$i18n("settings.shellAccess.description")}</p>
              </div>

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  checked={draftShellAccess.enabled}
                  disabled={draftShellAccess.allowedCwds.length === 0}
                  onchange={onShellEnabledChange}
                />
                <span>{$i18n("settings.shellAccess.enable")}</span>
              </label>

              <p class="help">{$i18n("settings.shellAccess.disabledHelp")}</p>
              {#if draftShellAccess.allowedCwds.length === 0}
                <p class="help warn">{$i18n("settings.shellAccess.requireCwd")}</p>
              {/if}

              {#if shellConfiguredLocally || shellAccessIsConfigured( { ...draftShellAccess, enabled: true }, )}
                <dl class="meta-list">
                  <div>
                    <dt>{$i18n("settings.shellAccess.negotiated.title")}</dt>
                    <dd>
                      <span class="ui-chip" data-tone={shellNegotiated ? "accepted" : "idle"}>
                        remote.shell.exec —
                        {shellNegotiated
                          ? $i18n("settings.shellAccess.negotiated.ok")
                          : $i18n("settings.shellAccess.negotiated.missing")}
                      </span>
                    </dd>
                  </div>
                </dl>
                {#if shellNegotiationMismatch}
                  <p class="help warn">{$i18n("settings.shellAccess.negotiated.reconnectHint")}</p>
                {/if}
              {/if}

              <label class="field checkbox-field">
                <input
                  type="checkbox"
                  bind:checked={draftShellAccess.requiresApproval}
                  onchange={markDirty}
                  disabled={!draftShellAccess.enabled}
                />
                <span>{$i18n("settings.shellAccess.requiresApproval")}</span>
              </label>

              <div class="field-grid">
                <label class="field">
                  <span class="field-label">{$i18n("settings.shellAccess.shell")}</span>
                  <select
                    bind:value={draftShellAccess.selectedShell}
                    onchange={markDirty}
                    disabled={!draftShellAccess.enabled}
                  >
                    {#each shellOptions as shell (shell)}
                      <option value={shell}>{shell}</option>
                    {/each}
                  </select>
                </label>
                <label class="field">
                  <span class="field-label">{$i18n("settings.shellAccess.defaultCwd")}</span>
                  <select
                    bind:value={draftShellAccess.defaultCwd}
                    onchange={markDirty}
                    disabled={!draftShellAccess.enabled ||
                      draftShellAccess.allowedCwds.length === 0}
                  >
                    {#each draftShellAccess.allowedCwds as cwd (cwd.cwdId)}
                      <option value={cwd.cwdId}>{cwd.label}</option>
                    {/each}
                  </select>
                </label>
              </div>

              <div class="field-grid">
                <label class="field">
                  <span class="field-label">{$i18n("settings.shellAccess.limits.command")}</span>
                  <input
                    type="number"
                    min="256"
                    bind:value={draftShellAccess.maxCommandChars}
                    oninput={markDirty}
                    disabled={!draftShellAccess.enabled}
                  />
                </label>
                <label class="field">
                  <span class="field-label">{$i18n("settings.shellAccess.limits.output")}</span>
                  <input
                    type="number"
                    min="4096"
                    bind:value={draftShellAccess.maxOutputBytes}
                    oninput={markDirty}
                    disabled={!draftShellAccess.enabled}
                  />
                </label>
                <label class="field">
                  <span class="field-label"
                    >{$i18n("settings.shellAccess.limits.defaultTimeout")}</span
                  >
                  <input
                    type="number"
                    min="1000"
                    bind:value={draftShellAccess.defaultTimeoutMs}
                    oninput={markDirty}
                    disabled={!draftShellAccess.enabled}
                  />
                </label>
                <label class="field">
                  <span class="field-label">{$i18n("settings.shellAccess.limits.maxTimeout")}</span>
                  <input
                    type="number"
                    min="1000"
                    bind:value={draftShellAccess.maxTimeoutMs}
                    oninput={markDirty}
                    disabled={!draftShellAccess.enabled}
                  />
                </label>
              </div>

              {#if draftShellAccess.allowedCwds.length === 0}
                <p class="help">{$i18n("settings.shellAccess.cwds.empty")}</p>
              {:else}
                <ul class="root-list">
                  {#each draftShellAccess.allowedCwds as cwd (cwd.cwdId)}
                    <li class="root-item">
                      <div class="root-fields">
                        <label class="field">
                          <span class="field-label">{$i18n("settings.shellAccess.cwds.label")}</span
                          >
                          <input
                            type="text"
                            value={cwd.label}
                            oninput={(event) =>
                              updateShellCwdLabel(
                                cwd.cwdId,
                                (event.currentTarget as HTMLInputElement).value,
                              )}
                            disabled={!draftShellAccess.enabled}
                          />
                        </label>
                        <label class="field">
                          <span class="field-label">{$i18n("settings.shellAccess.cwds.path")}</span>
                          <input type="text" value={cwd.pathDisplay} readonly />
                        </label>
                      </div>
                      <button
                        type="button"
                        class="ui-btn ui-btn-secondary"
                        onclick={() => removeShellCwd(cwd.cwdId)}
                        disabled={!draftShellAccess.enabled}
                      >
                        {$i18n("settings.shellAccess.cwds.remove")}
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}

              <div class="action-row">
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  onclick={() => void addShellCwd()}
                >
                  {$i18n("settings.shellAccess.cwds.add")}
                </button>
              </div>
            </section>
          {/if}

          {#if activeSection === "speech"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.speech.title")}</h2>
                <p>{$i18n("settings.speech.description")}</p>
              </div>

              <nav class="speech-subnav" aria-label={$i18n("settings.section.speech.label")}>
                {#each speechSubSections as section (section.id)}
                  <button
                    type="button"
                    class="speech-subnav-item"
                    class:active={speechSubSection === section.id}
                    onclick={() => (speechSubSection = section.id)}
                  >
                    {$i18n(section.labelKey)}
                  </button>
                {/each}
              </nav>

              {#key speechSubSection}
                <div class="ui-enter-rise">
                  {#if speechSubSection === "provider"}
                    <label class="field checkbox-field">
                      <input
                        type="checkbox"
                        bind:checked={draftSpeech.enabled}
                        onchange={markDirty}
                      />
                      <span>{$i18n("settings.speech.enable")}</span>
                    </label>

                    {#if isDesktopShell()}
                      <div class="field">
                        <span class="field-label">{$i18n("settings.speech.hotkey.title")}</span>
                        <p class="help">{$i18n("settings.speech.hotkey.help")}</p>
                        <HotkeyField
                          value={draftSpeechHotkey}
                          defaultHotkey={DEFAULT_SPEECH_HOTKEY}
                          analyze={analyzeSpeechHotkey}
                          i18nPrefix="settings.speech.hotkey"
                          disabled={!draftSpeech.enabled}
                          onchange={(next) => {
                            draftSpeechHotkey = next;
                            markDirty();
                          }}
                        />
                        {#if draftSpeechHotkey.trim() && draftShowWindowHotkey.trim()}
                          {@const speechAnalysis = analyzeSpeechHotkey(draftSpeechHotkey)}
                          {@const windowAnalysis = analyzeShowWindowHotkey(draftShowWindowHotkey)}
                          {#if speechAnalysis.normalized && speechAnalysis.normalized === windowAnalysis.normalized}
                            <p class="help warning">
                              {$i18n("settings.speech.hotkey.conflictWarning")}
                            </p>
                          {/if}
                        {/if}
                      </div>
                    {/if}

                    <fieldset class="provider-fieldset" disabled={!draftSpeech.enabled}>
                      <legend>{$i18n("settings.speech.provider.legend")}</legend>
                      <div class="provider-grid">
                        {#each SPEECH_PROVIDERS as provider (provider)}
                          <label
                            class="provider-card"
                            class:selected={draftSpeech.provider === provider}
                            use:spotlight
                          >
                            <input
                              type="radio"
                              name="speech-provider"
                              value={provider}
                              checked={draftSpeech.provider === provider}
                              onchange={() => setSpeechProvider(provider)}
                            />
                            <span class="provider-title">
                              {$i18n(`settings.speech.provider.${provider}.title` as MessageKey)}
                            </span>
                            <span class="provider-hint">
                              {$i18n(`settings.speech.provider.${provider}.hint` as MessageKey)}
                            </span>
                          </label>
                        {/each}
                      </div>
                    </fieldset>

                    {#if isHybridSpeechSelected || isOfflineSpeechSelected}
                      <p class="help">{$i18n("settings.speech.provider.localEngineHelp")}</p>
                    {/if}

                    {#if isCloudRealtimeSpeechSelected}
                      <label class="field checkbox-field">
                        <input
                          type="checkbox"
                          checked={draftSpeech.voiceResponses}
                          onchange={(event) => {
                            draftSpeech = {
                              ...draftSpeech,
                              voiceResponses: (event.currentTarget as HTMLInputElement).checked,
                            };
                            markDirty();
                          }}
                          disabled={!draftSpeech.enabled}
                        />
                        <span
                          >{$i18n(
                            `settings.speech.voiceResponses.${draftSpeech.provider}` as MessageKey,
                          )}</span
                        >
                      </label>
                      <p class="help">
                        {$i18n(
                          `settings.speech.voiceResponsesHelp.${draftSpeech.provider}` as MessageKey,
                        )}
                      </p>
                    {/if}

                    {#if isHybridSpeechSelected || isOfflineSpeechSelected}
                      <p class="help">{$i18n("settings.speech.localVoiceResponsesHelp")}</p>
                    {/if}

                    <label class="field">
                      <span class="field-label">{$i18n("settings.chatTtsMode.title")}</span>
                      <select bind:value={draftChatTtsMode} onchange={() => markDirty()}>
                        {#each CHAT_TTS_MODES as mode (mode)}
                          <option value={mode}
                            >{$i18n(`settings.chatTtsMode.${mode}` as MessageKey)}</option
                          >
                        {/each}
                      </select>
                    </label>

                    <label class="field checkbox-field">
                      <input
                        type="checkbox"
                        checked={draftSpeech.autoSendToAuraGo}
                        onchange={(event) =>
                          setSpeechAutoSend((event.currentTarget as HTMLInputElement).checked)}
                        disabled={!draftSpeech.enabled}
                      />
                      <span>{$i18n("settings.speech.autoSend")}</span>
                    </label>

                    {#if speechAgentConflict}
                      <p class="help warn">{$i18n("settings.speech.agentModeConflict")}</p>
                    {/if}

                    <label class="field checkbox-field">
                      <input
                        type="checkbox"
                        checked={draftSpeech.agentMode}
                        onchange={(event) =>
                          setSpeechAgentMode((event.currentTarget as HTMLInputElement).checked)}
                        disabled={!draftSpeech.enabled}
                      />
                      <span>{$i18n("settings.speech.agentMode")}</span>
                    </label>
                    <p class="help">
                      {$i18n(
                        `settings.speech.modeExclusionHelp.${draftSpeech.provider}` as MessageKey,
                      )}
                    </p>
                    <p class="help">
                      {$i18n(`settings.speech.agentModeHelp.${draftSpeech.provider}` as MessageKey)}
                    </p>
                    <p class="help">{$i18n("settings.speech.manualEditHelp")}</p>

                    {#if isCloudRealtimeSpeechSelected}
                      <label class="field">
                        <span class="field-label">{$i18n("settings.speech.modelId.label")}</span>
                        <input
                          type="text"
                          bind:value={draftSpeech.modelId}
                          oninput={markDirty}
                          placeholder={isGrokSpeechSelected
                            ? DEFAULT_GROK_VOICE_MODEL
                            : $i18n("settings.speech.modelId.placeholder")}
                          disabled={!draftSpeech.enabled}
                        />
                      </label>
                    {/if}

                    <label class="field">
                      <span class="field-label">{$i18n("settings.speech.language.label")}</span>
                      <input
                        type="text"
                        bind:value={draftSpeech.language}
                        oninput={markDirty}
                        placeholder={draftSpeechLanguage}
                        disabled={!draftSpeech.enabled}
                      />
                    </label>

                    {#if isGeminiSpeechSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.voiceName.label.gemini_live")}</span
                        >
                        <select
                          bind:value={draftSpeech.voiceName}
                          onchange={markDirty}
                          disabled={!draftSpeech.enabled}
                        >
                          {#each GEMINI_VOICE_OPTIONS as voice (voice)}
                            <option value={voice}>{voice}</option>
                          {/each}
                        </select>
                      </label>
                    {/if}

                    {#if isGrokSpeechSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.voiceName.label.grok_voice")}</span
                        >
                        <select
                          bind:value={draftSpeech.voiceName}
                          onchange={markDirty}
                          disabled={!draftSpeech.enabled || grokVoicesLoading}
                        >
                          {#each grokVoiceSelectOptions as voice (voice.voiceId)}
                            <option value={voice.voiceId}>{grokVoiceOptionLabel(voice)}</option>
                          {/each}
                        </select>
                      </label>
                      <label class="field">
                        <span class="field-label">{$i18n("settings.speech.grokVoiceCustomId")}</span
                        >
                        <input
                          type="text"
                          value={draftSpeech.voiceName}
                          oninput={(event) => {
                            draftSpeech = {
                              ...draftSpeech,
                              voiceName: (event.currentTarget as HTMLInputElement).value
                                .trim()
                                .toLowerCase(),
                            };
                            markDirty();
                          }}
                          placeholder={$i18n("settings.speech.grokVoiceCustomIdPlaceholder")}
                          disabled={!draftSpeech.enabled}
                          autocomplete="off"
                          spellcheck="false"
                        />
                      </label>
                      <div class="action-row">
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary"
                          onclick={() => void refreshGrokVoiceCatalog()}
                          disabled={!draftSpeech.enabled || grokVoicesLoading}
                        >
                          {grokVoicesLoading
                            ? $i18n("settings.speech.grokVoices.loading")
                            : $i18n("settings.speech.grokVoices.refresh")}
                        </button>
                      </div>
                      {#if grokVoicesMessage}
                        <p class="help">{grokVoicesMessage}</p>
                      {/if}
                      <p class="help">{$i18n("settings.speech.grokVoiceHelp")}</p>
                    {/if}

                    <label class="field">
                      <span class="field-label">{$i18n("settings.speech.bargeInMode.label")}</span>
                      <select
                        bind:value={draftSpeech.bargeInMode}
                        onchange={markDirty}
                        disabled={!draftSpeech.enabled}
                      >
                        <option value="auto">{$i18n("settings.speech.bargeInMode.auto")}</option>
                        <option value="silero">{$i18n("settings.speech.bargeInMode.silero")}</option
                        >
                        <option value="energy">{$i18n("settings.speech.bargeInMode.energy")}</option
                        >
                      </select>
                      <p class="help">{$i18n("settings.speech.bargeInMode.help")}</p>
                    </label>
                  {/if}

                  {#if speechSubSection === "tts"}
                    {#if isHybridSpeechSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.hybridTtsBackend.label")}</span
                        >
                        <select
                          bind:value={draftSpeech.hybridTtsBackend}
                          onchange={markDirty}
                          disabled={!draftSpeech.enabled}
                        >
                          <option value="piper"
                            >{$i18n("settings.speech.hybridTtsBackend.piper")}</option
                          >
                          <option value="edge_tts"
                            >{$i18n("settings.speech.hybridTtsBackend.edgeTts")}</option
                          >
                          <option value="azure"
                            >{$i18n("settings.speech.hybridTtsBackend.azure")}</option
                          >
                          <option value="supertonic"
                            >{$i18n("settings.speech.hybridTtsBackend.supertonic")}</option
                          >
                        </select>
                      </label>
                      {#if draftSpeech.hybridTtsBackend !== "piper" && draftSpeech.hybridTtsBackend !== "supertonic"}
                        <label class="field">
                          <span class="field-label"
                            >{$i18n("settings.speech.hybridTtsVoice.label")}</span
                          >
                          <select
                            bind:value={draftSpeech.hybridTtsVoice}
                            onchange={markDirty}
                            disabled={!draftSpeech.enabled}
                          >
                            {#each hybridTtsVoiceOptions as voice (voice)}
                              <option value={voice}>{voice}</option>
                            {/each}
                          </select>
                        </label>
                      {/if}
                    {/if}

                    {#if isOfflineSpeechSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.offlineTtsBackend.label")}</span
                        >
                        <select
                          bind:value={draftSpeech.offlineTtsBackend}
                          onchange={markDirty}
                          disabled={!draftSpeech.enabled}
                        >
                          <option value="piper"
                            >{$i18n("settings.speech.hybridTtsBackend.piper")}</option
                          >
                          <option value="supertonic"
                            >{$i18n("settings.speech.hybridTtsBackend.supertonic")}</option
                          >
                        </select>
                      </label>
                    {/if}

                    {#if isSupertonicSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.supertonicVoice.label")}</span
                        >
                        <select
                          bind:value={draftSpeech.supertonicVoice}
                          onchange={markDirty}
                          disabled={!draftSpeech.enabled}
                        >
                          {#each supertonicVoiceOptions as voice (voice)}
                            <option value={voice}>{voice}</option>
                          {/each}
                        </select>
                      </label>
                      <p class="help">
                        {$i18n("settings.speech.supertonicVoice.langHint", {
                          lang: supertonicLangCode,
                        })}
                      </p>
                      {#if supertonicDownloading}
                        <div class="asr-download">
                          <p class="help">
                            {$i18n("settings.speech.supertonicStatus.downloading")}
                          </p>
                          <progress
                            class="asr-progress"
                            value={supertonicDownloadProgress}
                            max="100"
                          ></progress>
                          <span class="asr-progress-label"
                            >{Math.round(supertonicDownloadProgress)}%</span
                          >
                        </div>
                      {:else if supertonicDownloadError}
                        <p class="help warn">
                          {$i18n("settings.speech.supertonicStatus.downloadFailed")}
                          {supertonicDownloadError}
                        </p>
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary"
                          onclick={() => void ensureSupertonicDownload()}
                          disabled={!draftSpeech.enabled}
                        >
                          {$i18n("settings.speech.supertonicStatus.download")}
                        </button>
                      {:else}
                        <p class="help" class:warn={!supertonicStatus?.ready}>
                          {#if supertonicStatusLoading}
                            {$i18n("settings.speech.ttsStatus.loading")}
                          {:else if supertonicStatus?.ready}
                            {$i18n("settings.speech.supertonicStatus.ready")}
                          {:else}
                            {$i18n("settings.speech.supertonicStatus.missing")}
                          {/if}
                        </p>
                        {#if !supertonicStatus?.ready && !supertonicStatusLoading}
                          <button
                            type="button"
                            class="ui-btn ui-btn-secondary"
                            onclick={() => void ensureSupertonicDownload()}
                            disabled={!draftSpeech.enabled}
                          >
                            {$i18n("settings.speech.supertonicStatus.download")}
                          </button>
                        {/if}
                      {/if}
                    {/if}

                    {#if usesPiperTts}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.offlineTtsVoice.label")}</span
                        >
                        <select
                          value={draftSpeech.offlineTtsVoice}
                          onchange={(event) =>
                            void handleOfflineTtsVoiceChange(event.currentTarget.value)}
                          disabled={!draftSpeech.enabled || ttsDownloading}
                        >
                          {#each offlineTtsVoiceOptions as voice (voice)}
                            <option value={voice}>{voice}</option>
                          {/each}
                        </select>
                      </label>
                      {#if ttsDownloading}
                        <div class="asr-download">
                          <p class="help">
                            {#if ttsDownloadPhase === "extracting"}
                              {$i18n("settings.speech.asrStatus.extracting")}
                            {:else}
                              {$i18n("settings.speech.ttsStatus.downloading")}
                            {/if}
                          </p>
                          <progress class="asr-progress" value={ttsDownloadProgress} max="100"
                          ></progress>
                          <span class="asr-progress-label">{Math.round(ttsDownloadProgress)}%</span>
                        </div>
                      {:else if ttsDownloadError}
                        <p class="help warn">
                          {$i18n("settings.speech.ttsStatus.downloadFailed")}
                          {ttsDownloadError}
                        </p>
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary asr-download-btn"
                          onclick={() => void ensurePiperVoiceDownload(draftSpeech.offlineTtsVoice)}
                          disabled={!draftSpeech.enabled}
                        >
                          {$i18n("settings.speech.ttsStatus.download")}
                        </button>
                      {:else}
                        <div class="help" class:warn={!ttsStatus?.ready}>
                          {#if ttsStatusLoading}
                            {$i18n("settings.speech.ttsStatus.loading")}
                          {:else if ttsStatus?.ready}
                            {$i18n("settings.speech.ttsStatus.ready")}
                          {:else}
                            <p class="asr-missing-text">
                              {$i18n("settings.speech.ttsStatus.missing")}
                            </p>
                            <button
                              type="button"
                              class="ui-btn ui-btn-secondary asr-download-btn"
                              onclick={() =>
                                void ensurePiperVoiceDownload(draftSpeech.offlineTtsVoice)}
                              disabled={!draftSpeech.enabled}
                            >
                              {$i18n("settings.speech.ttsStatus.download")}
                            </button>
                          {/if}
                        </div>
                      {/if}
                    {/if}

                    {#if isHybridSpeechSelected || isOfflineSpeechSelected}
                      <div class="tts-test">
                        <label class="field">
                          <span class="field-label">{$i18n("settings.speech.ttsTest.label")}</span>
                          <textarea
                            class="tts-test-input"
                            bind:value={ttsTestSampleText}
                            rows="2"
                            disabled={!draftSpeech.enabled || ttsTestBusy}
                            placeholder={$i18n("settings.speech.ttsTest.placeholder")}
                          ></textarea>
                        </label>
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary tts-test-btn"
                          onclick={() => void handleTestLocalTts()}
                          disabled={!draftSpeech.enabled ||
                            ttsTestBusy ||
                            !ttsTestSampleText.trim()}
                        >
                          {ttsTestBusy
                            ? $i18n("settings.speech.ttsTest.testing")
                            : $i18n("settings.speech.ttsTest.button")}
                        </button>
                        {#if ttsTestMessage}
                          <p class="help" class:warn={ttsTestTone === "error"}>{ttsTestMessage}</p>
                        {/if}
                        <p class="help">
                          {#if isHybridSpeechSelected && draftSpeech.hybridTtsBackend === "edge_tts"}
                            {$i18n("settings.speech.ttsTest.edgeHint")}
                          {:else}
                            {$i18n("settings.speech.ttsTest.piperHint")}
                          {/if}
                        </p>
                      </div>
                    {/if}
                  {/if}

                  {#if speechSubSection === "asr"}
                    {#if isHybridSpeechSelected || isOfflineSpeechSelected}
                      <label class="field">
                        <span class="field-label"
                          >{$i18n("settings.speech.localAsrModel.label")}</span
                        >
                        <select
                          bind:value={draftSpeech.localAsrModel}
                          onchange={(event) =>
                            void handleLocalAsrModelChange(
                              event.currentTarget.value as LocalAsrModel,
                            )}
                          disabled={!draftSpeech.enabled || asrDownloading}
                        >
                          <optgroup label={$i18n("settings.speech.localAsrModel.group.kroko")}>
                            {#each KROKO_ASR_MODEL_LIST as model (model)}
                              <option value={model}>
                                {$i18n(`settings.speech.localAsrModel.${model}` as MessageKey)}
                              </option>
                            {/each}
                          </optgroup>
                          <optgroup label={$i18n("settings.speech.localAsrModel.group.legacy")}>
                            {#each LEGACY_ASR_MODEL_LIST as model (model)}
                              <option value={model}>
                                {$i18n(`settings.speech.localAsrModel.${model}` as MessageKey)}
                              </option>
                            {/each}
                          </optgroup>
                        </select>
                        {#if showLocalAsrModelHint}
                          <p class="help warn">
                            {$i18n(
                              prefersKrokoForAppLocale(draftLocale)
                                ? "settings.speech.localAsrModel.krokoRecommendedHint"
                                : prefersSenseVoiceForAppLocale(draftLocale)
                                  ? "settings.speech.localAsrModel.senseVoiceRecommendedHint"
                                  : "settings.speech.localAsrModel.whisperRecommendedHint",
                            )}
                          </p>
                        {/if}
                        <p class="help">
                          {$i18n("settings.speech.localAsrModel.krokoLicenseHint")}
                        </p>
                      </label>
                      {#if asrDownloading}
                        <div class="asr-download">
                          <p class="help">
                            {#if asrDownloadPhase === "extracting"}
                              {$i18n("settings.speech.asrStatus.extracting")}
                            {:else}
                              {$i18n("settings.speech.asrStatus.downloading")}
                            {/if}
                          </p>
                          <progress class="asr-progress" value={asrDownloadProgress} max="100"
                          ></progress>
                          <span class="asr-progress-label">{Math.round(asrDownloadProgress)}%</span>
                        </div>
                      {:else if asrDownloadError}
                        <p class="help warn">
                          {$i18n("settings.speech.asrStatus.downloadFailed")}
                          {asrDownloadError}
                        </p>
                        <button
                          type="button"
                          class="ui-btn ui-btn-secondary asr-download-btn"
                          onclick={() => void ensureAsrModelDownload(draftSpeech.localAsrModel)}
                          disabled={!draftSpeech.enabled}
                        >
                          {$i18n("settings.speech.asrStatus.downloadButton")}
                        </button>
                      {:else}
                        <div class="help" class:warn={!asrStatus?.ready}>
                          {#if asrStatusLoading}
                            {$i18n("settings.speech.asrStatus.loading")}
                          {:else if asrStatus?.ready}
                            {$i18n(
                              `settings.speech.asrStatus.ready.${draftSpeech.localAsrModel}` as MessageKey,
                            )}
                          {:else}
                            <p class="asr-missing-text">
                              {$i18n("settings.speech.asrStatus.missing")}
                            </p>
                            <button
                              type="button"
                              class="ui-btn ui-btn-secondary asr-download-btn"
                              onclick={() => void ensureAsrModelDownload(draftSpeech.localAsrModel)}
                              disabled={!draftSpeech.enabled}
                            >
                              {$i18n("settings.speech.asrStatus.downloadButton")}
                            </button>
                          {/if}
                        </div>
                      {/if}
                    {/if}
                  {/if}
                </div>
              {/key}
            </section>

            {#if speechSubSection === "tests" && isGeminiSpeechSelected}
              <section class="ui-card ui-enter-rise">
                <div class="card-header">
                  <h2>{$i18n("settings.speech.apiKey.title")}</h2>
                  <p>
                    {$i18n("settings.speech.apiKeyHelp")}
                  </p>
                </div>

                <p class="help">
                  {$i18n("settings.speech.apiKey.freeKeyPrompt")}
                  <button
                    type="button"
                    class="ui-btn ui-btn-link"
                    onclick={() => void openExternalUrl(GEMINI_API_KEY_URL)}
                  >
                    {$i18n("settings.speech.apiKey.freeKeyLink")}
                  </button>
                </p>

                <dl class="info-grid compact">
                  <div>
                    <dt>{$i18n("settings.speech.apiKey.statusLabel")}</dt>
                    <dd>
                      <span class="ui-chip" data-tone={apiKeyStored ? "accepted" : "idle"}>
                        {apiKeyStored
                          ? $i18n("settings.speech.apiKey.stored")
                          : $i18n("settings.speech.apiKey.notStored")}
                      </span>
                    </dd>
                  </div>
                </dl>

                <label class="field">
                  <span class="field-label">{$i18n("settings.speech.apiKey.fieldLabel")}</span>
                  <input
                    type="password"
                    bind:value={apiKeyInput}
                    placeholder={apiKeyStored
                      ? $i18n("settings.speech.apiKey.placeholderReplace")
                      : $i18n("settings.speech.apiKey.placeholderNew")}
                    autocomplete="off"
                  />
                </label>

                {#if apiKeyMessage}
                  <p
                    class="api-key-message"
                    class:success={apiKeyMessageTone === "success"}
                    class:error={apiKeyMessageTone === "error"}
                  >
                    {apiKeyMessage}
                  </p>
                {/if}

                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-primary"
                    onclick={() => void handleSaveApiKey()}
                    disabled={apiKeyBusy}
                  >
                    {$i18n("settings.speech.apiKey.save")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestApiKey()}
                    disabled={apiKeyBusy}
                  >
                    {$i18n("settings.speech.apiKey.test")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary ui-btn-danger"
                    onclick={() => void handleRemoveApiKey()}
                    disabled={apiKeyBusy || !apiKeyStored}
                  >
                    {$i18n("settings.speech.apiKey.remove")}
                  </button>
                </div>
              </section>
            {/if}

            {#if speechSubSection === "tests" && isGrokSpeechSelected}
              <section class="ui-card ui-enter-rise">
                <div class="card-header">
                  <h2>{$i18n("settings.speech.xaiApiKey.title")}</h2>
                  <p>
                    {$i18n("settings.speech.xaiApiKeyHelp")}
                  </p>
                </div>

                <p class="help">
                  {$i18n("settings.speech.xaiApiKey.freeKeyPrompt")}
                  <button
                    type="button"
                    class="ui-btn ui-btn-link"
                    onclick={() => void openExternalUrl(XAI_API_KEY_URL)}
                  >
                    {$i18n("settings.speech.xaiApiKey.freeKeyLink")}
                  </button>
                </p>

                <dl class="info-grid compact">
                  <div>
                    <dt>{$i18n("settings.speech.xaiApiKey.statusLabel")}</dt>
                    <dd>
                      <span class="ui-chip" data-tone={xaiApiKeyStored ? "accepted" : "idle"}>
                        {xaiApiKeyStored
                          ? $i18n("settings.speech.xaiApiKey.stored")
                          : $i18n("settings.speech.xaiApiKey.notStored")}
                      </span>
                    </dd>
                  </div>
                </dl>

                <label class="field">
                  <span class="field-label">{$i18n("settings.speech.xaiApiKey.fieldLabel")}</span>
                  <input
                    type="password"
                    bind:value={xaiApiKeyInput}
                    placeholder={xaiApiKeyStored
                      ? $i18n("settings.speech.xaiApiKey.placeholderReplace")
                      : $i18n("settings.speech.xaiApiKey.placeholderNew")}
                    autocomplete="off"
                  />
                </label>

                {#if xaiApiKeyMessage}
                  <p
                    class="api-key-message"
                    class:success={xaiApiKeyMessageTone === "success"}
                    class:error={xaiApiKeyMessageTone === "error"}
                  >
                    {xaiApiKeyMessage}
                  </p>
                {/if}

                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-primary"
                    onclick={() => void handleSaveXaiApiKey()}
                    disabled={xaiApiKeyBusy}
                  >
                    {$i18n("settings.speech.xaiApiKey.save")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestXaiApiKey()}
                    disabled={xaiApiKeyBusy}
                  >
                    {$i18n("settings.speech.xaiApiKey.test")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestXaiApiKeyNetwork()}
                    disabled={xaiApiKeyBusy}
                    title={$i18n("settings.speech.xaiApiKey.testNetworkHelp")}
                  >
                    {$i18n("settings.speech.xaiApiKey.testNetwork")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary ui-btn-danger"
                    onclick={() => void handleRemoveXaiApiKey()}
                    disabled={xaiApiKeyBusy || !xaiApiKeyStored}
                  >
                    {$i18n("settings.speech.xaiApiKey.remove")}
                  </button>
                </div>
                <p class="help">{$i18n("settings.speech.xaiApiKey.testNetworkHelp")}</p>
              </section>
            {/if}

            {#if speechSubSection === "tests" && isMistralSpeechSelected}
              <section class="ui-card ui-enter-rise">
                <div class="card-header">
                  <h2>{$i18n("settings.speech.mistralApiKey.title")}</h2>
                  <p>{$i18n("settings.speech.mistralApiKeyHelp")}</p>
                </div>

                <dl class="info-grid compact">
                  <div>
                    <dt>{$i18n("settings.speech.mistralApiKey.statusLabel")}</dt>
                    <dd>
                      <span class="ui-chip" data-tone={mistralApiKeyStored ? "accepted" : "idle"}>
                        {mistralApiKeyStored
                          ? $i18n("settings.speech.mistralApiKey.stored")
                          : $i18n("settings.speech.mistralApiKey.notStored")}
                      </span>
                    </dd>
                  </div>
                </dl>

                <label class="field">
                  <span class="field-label"
                    >{$i18n("settings.speech.mistralApiKey.fieldLabel")}</span
                  >
                  <input
                    type="password"
                    bind:value={mistralApiKeyInput}
                    placeholder={mistralApiKeyStored
                      ? $i18n("settings.speech.mistralApiKey.placeholderReplace")
                      : $i18n("settings.speech.mistralApiKey.placeholderNew")}
                    autocomplete="off"
                  />
                </label>

                <label class="field checkbox-field">
                  <input
                    type="checkbox"
                    checked={draftSpeech.mistralRealtimeEnabled}
                    onchange={(event) => {
                      draftSpeech = {
                        ...draftSpeech,
                        mistralRealtimeEnabled: (event.currentTarget as HTMLInputElement).checked,
                      };
                      markDirty();
                    }}
                  />
                  <span>{$i18n("settings.speech.mistralRealtime.enabled")}</span>
                </label>
                <p class="help">{$i18n("settings.speech.mistralRealtime.help")}</p>

                {#if draftSpeech.mistralRealtimeEnabled}
                  <label class="field">
                    <span class="field-label"
                      >{$i18n("settings.speech.mistralRealtime.delayLabel")}</span
                    >
                    <select
                      value={String(draftSpeech.mistralTargetStreamingDelayMs)}
                      onchange={(event) => {
                        draftSpeech = {
                          ...draftSpeech,
                          mistralTargetStreamingDelayMs: Number(
                            (event.currentTarget as HTMLSelectElement).value,
                          ),
                        };
                        markDirty();
                      }}
                    >
                      <option value="240">240</option>
                      <option value="480">480</option>
                      <option value="960">960</option>
                    </select>
                  </label>
                  <p class="help">{$i18n("settings.speech.mistralRealtime.delayHelp")}</p>
                {/if}

                <label class="field">
                  <span class="field-label">{$i18n("settings.speech.mistralVoiceId.label")}</span>
                  <select
                    value={draftSpeech.mistralVoiceId}
                    onchange={(event) => {
                      draftSpeech = {
                        ...draftSpeech,
                        mistralVoiceId: (event.currentTarget as HTMLSelectElement).value,
                      };
                      markDirty();
                    }}
                    disabled={mistralVoicesLoading}
                  >
                    <option value="">{$i18n("settings.speech.mistralVoiceId.default")}</option>
                    {#each mistralVoiceCatalog as voice (voice.id)}
                      <option value={voice.id}>
                        {voice.name}{voice.language ? ` (${voice.language})` : ""}
                      </option>
                    {/each}
                    {#if draftSpeech.mistralVoiceId && !mistralVoiceCatalog.some((v) => v.id === draftSpeech.mistralVoiceId)}
                      <option value={draftSpeech.mistralVoiceId}
                        >{draftSpeech.mistralVoiceId}</option
                      >
                    {/if}
                  </select>
                </label>
                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void refreshMistralVoiceCatalog()}
                    disabled={mistralVoicesLoading || !mistralApiKeyStored}
                  >
                    {$i18n("settings.speech.mistralVoices.refresh")}
                  </button>
                </div>
                {#if mistralVoicesMessage}
                  <p class="help">{mistralVoicesMessage}</p>
                {/if}
                <p class="help">{$i18n("settings.speech.mistralVoiceId.help")}</p>

                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestMistralTts()}
                    disabled={mistralTtsTestBusy || !mistralApiKeyStored}
                  >
                    {mistralTtsTestBusy
                      ? $i18n("settings.speech.mistralTtsTest.testing")
                      : $i18n("settings.speech.mistralTtsTest.button")}
                  </button>
                </div>
                {#if mistralTtsTestMessage}
                  <p class="help" class:warn={mistralTtsTestTone === "error"}>
                    {mistralTtsTestMessage}
                  </p>
                {/if}

                {#if mistralApiKeyMessage}
                  <p
                    class="api-key-message"
                    class:success={mistralApiKeyMessageTone === "success"}
                    class:error={mistralApiKeyMessageTone === "error"}
                  >
                    {mistralApiKeyMessage}
                  </p>
                {/if}

                <div class="action-row">
                  <button
                    type="button"
                    class="ui-btn ui-btn-primary"
                    onclick={() => void handleSaveMistralApiKey()}
                    disabled={mistralApiKeyBusy}
                  >
                    {$i18n("settings.speech.mistralApiKey.save")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestMistralApiKey(false)}
                    disabled={mistralApiKeyBusy}
                  >
                    {$i18n("settings.speech.mistralApiKey.test")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary"
                    onclick={() => void handleTestMistralApiKey(true)}
                    disabled={mistralApiKeyBusy}
                    title={$i18n("settings.speech.mistralApiKey.testNetworkHelp")}
                  >
                    {$i18n("settings.speech.mistralApiKey.testNetwork")}
                  </button>
                  <button
                    type="button"
                    class="ui-btn ui-btn-secondary ui-btn-danger"
                    onclick={() => void handleRemoveMistralApiKey()}
                    disabled={mistralApiKeyBusy || !mistralApiKeyStored}
                  >
                    {$i18n("settings.speech.mistralApiKey.remove")}
                  </button>
                </div>
                <p class="help">{$i18n("settings.speech.mistralApiKey.testNetworkHelp")}</p>
              </section>
            {/if}
          {/if}

          {#if activeSection === "llmProviders"}
            <LlmProvidersSection {sessionId} {advertisedCapabilities} {wsSend} />
          {/if}

          {#if activeSection === "localAgent"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.localAgent.title")}</h2>
                <p>{$i18n("settings.localAgent.description")}</p>
              </div>

              <label class="field toggle-field">
                <input
                  type="checkbox"
                  bind:checked={draftLocalAgentEnabled}
                  onchange={() => (dirty = true)}
                />
                <span>{$i18n("settings.localAgent.enable")}</span>
              </label>
              <p class="help">{$i18n("settings.localAgent.enable.help")}</p>

              {#if draftLocalAgentEnabled}
                <fieldset class="field">
                  <legend>{$i18n("settings.localAgent.providerSource.label")}</legend>
                  <label class="radio-field">
                    <input
                      type="radio"
                      name="localAgentProviderSource"
                      value="aurago"
                      checked={draftLocalAgentProviderSource === "aurago"}
                      onchange={() => {
                        draftLocalAgentProviderSource = "aurago";
                        dirty = true;
                      }}
                    />
                    <span>{$i18n("settings.localAgent.providerSource.aurago")}</span>
                  </label>
                  <label class="radio-field">
                    <input
                      type="radio"
                      name="localAgentProviderSource"
                      value="local"
                      checked={draftLocalAgentProviderSource === "local"}
                      onchange={() => {
                        draftLocalAgentProviderSource = "local";
                        dirty = true;
                      }}
                    />
                    <span>{$i18n("settings.localAgent.providerSource.local")}</span>
                  </label>
                  <label class="radio-field">
                    <input
                      type="radio"
                      name="localAgentProviderSource"
                      value="ollama"
                      checked={draftLocalAgentProviderSource === "ollama"}
                      onchange={() => {
                        draftLocalAgentProviderSource = "ollama";
                        dirty = true;
                      }}
                    />
                    <span>{$i18n("settings.localAgent.providerSource.ollama")}</span>
                  </label>
                </fieldset>

                {#if draftLocalAgentProviderSource === "aurago"}
                  <label class="field">
                    <span>{$i18n("settings.localAgent.auragoProvider.label")}</span>
                    <select
                      bind:value={draftLocalAgentAuragoProviderId}
                      onchange={() => (dirty = true)}
                    >
                      <option value=""
                        >{$i18n("settings.localAgent.auragoProvider.placeholder")}</option
                      >
                      {#each $providersState.providers as provider (provider.id)}
                        <option value={provider.id}>{provider.name} ({provider.model})</option>
                      {/each}
                    </select>
                  </label>
                  <p class="help">{$i18n("settings.localAgent.auragoProvider.help")}</p>
                {:else if draftLocalAgentProviderSource === "local"}
                  <label class="field">
                    <span>{$i18n("settings.localAgent.local.name")}</span>
                    <input
                      type="text"
                      bind:value={draftLocalAgentLocalName}
                      oninput={() => (dirty = true)}
                    />
                  </label>
                  <label class="field">
                    <span>{$i18n("settings.localAgent.local.baseUrl")}</span>
                    <input
                      type="text"
                      placeholder="https://api.example.com/v1"
                      bind:value={draftLocalAgentLocalBaseUrl}
                      oninput={() => (dirty = true)}
                    />
                  </label>
                  <label class="field">
                    <span>{$i18n("settings.localAgent.local.apiKey")}</span>
                    <input
                      type="password"
                      bind:value={draftLocalAgentLocalApiKey}
                      oninput={() => (dirty = true)}
                    />
                  </label>
                  <label class="field">
                    <span>{$i18n("settings.localAgent.local.model")}</span>
                    <input
                      type="text"
                      bind:value={draftLocalAgentLocalModel}
                      oninput={() => (dirty = true)}
                    />
                  </label>
                  <p class="help">{$i18n("settings.localAgent.local.help")}</p>
                {:else}
                  <label class="field">
                    <span>{$i18n("settings.localAgent.ollama.baseUrl")}</span>
                    <input
                      type="text"
                      placeholder={DEFAULT_OLLAMA_BASE_URL}
                      bind:value={draftLocalAgentOllamaBaseUrl}
                      oninput={() => (dirty = true)}
                    />
                  </label>
                  <label class="field">
                    <span>{$i18n("settings.localAgent.ollama.model")}</span>
                    <input
                      type="text"
                      list="ollama-model-options"
                      placeholder={$i18n("settings.localAgent.ollama.model.placeholder")}
                      bind:value={draftLocalAgentOllamaModel}
                      oninput={() => (dirty = true)}
                    />
                    <datalist id="ollama-model-options">
                      {#each ollamaModelOptions as model (model)}
                        <option value={model}></option>
                      {/each}
                    </datalist>
                  </label>
                  <div class="field">
                    <button
                      type="button"
                      class="ui-btn ui-btn-secondary"
                      onclick={() => void loadOllamaModels()}
                      disabled={ollamaModelsLoading}
                    >
                      {ollamaModelsLoading
                        ? $i18n("settings.localAgent.ollama.loadModels.loading")
                        : $i18n("settings.localAgent.ollama.loadModels")}
                    </button>
                    {#if ollamaModelsError}
                      <p class="help error">{ollamaModelsError}</p>
                    {/if}
                  </div>
                  <p class="help">{$i18n("settings.localAgent.ollama.help")}</p>
                {/if}

                <label class="field">
                  <span>{$i18n("settings.localAgent.maxSteps.label")}</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    bind:value={draftLocalAgentMaxSteps}
                    oninput={() => (dirty = true)}
                  />
                </label>
                <p class="help">{$i18n("settings.localAgent.maxSteps.help")}</p>
              {/if}
            </section>
          {/if}

          {#if activeSection === "about"}
            <section class="ui-card">
              <div class="card-header">
                <h2>{$i18n("settings.about.title")}</h2>
              </div>

              <dl class="info-grid">
                <div>
                  <dt>{$i18n("settings.about.version.label")}</dt>
                  <dd>{appVersion}</dd>
                </div>
                <div>
                  <dt>{$i18n("settings.about.protocol.label")}</dt>
                  <dd><code>agodesk.v1</code></dd>
                </div>
                <div>
                  <dt>{$i18n("settings.about.endpoint.label")}</dt>
                  <dd><code>/api/agodesk/ws</code></dd>
                </div>
              </dl>

              <div class="action-row">
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  disabled={updateCheckBusy}
                  onclick={() => void handleCheckForUpdates()}
                >
                  {updateCheckBusy
                    ? $i18n("settings.about.checkingForUpdates")
                    : $i18n("settings.about.checkForUpdates")}
                </button>
              </div>

              <p class="help">{$i18n("settings.about.docsHelp")}</p>
            </section>
          {/if}
        </div>
      {/key}
    </div>
  </div>

  {#if dirty}
    <footer class="settings-footer ui-enter-rise" out:fade={exitFade()}>
      <span class="footer-copy">{$i18n("settings.footer.unsaved")}</span>
      <div class="footer-actions">
        <button
          type="button"
          class="ui-btn ui-btn-secondary"
          onclick={discardChanges}
          disabled={saving}
        >
          {$i18n("settings.footer.discard")}
        </button>
        <button
          type="button"
          class="ui-btn ui-btn-primary"
          onclick={() => void save()}
          disabled={saving}
        >
          {$i18n("settings.saveAndConnect")}
        </button>
      </div>
    </footer>
  {/if}
</div>

<style>
  .settings-page {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: transparent;
    overflow: hidden;
    border-radius: inherit;
  }

  .settings-header {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-5);
    border-bottom: 1px solid var(--glass-border);
    background: var(--glass-surface);
    backdrop-filter: blur(var(--blur));
    -webkit-backdrop-filter: blur(var(--blur));
    box-shadow: var(--shadow-1);
    flex-wrap: nowrap;
    flex-shrink: 0;
  }

  .header-body {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    display: flex;
    align-items: center;
  }

  .header-copy {
    min-width: 0;
  }

  .header-copy h1 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 650;
    letter-spacing: -0.025em;
    text-wrap: balance;
  }

  .header-copy p {
    margin: 0.2rem 0 0;
    color: var(--color-muted);
    font-size: 0.875rem;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  .dirty-badge {
    font-size: 0.8125rem;
  }

  .settings-health-shell {
    flex-shrink: 0;
  }

  .settings-layout {
    display: grid;
    grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: var(--space-4);
    padding: var(--space-4);
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .settings-nav {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: var(--space-2);
    border-radius: var(--radius-xl);
    border: 1px solid var(--glass-border);
    background: var(
      --glass-surface-subtle,
      color-mix(in srgb, var(--glass-surface) 72%, transparent)
    );
    backdrop-filter: blur(var(--blur));
    -webkit-backdrop-filter: blur(var(--blur));
  }

  .nav-search {
    padding: var(--space-1) var(--space-2) var(--space-2);
  }

  .nav-search .ui-input {
    width: 100%;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .nav-item {
    display: grid;
    gap: 0.15rem;
    text-align: left;
    border: 1px solid transparent;
    border-radius: var(--radius-lg);
    padding: var(--space-3) var(--space-4);
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition:
      background var(--transition-fast),
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      transform var(--transition-fast);
  }

  .nav-item:hover {
    background: color-mix(in srgb, var(--color-accent) 8%, transparent);
  }

  .nav-item:active {
    transform: scale(0.98);
  }

  .nav-item.active {
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--glass-border));
    background: color-mix(in srgb, var(--color-accent) 12%, transparent);
    box-shadow: var(--accent-glow);
  }

  .nav-item:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .nav-label {
    font-weight: 600;
    font-size: 0.9375rem;
  }

  .nav-hint {
    font-size: 0.75rem;
    color: var(--color-muted);
  }

  .settings-content {
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: grid;
    gap: 1rem;
    align-content: start;
    padding-right: 0.25rem;
    padding-bottom: var(--space-4);
  }

  .section-panel {
    display: grid;
    gap: var(--space-4);
    align-content: start;
    animation: ui-rise-in var(--dur-3) var(--ease-out) backwards;
  }

  .card-header h2 {
    margin: 0;
    font-size: 1rem;
  }

  .card-header p {
    margin: 0.35rem 0 0;
    color: var(--color-muted);
    font-size: 0.875rem;
    line-height: 1.45;
  }

  .field {
    display: grid;
    gap: 0.45rem;
    margin-top: 1rem;
  }

  .field.compact {
    margin-top: 0;
  }

  .field-label {
    font-size: 0.875rem;
    font-weight: 600;
  }

  .checkbox-field {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    margin-top: 1rem;
    cursor: pointer;
  }

  .checkbox-field.inline {
    margin-top: 0;
  }

  .checkbox-field input {
    margin-top: 0.15rem;
  }

  .checkbox-field input[type="checkbox"],
  .toggle-field input[type="checkbox"],
  .radio-field input[type="radio"],
  .field input[type="range"] {
    accent-color: var(--color-accent);
  }

  .toggle-field,
  .radio-field {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    cursor: pointer;
  }

  input[type="url"],
  input[type="text"],
  input[type="password"],
  input[type="number"],
  select {
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-md);
    padding: 0.7rem 0.8rem;
    background: var(--color-input-bg);
    color: var(--color-text);
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      opacity var(--transition-fast);
  }

  input[type="url"]:hover:not(:disabled):not(:focus-visible),
  input[type="text"]:hover:not(:disabled):not(:focus-visible),
  input[type="password"]:hover:not(:disabled):not(:focus-visible),
  input[type="number"]:hover:not(:disabled):not(:focus-visible),
  select:hover:not(:disabled):not(:focus-visible) {
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
  }

  input[type="url"]:focus-visible,
  input[type="text"]:focus-visible,
  input[type="password"]:focus-visible,
  input[type="number"]:focus-visible,
  select:focus-visible {
    outline: none;
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--glass-border));
    box-shadow: var(--accent-glow);
  }

  input[type="url"]:disabled,
  input[type="text"]:disabled,
  input[type="password"]:disabled,
  input[type="number"]:disabled,
  select:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  input[type="range"] {
    width: 100%;
  }

  .help,
  .field-help {
    margin: 0.75rem 0 0;
    font-size: 0.8125rem;
    color: var(--color-muted);
    line-height: 1.5;
  }

  /* Inside a .field the grid gap already spaces the hint. */
  .field > .field-help {
    margin: 0;
  }

  .help.warn,
  .help.warning {
    color: var(--color-text);
    padding: 0.65rem 0.75rem;
    border-radius: 0.5rem;
    border: 1px solid color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
    background: color-mix(in srgb, var(--color-accent) 8%, var(--color-input-bg));
  }

  .help.error {
    color: var(--color-danger);
  }

  .asr-download {
    margin-top: 0.75rem;
    display: grid;
    gap: 0.45rem;
  }

  .asr-progress {
    width: 100%;
    height: 0.45rem;
    accent-color: var(--color-accent);
  }

  .asr-progress-label {
    font-size: 0.75rem;
    color: var(--color-muted);
  }

  .asr-download-btn {
    margin-top: 0.65rem;
  }

  .tts-test {
    margin-top: 0.85rem;
    display: grid;
    gap: 0.55rem;
  }

  .tts-test-input {
    width: 100%;
    min-height: 3.25rem;
    resize: vertical;
    font: inherit;
    padding: 0.55rem 0.65rem;
    border-radius: 0.5rem;
    border: 1px solid var(--color-border);
    background: var(--color-input-bg);
    color: var(--color-text);
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      opacity var(--transition-fast);
  }

  .tts-test-input:hover:not(:disabled):not(:focus-visible) {
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
  }

  .tts-test-input:focus-visible {
    outline: none;
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--glass-border));
    box-shadow: var(--accent-glow);
  }

  .tts-test-input:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .tts-test-btn {
    justify-self: start;
  }

  .asr-missing-text {
    margin: 0;
  }

  .preset-grid,
  .theme-grid,
  .locale-grid,
  .sound-theme-grid {
    display: grid;
    gap: 0.65rem;
    margin-top: 1rem;
  }

  .preset-grid {
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  }

  .theme-grid,
  .locale-grid {
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  }

  .sound-theme-grid {
    grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  }

  .provider-fieldset {
    border: none;
    margin: var(--space-3) 0 0;
    padding: 0;
    transition: opacity var(--transition-fast);
  }

  .provider-fieldset:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  /* Cards inside a disabled fieldset give no hover or press feedback; the cursor falls through. */
  .provider-fieldset:disabled .provider-card {
    pointer-events: none;
  }

  .provider-fieldset legend {
    font-size: 0.8125rem;
    font-weight: 600;
    margin-bottom: var(--space-2);
  }

  .provider-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-2);
  }

  .provider-card input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .provider-title {
    font-weight: 600;
    font-size: 0.875rem;
  }

  .provider-hint {
    font-size: 0.75rem;
    color: var(--color-muted);
    line-height: 1.4;
  }

  .preset-card,
  .theme-card,
  .locale-card,
  .sound-theme-card,
  .provider-card {
    display: grid;
    gap: 0.25rem;
    text-align: left;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-lg);
    padding: var(--space-3);
    background: color-mix(in srgb, var(--glass-surface) 80%, transparent);
    cursor: pointer;
    color: inherit;
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      background var(--transition-fast),
      transform var(--transition-fast);
  }

  /* Hover and pressed come before .selected, so a selected card keeps its own look. */
  .preset-card:hover,
  .theme-card:hover,
  .locale-card:hover,
  .sound-theme-card:hover,
  .provider-card:hover {
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--color-border));
  }

  .preset-card:active,
  .theme-card:active,
  .locale-card:active,
  .provider-card:active {
    transform: scale(0.98);
  }

  /* Pressing the preview button inside the card presses the button only. */
  .sound-theme-card:active:not(:has(.sound-preview-btn:active)) {
    transform: scale(0.98);
  }

  .preset-card.selected,
  .theme-card.selected,
  .locale-card.selected,
  .sound-theme-card.selected,
  .provider-card.selected {
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--glass-border));
    background: color-mix(in srgb, var(--color-accent) 10%, var(--color-input-bg));
    box-shadow: var(--accent-glow);
  }

  /*
   * The radio input inside a card is visually hidden, so the card shows the focus ring. :has(:focus-visible)
   * instead of :focus-within: the ring stays a keyboard cue and does not linger after a mouse click, and
   * it does not light up when only the preview button inside a sound card has focus.
   */
  .theme-card:has(input:focus-visible),
  .locale-card:has(input:focus-visible),
  .sound-theme-card:has(input:focus-visible),
  .provider-card:has(input:focus-visible) {
    box-shadow: var(--focus-ring);
  }

  /* The spotlight layer is appended as the last child, so the description is one of the last two. */
  .preset-card span:nth-last-child(-n + 2),
  .theme-card span:nth-last-child(-n + 2) {
    font-size: 0.8125rem;
    color: var(--color-muted);
  }

  .theme-card input,
  .locale-card input,
  .sound-theme-card input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .theme-icon {
    font-size: 1.25rem;
  }

  .ui-theme-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: 0.65rem;
    margin-top: 1rem;
  }

  .ui-theme-card {
    display: grid;
    gap: 0.35rem;
    text-align: left;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-lg);
    padding: var(--space-3);
    background: color-mix(in srgb, var(--glass-surface) 80%, transparent);
    cursor: pointer;
    color: inherit;
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      background var(--transition-fast),
      transform var(--transition-fast);
  }

  .ui-theme-card:hover {
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--color-border));
  }

  .ui-theme-card:active {
    transform: scale(0.98);
  }

  .ui-theme-card.selected {
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--glass-border));
    background: color-mix(in srgb, var(--color-accent) 10%, var(--color-input-bg));
    box-shadow: var(--accent-glow);
  }

  .ui-theme-dots {
    display: inline-flex;
    gap: 0.3rem;
  }

  .ui-theme-dot {
    width: 1.1rem;
    height: 1.1rem;
    border-radius: var(--radius-full);
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
  }

  .ui-theme-card strong {
    font-size: 0.9rem;
  }

  .ui-theme-desc {
    font-size: 0.8125rem;
    color: var(--color-muted);
    line-height: 1.4;
  }

  .sound-preview-btn {
    justify-self: start;
    margin-top: 0.25rem;
  }

  .limits-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: 0.75rem;
    margin-top: 0.5rem;
  }

  .file-roots-list {
    list-style: none;
    margin: 1rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }

  .file-root-row {
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-lg);
    padding: var(--space-3);
    background: color-mix(in srgb, var(--glass-surface) 80%, transparent);
    display: grid;
    gap: var(--space-3);
  }

  .file-root-fields {
    display: grid;
    gap: 0.65rem;
  }

  .file-root-perms {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    align-items: center;
  }

  .path-display {
    display: block;
    padding: 0.55rem 0.65rem;
    border-radius: var(--radius-md);
    background: var(--glass-surface);
    border: 1px solid var(--glass-border);
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 0.85rem 1rem;
    margin: 1rem 0 0;
  }

  .info-grid.compact {
    margin-top: 0.75rem;
  }

  .negotiation-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .negotiation-grid dd {
    margin: 0;
  }

  .help.warn,
  .help.warning {
    color: var(--color-warning);
  }

  .info-grid dt,
  .meta-list dt {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-muted);
    margin-bottom: 0.2rem;
  }

  .info-grid dd,
  .meta-list dd {
    margin: 0;
    font-size: 0.9375rem;
  }

  .field-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--space-3);
  }

  .root-list,
  .meta-list {
    list-style: none;
    margin: var(--space-4) 0 0;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }

  .root-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .back-button {
    flex-shrink: 0;
  }

  .action-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }

  .error-box {
    margin: var(--space-4) 0 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-system-bg);
    color: var(--color-system-text);
    font-size: 0.875rem;
  }

  .status-block {
    margin: var(--space-4) 0 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-system-bg);
  }

  .status-block p {
    margin: 0;
  }

  .status-warning {
    color: var(--color-warning);
    background: var(--color-warning-soft);
  }

  .api-key-message {
    margin: var(--space-3) 0 0;
    font-size: 0.875rem;
  }

  .api-key-message.success {
    color: var(--color-success, #15803d);
  }

  .api-key-message.error {
    color: var(--color-danger);
  }

  .settings-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-3) var(--space-5);
    border-top: 1px solid var(--glass-border);
    background: var(--glass-surface);
    backdrop-filter: blur(var(--blur));
    border-radius: 0 0 var(--radius-window) var(--radius-window);
    -webkit-backdrop-filter: blur(var(--blur));
    box-shadow: var(--shadow-1);
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  .footer-copy {
    font-size: 0.875rem;
    color: var(--color-muted);
  }

  .footer-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  code {
    font-family: var(--font-mono);
    font-size: 0.8125rem;
  }

  .speech-subnav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .speech-subnav-item {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-full);
    background: color-mix(in srgb, var(--glass-surface) 70%, transparent);
    color: inherit;
    padding: 0.35rem 0.85rem;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background var(--transition-fast),
      border-color var(--transition-fast),
      color var(--transition-fast),
      transform var(--transition-fast),
      opacity var(--transition-fast),
      box-shadow var(--transition-fast);
  }

  /* The accent tint sits on the resting glass, so the pill does not turn see-through on hover. */
  .speech-subnav-item:hover:not(:disabled):not(.active) {
    background: color-mix(
      in srgb,
      var(--color-accent) 10%,
      color-mix(in srgb, var(--glass-surface) 70%, transparent)
    );
    color: var(--color-text-strong);
  }

  .speech-subnav-item:active:not(:disabled) {
    transform: scale(0.98);
  }

  .speech-subnav-item.active {
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
    background: color-mix(in srgb, var(--color-accent) 12%, var(--glass-surface));
    color: var(--color-accent);
  }

  .speech-subnav-item:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  @media (max-width: 820px) {
    .settings-layout {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr;
    }

    .settings-nav {
      flex-direction: row;
      min-height: auto;
      max-height: none;
      overflow-x: auto;
      overflow-y: hidden;
      padding-bottom: 0.25rem;
    }

    .nav-item {
      min-width: 8.5rem;
      flex: 0 0 auto;
    }

    .nav-hint {
      display: none;
    }
  }
</style>
