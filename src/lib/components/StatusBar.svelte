<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import { i18n } from "../i18n";
  import type { ConnectionStatus, SessionStatus, ThemeMode } from "../types/protocol";
  import { hasAdvertisedRemoteDesktopCapture } from "../types/protocol";
  import type { MessageKey } from "../i18n/types";
  import { playUiSound } from "../services/ui-sounds";
  import WindowControls from "./WindowControls.svelte";
  import Icon from "./Icon.svelte";
  import { returnFocusToTrigger, setFocusTrigger } from "../actions/focusTrap";
  import { enterScale, exitFade } from "../services/ui-transitions";
  import type { CompanionPresenceTone } from "../services/companion-presence";
  import type { CompanionState } from "../services/companion-state";

  interface Props {
    serverUrl?: string;
    theme?: ThemeMode;
    sessionStatus?: SessionStatus;
    connectionStatus?: ConnectionStatus;
    advertisedCapabilities?: string[];
    desktopControlEnabled?: boolean;
    desktopOpening?: boolean;
    minimizeToTray?: boolean;
    voiceResponsesEnabled?: boolean;
    historyEnabled?: boolean;
    historyActive?: boolean;
    integrationsEnabled?: boolean;
    integrationsActive?: boolean;
    integrationsCount?: number;
    warningsEnabled?: boolean;
    warningsActive?: boolean;
    warningsUnacknowledged?: number;
    companionTone?: CompanionPresenceTone;
    companionState?: CompanionState;
    speechActive?: boolean;
    requestInFlight?: boolean;
    onOpenSettings?: () => void;
    onOpenDesktop?: () => void;
    onFocusPairing?: () => void;
    onReconnect?: () => void;
    onToggleTheme?: () => void;
    onToggleVoiceOutput?: () => void;
    onToggleHistory?: () => void;
    onToggleIntegrations?: () => void;
    onToggleWarnings?: () => void;
  }

  let {
    serverUrl = "",
    theme = "system",
    sessionStatus = "idle",
    connectionStatus = "disconnected",
    advertisedCapabilities = [],
    desktopControlEnabled = true,
    desktopOpening = false,
    minimizeToTray = false,
    voiceResponsesEnabled = true,
    historyEnabled = false,
    historyActive = false,
    integrationsEnabled = false,
    integrationsActive = false,
    integrationsCount = 0,
    warningsEnabled = false,
    warningsActive = false,
    warningsUnacknowledged = 0,
    companionTone = "ready",
    companionState = "idle",
    speechActive = false,
    requestInFlight = false,
    onOpenSettings,
    onOpenDesktop,
    onFocusPairing,
    onReconnect,
    onToggleTheme,
    onToggleVoiceOutput,
    onToggleHistory,
    onToggleIntegrations,
    onToggleWarnings,
  }: Props = $props();

  const currentThemeLabel = $derived($i18n(`theme.${theme}` as MessageKey));

  const sessionHint = $derived.by(() => {
    switch (sessionStatus) {
      case "awaiting_pairing":
        return $i18n("statusBar.session.awaiting_pairing");
      case "accepted":
        return $i18n("statusBar.session.accepted");
      case "loopback":
        return $i18n("statusBar.session.loopback");
      case "error":
        return $i18n("statusBar.session.error");
      default:
        return "";
    }
  });

  const remoteDesktopReady = $derived(
    desktopControlEnabled && hasAdvertisedRemoteDesktopCapture(advertisedCapabilities),
  );

  const remoteStatus = $derived(
    !desktopControlEnabled
      ? $i18n("statusBar.desktop.disabled")
      : sessionStatus === "accepted" || sessionStatus === "loopback"
        ? $i18n(remoteDesktopReady ? "statusBar.remote.ready" : "statusBar.remote.missing")
        : "",
  );

  const themeIcon = $derived(
    theme === "light" ? "sun" : theme === "dark" ? "moon" : ("system" as const),
  );

  let overflowOpen = $state(false);
  let overflowWrapEl = $state<HTMLDivElement | undefined>();
  let overflowToggleEl = $state<HTMLButtonElement | undefined>();
  let overflowMenuEl = $state<HTMLDivElement | undefined>();
  let overflowFocusIndex = $state(0);

  function handleReconnect(): void {
    playUiSound("notice");
    onReconnect?.();
    overflowOpen = false;
  }

  function toggleOverflow(): void {
    if (!overflowOpen && overflowToggleEl) {
      setFocusTrigger(overflowToggleEl);
    }
    overflowOpen = !overflowOpen;
    if (overflowOpen) {
      overflowFocusIndex = 0;
    }
  }

  function runOverflowAction(action: () => void): void {
    action();
    overflowOpen = false;
    returnFocusToTrigger();
  }

  function overflowItems(): HTMLButtonElement[] {
    if (!overflowMenuEl) {
      return [];
    }
    return [...overflowMenuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  }

  function focusOverflowItem(index: number): void {
    const items = overflowItems();
    if (items.length === 0) {
      return;
    }
    const next = Math.max(0, Math.min(index, items.length - 1));
    overflowFocusIndex = next;
    items[next]?.focus();
  }

  function handleOverflowKeydown(event: KeyboardEvent): void {
    const items = overflowItems();
    if (items.length === 0) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusOverflowItem((overflowFocusIndex + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusOverflowItem((overflowFocusIndex - 1 + items.length) % items.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOverflowItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOverflowItem(items.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      overflowOpen = false;
      returnFocusToTrigger();
    }
  }

  $effect(() => {
    if (!overflowOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && overflowWrapEl?.contains(target)) {
        return;
      }
      overflowOpen = false;
    };
    document.addEventListener("mousedown", handlePointerDown);
    queueMicrotask(() => focusOverflowItem(0));
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  });
</script>

<header class="status-bar aurora-surface" data-tauri-drag-region>
  <div class="status-cluster" data-tauri-drag-region>
    <button
      class="status-pill"
      type="button"
      title={connectionStatus === "disconnected" || connectionStatus === "error"
        ? $i18n("statusBar.reconnect")
        : sessionStatus === "awaiting_pairing" || sessionStatus === "error"
          ? $i18n("pairing.title")
          : $i18n(`connection.status.${connectionStatus}`)}
      aria-label={connectionStatus === "disconnected" || connectionStatus === "error"
        ? $i18n("statusBar.reconnect")
        : sessionStatus === "awaiting_pairing" || sessionStatus === "error"
          ? $i18n("pairing.title")
          : $i18n(`connection.status.${connectionStatus}`)}
      onclick={() => {
        if (connectionStatus === "disconnected" || connectionStatus === "error") {
          handleReconnect();
          return;
        }
        if (sessionStatus === "awaiting_pairing" || sessionStatus === "error") {
          onFocusPairing?.();
        }
      }}
    >
      <span
        class="companion-orb"
        data-state={companionState}
        data-tone={companionTone}
        data-status={connectionStatus}
        class:companion-live={speechActive || requestInFlight}
        aria-hidden="true"
      >
        <span class="companion-orb-core"></span>
        <span class="companion-orb-ring"></span>
      </span>
      <span class="status-copy">
        <span class="status-line">
          <span class="connection-label">{$i18n(`connection.status.${connectionStatus}`)}</span>
          {#if sessionHint}
            <span class="session-sep" aria-hidden="true">·</span>
            <span class="session">{sessionHint}</span>
          {/if}
        </span>
        {#if remoteStatus}
          <span class="compact-remote" class:ready={remoteDesktopReady} title={remoteStatus}>
            {remoteStatus}
          </span>
        {/if}
        {#if serverUrl}
          <span class="url" title={serverUrl}>{serverUrl}</span>
        {/if}
      </span>
    </button>

    {#if remoteStatus}
      <span
        class="ui-chip status-chip"
        data-tone={!desktopControlEnabled
          ? "idle"
          : remoteDesktopReady
            ? "connected"
            : "awaiting_pairing"}
      >
        {remoteStatus}
      </span>
    {/if}
  </div>

  <div class="titlebar-drag" data-tauri-drag-region aria-hidden="true"></div>

  <div class="actions">
    <button
      class="ui-btn ui-btn-secondary ui-btn-icon btn-desktop"
      type="button"
      title={$i18n("statusBar.auragoDesktop.open")}
      aria-label={$i18n("statusBar.auragoDesktop.open")}
      aria-busy={desktopOpening}
      disabled={!serverUrl.trim() || desktopOpening}
      onclick={() => onOpenDesktop?.()}
    >
      <Icon name="desktop" size={17} />
      <span>{$i18n("statusBar.auragoDesktop.label")}</span>
    </button>

    {#if historyEnabled}
      <button
        class="ui-btn ui-btn-secondary ui-btn-icon compact-hide"
        class:is-active={historyActive}
        type="button"
        title={$i18n("chatView.history.title")}
        aria-label={$i18n("chatView.history.toggle.ariaLabel")}
        aria-pressed={historyActive}
        onclick={() => onToggleHistory?.()}
      >
        <Icon name="history" size={15} />
      </button>
    {/if}

    {#if integrationsEnabled}
      <button
        class="ui-btn ui-btn-secondary ui-btn-icon compact-hide"
        class:is-active={integrationsActive}
        type="button"
        title={$i18n("integrations.title")}
        aria-label={$i18n("integrations.toggle.ariaLabel")}
        aria-pressed={integrationsActive}
        onclick={() => onToggleIntegrations?.()}
      >
        <Icon name="integrations" size={15} />
        {#if integrationsCount > 0}
          <span class="action-badge">{integrationsCount > 9 ? "9+" : integrationsCount}</span>
        {/if}
      </button>
    {/if}

    {#if warningsEnabled}
      <button
        class="ui-btn ui-btn-secondary ui-btn-icon compact-hide"
        class:is-active={warningsActive}
        type="button"
        title={warningsUnacknowledged > 0
          ? `${warningsUnacknowledged} ${$i18n("warnings.unacknowledgedLabel")}`
          : $i18n("warnings.title")}
        aria-label={$i18n("warnings.toggle.ariaLabel")}
        aria-pressed={warningsActive}
        onclick={() => onToggleWarnings?.()}
      >
        <Icon name="bell" size={15} />
        {#if warningsUnacknowledged > 0}
          <span class="action-badge warning"
            >{warningsUnacknowledged > 9 ? "9+" : warningsUnacknowledged}</span
          >
        {/if}
      </button>
    {/if}

    <button
      class="ui-btn ui-btn-secondary ui-btn-icon compact-hide"
      class:is-active={voiceResponsesEnabled}
      type="button"
      title={voiceResponsesEnabled
        ? $i18n("statusBar.voiceOutput.on.title")
        : $i18n("statusBar.voiceOutput.off.title")}
      aria-label={$i18n("statusBar.voiceOutput.toggle.ariaLabel")}
      aria-pressed={voiceResponsesEnabled}
      onclick={() => onToggleVoiceOutput?.()}
    >
      <Icon name={voiceResponsesEnabled ? "voice-on" : "voice-off"} size={15} class="icon-voice" />
    </button>

    <button
      class="ui-btn ui-btn-secondary ui-btn-icon compact-hide"
      type="button"
      title={$i18n("statusBar.theme.toggle.title", { theme: currentThemeLabel })}
      aria-label={$i18n("statusBar.theme.toggle.ariaLabel", {
        theme: currentThemeLabel,
      })}
      onclick={() => onToggleTheme?.()}
    >
      <Icon name={themeIcon} size={15} class="icon-theme" />
    </button>

    {#if connectionStatus === "disconnected" || connectionStatus === "error"}
      <button class="ui-btn ui-btn-secondary compact-hide" type="button" onclick={handleReconnect}>
        {$i18n("statusBar.reconnect")}
      </button>
    {/if}

    <div class="overflow-wrap compact-only" bind:this={overflowWrapEl}>
      <button
        bind:this={overflowToggleEl}
        class="ui-btn ui-btn-secondary ui-btn-icon"
        type="button"
        title={$i18n("statusBar.overflow.title")}
        aria-label={$i18n("statusBar.overflow.ariaLabel")}
        aria-expanded={overflowOpen}
        aria-haspopup="menu"
        onclick={toggleOverflow}
      >
        <Icon name="overflow" size={15} />
      </button>
      {#if overflowOpen}
        <div
          bind:this={overflowMenuEl}
          class="overflow-menu glass-panel"
          role="menu"
          tabindex="-1"
          onkeydown={handleOverflowKeydown}
          in:scale={enterScale()}
          out:fade={exitFade()}
        >
          {#if historyEnabled}
            <button
              type="button"
              class="overflow-item"
              class:is-active={historyActive}
              role="menuitem"
              onclick={() => runOverflowAction(() => onToggleHistory?.())}
            >
              {$i18n("chatView.history.title")}
            </button>
          {/if}
          {#if integrationsEnabled}
            <button
              type="button"
              class="overflow-item"
              class:is-active={integrationsActive}
              role="menuitem"
              onclick={() => runOverflowAction(() => onToggleIntegrations?.())}
            >
              {$i18n("integrations.title")}
              {#if integrationsCount > 0}
                <span class="overflow-badge"
                  >{integrationsCount > 9 ? "9+" : integrationsCount}</span
                >
              {/if}
            </button>
          {/if}
          {#if warningsEnabled}
            <button
              type="button"
              class="overflow-item"
              class:is-active={warningsActive}
              role="menuitem"
              onclick={() => runOverflowAction(() => onToggleWarnings?.())}
            >
              {$i18n("warnings.title")}
              {#if warningsUnacknowledged > 0}
                <span class="overflow-badge warning"
                  >{warningsUnacknowledged > 9 ? "9+" : warningsUnacknowledged}</span
                >
              {/if}
            </button>
          {/if}
          <button
            type="button"
            class="overflow-item"
            class:is-active={voiceResponsesEnabled}
            role="menuitem"
            onclick={() => runOverflowAction(() => onToggleVoiceOutput?.())}
          >
            {voiceResponsesEnabled
              ? $i18n("statusBar.voiceOutput.on.title")
              : $i18n("statusBar.voiceOutput.off.title")}
          </button>
          <button
            type="button"
            class="overflow-item"
            role="menuitem"
            onclick={() => runOverflowAction(() => onToggleTheme?.())}
          >
            {$i18n("statusBar.theme.toggle.title", { theme: currentThemeLabel })}
          </button>
          {#if connectionStatus === "disconnected" || connectionStatus === "error"}
            <button type="button" class="overflow-item" role="menuitem" onclick={handleReconnect}>
              {$i18n("statusBar.reconnect")}
            </button>
          {/if}
        </div>
      {/if}
    </div>

    <button
      class="ui-btn ui-btn-secondary ui-btn-icon btn-settings"
      type="button"
      title={$i18n("statusBar.settings.title")}
      aria-label={$i18n("statusBar.settings.ariaLabel")}
      onclick={() => onOpenSettings?.()}
    >
      <Icon name="settings" size={15} class="icon-settings" />
    </button>

    <WindowControls {minimizeToTray} />
  </div>
</header>

<style>
  .status-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    margin: var(--space-2) var(--space-3) 0;
    border-radius: var(--radius-xl);
    border: 1px solid var(--glass-border);
    backdrop-filter: blur(var(--blur));
    -webkit-backdrop-filter: blur(var(--blur));
    flex-shrink: 0;
    z-index: var(--z-status);
    /* Whole bar is a drag surface; interactive children use no-drag via app.css */
    cursor: default;
  }

  .status-cluster {
    container-type: inline-size;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    max-width: min(52%, 28rem);
    flex: 1 1 28rem;
  }

  .titlebar-drag {
    flex: 1 1 auto;
    align-self: stretch;
    min-width: 3rem;
    min-height: 2.25rem;
  }

  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--glass-surface) 60%, transparent);
    color: inherit;
    cursor: pointer;
    padding: var(--space-2) var(--space-3);
    min-width: 0;
    max-width: 100%;
    text-align: left;
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast),
      transform var(--transition-fast);
  }

  .status-pill:hover {
    border-color: color-mix(in srgb, var(--color-accent) 30%, var(--color-border));
    box-shadow: var(--accent-glow);
    transform: translateY(-1px);
  }

  .status-pill:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .status-pill:active {
    transform: translateY(0) scale(0.99);
  }

  .status-pill:hover .companion-orb-core {
    transform: scale(1.08);
  }

  .companion-orb {
    position: relative;
    display: grid;
    place-items: center;
    width: 2.35rem;
    height: 2.35rem;
    flex-shrink: 0;
  }

  .companion-orb-core {
    width: 1.35rem;
    height: 1.35rem;
    border-radius: var(--radius-full);
    background: var(--aurora-gradient);
    box-shadow: var(--accent-glow);
    transition:
      transform var(--motion-companion),
      box-shadow var(--dur-4) var(--ease-standard);
  }

  /*
   * Border and shadow follow the companion state through ordinary transitions. The pulse keyframes
   * below cannot be transitioned, so they read the colour from --orb-color (registered in app.css),
   * which this element blends itself.
   */
  .companion-orb-ring {
    --orb-color: var(--color-companion);
    position: absolute;
    inset: 0;
    border-radius: var(--radius-full);
    border: 1px solid color-mix(in srgb, var(--color-companion) 45%, transparent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-companion) 12%, transparent);
    transition:
      border-color var(--dur-4) var(--ease-standard),
      box-shadow var(--dur-4) var(--ease-standard),
      --orb-color var(--dur-4) var(--ease-standard);
  }

  .companion-orb[data-status="disconnected"],
  .companion-orb[data-status="error"] {
    --color-companion: var(--color-danger);
  }

  .companion-orb[data-status="connecting"] .companion-orb-core {
    opacity: 0.75;
  }

  @media (prefers-reduced-motion: no-preference) {
    .companion-orb.companion-live .companion-orb-ring {
      animation: status-ring-pulse 2.4s ease-in-out infinite;
    }

    .companion-orb[data-state="thinking"] .companion-orb-core {
      animation: aurora-spin-slow 3.2s linear infinite;
    }

    .companion-orb[data-state="listening"] .companion-orb-core {
      animation: aurora-breathe 1.8s ease-in-out infinite;
    }
  }

  @keyframes status-ring-pulse {
    0%,
    100% {
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--orb-color) 18%, transparent);
    }

    50% {
      box-shadow: 0 0 0 5px color-mix(in srgb, var(--orb-color) 32%, transparent);
    }
  }

  .status-copy {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.05rem;
    min-width: 0;
  }

  .status-line {
    display: inline-flex;
    align-items: baseline;
    gap: 0.35rem;
    flex-wrap: nowrap;
    min-width: 0;
    font-size: var(--font-size-md);
    font-weight: 500;
    line-height: 1.25;
  }

  .connection-label {
    color: var(--color-text);
    flex-shrink: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-sep {
    color: var(--color-muted);
    opacity: 0.55;
    flex-shrink: 0;
  }

  .session {
    font-size: var(--font-size-sm);
    color: var(--color-accent);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .url,
  .compact-remote {
    color: var(--color-muted);
    font-size: var(--font-size-xs);
    max-width: 12rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .status-chip {
    flex-shrink: 0;
    white-space: nowrap;
    pointer-events: none;
    user-select: none;
  }

  .compact-remote {
    display: none;
  }

  .compact-remote.ready {
    color: var(--color-success);
  }

  @container (max-width: 23rem) {
    .status-chip,
    .compact-remote + .url {
      display: none;
    }

    .compact-remote {
      display: block;
    }
  }

  @container (max-width: 17rem) {
    .session-sep,
    .session {
      display: none;
    }
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-shrink: 0;
  }

  :global(.icon-settings) {
    transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .btn-settings:hover :global(.icon-settings) {
    transform: rotate(45deg);
  }

  :global(.icon-theme),
  :global(.icon-voice) {
    transition: transform var(--transition-fast);
  }

  .ui-btn-icon:hover :global(.icon-theme),
  .ui-btn-icon:hover :global(.icon-voice) {
    transform: scale(1.04);
  }

  .ui-btn-icon.is-active {
    color: var(--color-accent);
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
    box-shadow: var(--accent-glow);
  }

  .ui-btn-icon.is-active:hover:not(:disabled) {
    color: var(--color-accent);
  }

  .ui-btn-icon {
    position: relative;
  }

  .btn-desktop {
    color: var(--color-accent);
    border-color: color-mix(in srgb, var(--color-accent) 28%, var(--color-border));
    background: color-mix(in srgb, var(--color-accent) 9%, var(--glass-surface));
  }

  .btn-desktop span {
    display: none;
  }

  @media (min-width: 900px) {
    .btn-desktop {
      width: auto;
      padding-inline: var(--space-3);
      font-size: var(--font-size-sm);
    }

    .btn-desktop span {
      display: inline;
    }
  }

  .action-badge {
    position: absolute;
    top: -0.25rem;
    right: -0.25rem;
    min-width: 1rem;
    height: 1rem;
    padding: 0 0.2rem;
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: white;
    font-size: 0.5625rem;
    font-weight: 700;
    display: grid;
    place-items: center;
    animation: badge-pop 380ms var(--ease-spring) both;
  }

  .action-badge.warning {
    background: var(--color-warning);
  }

  @keyframes badge-pop {
    from {
      opacity: 0;
      transform: scale(0.4);
    }

    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  .compact-only {
    display: none;
    position: relative;
  }

  .overflow-menu {
    position: absolute;
    top: calc(100% + var(--space-2));
    right: 0;
    min-width: 11rem;
    padding: var(--space-2);
    border-radius: var(--radius-lg);
    z-index: var(--z-panel);
    display: grid;
    gap: var(--space-1);
    transform-origin: top right;
    /* The status bar already blurs, so the menu cannot: keep it (nearly) opaque to stay readable. */
    background: color-mix(in srgb, var(--color-surface-solid) 97%, transparent);
  }

  .overflow-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    width: 100%;
    border: none;
    border-radius: var(--radius-md);
    background: transparent;
    color: inherit;
    padding: var(--space-2) var(--space-3);
    font: inherit;
    font-size: var(--font-size-sm);
    text-align: left;
    cursor: pointer;
    transition:
      background var(--transition-fast),
      box-shadow var(--transition-fast),
      transform var(--transition-fast);
  }

  .overflow-item:hover,
  .overflow-item.is-active,
  .overflow-item:focus-visible {
    background: color-mix(in srgb, var(--color-accent) 10%, transparent);
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .overflow-item:active {
    transform: scale(0.99);
  }

  .overflow-badge {
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: white;
    font-size: 0.625rem;
    font-weight: 700;
    padding: 0.1rem 0.35rem;
  }

  .overflow-badge.warning {
    background: var(--color-warning);
  }

  @media (max-width: 960px) {
    .actions {
      gap: var(--space-1);
    }
  }

  @media (max-width: 819px) {
    .compact-hide {
      display: none !important;
    }

    .compact-only {
      display: block;
    }

    .status-pill .url {
      max-width: 8rem;
    }
  }

  @media (max-width: 560px) {
    .status-pill .url {
      display: none;
    }

    .status-pill {
      padding: var(--space-1) var(--space-2);
      gap: var(--space-2);
    }
  }
</style>
