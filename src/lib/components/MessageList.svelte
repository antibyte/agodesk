<script lang="ts">
  import { tick, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { enterFade, exitFade } from "../services/ui-transitions";
  import { createEntranceTracker } from "../services/message-entrance";
  import { prefersReducedMotion } from "../services/motion";
  import { i18n } from "../i18n";
  import MessageBubble from "./MessageBubble.svelte";
  import ChatMediaBlock from "./ChatMediaBlock.svelte";
  import CompanionPresenceCard from "./CompanionPresenceCard.svelte";
  import { chatMessages } from "../stores/chat";
  import { personaState } from "../stores/persona";
  import { resolvePersonaWelcomeImage } from "../services/persona-display";
  import { deriveCompanionPresence } from "../services/companion-presence";
  import { formatDayLabel } from "../services/chat-format";
  import type { ChatMediaItem, ConnectionStatus, SessionStatus } from "../types/protocol";

  interface Props {
    awaitingResponse?: boolean;
    sessionStatus?: SessionStatus;
    connectionStatus?: ConnectionStatus;
    speechActive?: boolean;
    speechErrorMessage?: string;
    mediaItems?: ChatMediaItem[];
    mediaEnabled?: boolean;
    serverUrl?: string;
    onOpenEmbedded?: (url: string, title?: string) => void;
    onPairDevice?: () => void;
  }

  let {
    awaitingResponse = false,
    sessionStatus = "idle",
    connectionStatus = "disconnected",
    speechActive = false,
    speechErrorMessage = "",
    mediaItems = [],
    mediaEnabled = false,
    serverUrl = "",
    onOpenEmbedded,
    onPairDevice,
  }: Props = $props();

  let container: HTMLDivElement | undefined = $state();
  let shouldStickToBottom = $state(true);
  let lastSeenCount = $state(0);

  const entranceTracker = createEntranceTracker(untrack(() => $chatMessages.length));

  const newMessageCount = $derived(Math.max(0, $chatMessages.length - lastSeenCount));

  const showScrollFab = $derived(!shouldStickToBottom && $chatMessages.length > 0);

  const welcomePersonaImage = $derived(resolvePersonaWelcomeImage($personaState));

  const emptyPresence = $derived(
    deriveCompanionPresence({
      connectionStatus,
      sessionStatus,
      requestInFlight: awaitingResponse,
      speechActive,
      speechErrorMessage,
    }),
  );

  const showPairAction = $derived(
    sessionStatus === "awaiting_pairing" || sessionStatus === "error",
  );

  const scrollFabTitle = $derived(
    newMessageCount > 0
      ? $i18n("messageList.scrollToBottom.titleNew", {
          count: newMessageCount > 99 ? "99+" : String(newMessageCount),
        })
      : $i18n("messageList.scrollToBottom.titleGeneric"),
  );

  function handleScroll(): void {
    if (!container) {
      return;
    }
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldStickToBottom = distanceFromBottom < 48;
    if (shouldStickToBottom) {
      lastSeenCount = $chatMessages.length;
    }
  }

  // Following new content is instant: with `scroll-behavior: smooth` it would be an
  // animation chasing content that keeps growing, and handleScroll would read the
  // distance mid-flight. The button asks for "auto" (smooth, instant when reduced).
  async function stickToBottom(behavior: "instant" | "auto" = "instant"): Promise<void> {
    await tick();
    if (container && shouldStickToBottom) {
      container.scrollTo({ top: container.scrollHeight, behavior });
    }
  }

  async function scrollToBottom(): Promise<void> {
    shouldStickToBottom = true;
    lastSeenCount = $chatMessages.length;
    await stickToBottom("auto");
  }

  function dayLabelFor(timestamp: string, index: number): string {
    if (index === 0) {
      return formatDayLabel(timestamp);
    }
    const prev = $chatMessages[index - 1];
    const currentDay = formatDayLabel(timestamp);
    const prevDay = formatDayLabel(prev.timestamp);
    return currentDay !== prevDay ? currentDay : "";
  }

  $effect(() => {
    const messages = $chatMessages;
    void messages.length;
    void awaitingResponse;
    // Read untracked: this effect follows new content. If it also re-ran when the
    // flag flips, the button's smooth scroll would be cut short by an instant one.
    if (!untrack(() => shouldStickToBottom)) {
      return;
    }
    lastSeenCount = messages.length;
    void stickToBottom();
  });
</script>

<div class="message-list-wrap">
  <div
    class="message-list"
    bind:this={container}
    onscroll={handleScroll}
    aria-live="polite"
    aria-relevant="additions"
  >
    {#if $chatMessages.length === 0}
      <div class="empty">
        <CompanionPresenceCard
          state={emptyPresence}
          imageUrl={welcomePersonaImage.imageUrl}
          fallbackImageUrl={welcomePersonaImage.fallbackImageUrl}
          label={$personaState.persona}
          loading={$personaState.loading}
          primaryActionLabel={showPairAction ? $i18n("messageList.empty.pairDevice") : undefined}
          onPrimaryAction={showPairAction ? () => onPairDevice?.() : undefined}
          facts={[
            {
              label: $i18n("messageList.empty.title"),
              value: $i18n("messageList.empty.description"),
            },
          ]}
        />
      </div>
    {:else}
      {#each $chatMessages as message, index (message.id)}
        {@const dayLabel = dayLabelFor(message.timestamp, index)}
        {#if dayLabel}
          <div class="day-divider" role="separator">
            <span>{dayLabel}</span>
          </div>
        {/if}
        <MessageBubble
          {message}
          {index}
          {serverUrl}
          entrance={entranceTracker.entranceFor(
            index,
            $chatMessages.length,
            prefersReducedMotion(),
          )}
        />
      {/each}
      {#if mediaEnabled && mediaItems.length > 0}
        <div class="media-strip">
          {#each mediaItems as item (item.id)}
            <ChatMediaBlock {item} {serverUrl} {onOpenEmbedded} />
          {/each}
        </div>
      {/if}
      {#if awaitingResponse}
        <div class="thinking-orb-row" aria-label={$i18n("messageList.typing.ariaLabel")}>
          <span class="thinking-orb" aria-hidden="true">
            <span class="thinking-orb-core"></span>
            <span class="thinking-orb-ring"></span>
          </span>
          <span class="thinking-label">{$i18n("companionPresence.label.thinking")}</span>
        </div>
      {/if}
    {/if}
  </div>

  {#if showScrollFab}
    <button
      type="button"
      class="scroll-fab"
      title={scrollFabTitle}
      aria-label={$i18n("messageList.scrollToBottom.ariaLabel")}
      onclick={() => void scrollToBottom()}
      in:fade={enterFade()}
      out:fade={exitFade()}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 16 6 10h12l-6 6Z" fill="currentColor" />
      </svg>
      {#if newMessageCount > 0}
        <span class="badge">
          {newMessageCount > 99 ? $i18n("messageList.scrollBadge.overflow") : newMessageCount}
        </span>
      {/if}
    </button>
  {/if}
</div>

<style>
  .message-list-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .message-list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-5);
    scroll-behavior: smooth;
    font-variant-numeric: tabular-nums;
  }

  @media (prefers-reduced-motion: reduce) {
    .message-list {
      scroll-behavior: auto;
    }
  }

  :global(:root[data-reduce-motion="true"]) .message-list {
    scroll-behavior: auto;
  }

  @media (min-width: 1024px) {
    .message-list {
      align-items: center;
    }

    .message-list :global(.message-row) {
      width: 100%;
      max-width: 820px;
    }
  }

  .empty {
    margin: auto;
    width: 100%;
    max-width: 32rem;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-4);
  }

  .day-divider {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin: var(--space-2) 0;
    color: var(--color-footnote);
    font-size: var(--font-size-xs);
    font-weight: 500;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .day-divider::before,
  .day-divider::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--color-border-subtle);
  }

  .media-strip {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 100%;
    max-width: 820px;
    margin: 0 auto;
  }

  .thinking-orb-row {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    align-self: flex-start;
    margin-left: var(--space-2);
  }

  .thinking-orb {
    position: relative;
    width: 1.75rem;
    height: 1.75rem;
    display: grid;
    place-items: center;
  }

  .thinking-orb-core {
    width: 0.95rem;
    height: 0.95rem;
    border-radius: var(--radius-full);
    background: var(--aurora-gradient);
    animation: aurora-spin-slow 2.8s linear infinite;
  }

  .thinking-orb-ring {
    position: absolute;
    inset: 0;
    border-radius: var(--radius-full);
    border: 1px solid color-mix(in srgb, var(--color-companion) 40%, transparent);
    animation: status-ring-pulse 2s ease-in-out infinite;
  }

  .thinking-label {
    font-size: var(--font-size-sm);
    color: var(--color-muted);
  }

  @keyframes status-ring-pulse {
    0%,
    100% {
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-companion) 12%, transparent);
    }

    50% {
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-companion) 24%, transparent);
    }
  }

  .scroll-fab {
    position: absolute;
    right: var(--space-5);
    bottom: var(--space-4);
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-full);
    background: var(--glass-surface);
    color: var(--color-text);
    cursor: pointer;
    box-shadow: var(--shadow-2);
    backdrop-filter: blur(var(--blur));
    -webkit-backdrop-filter: blur(var(--blur));
    z-index: 2;
    transition:
      border-color var(--transition-fast),
      color var(--transition-fast),
      transform var(--transition-fast),
      box-shadow var(--transition-fast);
  }

  .scroll-fab:hover {
    border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
    color: var(--color-accent);
    transform: translateY(-2px);
    box-shadow: var(--accent-glow);
  }

  .scroll-fab:active {
    transform: translateY(0) scale(0.96);
  }

  .scroll-fab:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  .badge {
    position: absolute;
    top: -0.35rem;
    right: -0.35rem;
    min-width: 1.1rem;
    height: 1.1rem;
    padding: 0 0.25rem;
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: white;
    font-size: 0.625rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }

  @media (prefers-reduced-motion: reduce) {
    .thinking-orb-core,
    .thinking-orb-ring {
      animation: none;
    }
  }
</style>
