<script lang="ts">
  import { untrack } from "svelte";
  import type { ChatMessage } from "../types/protocol";
  import type { MessageEntrance } from "../services/message-entrance";
  import ChatMessageBody from "./ChatMessageBody.svelte";
  import ChatUserAttachmentPreview from "./ChatUserAttachmentPreview.svelte";
  import PersonaAvatar from "./PersonaAvatar.svelte";
  import { formatMessageTime, messageGroupMeta } from "../services/chat-format";
  import { chatMessages } from "../stores/chat";
  import { personaState } from "../stores/persona";
  import { resolvePersonaChatImage } from "../services/persona-display";

  interface Props {
    message: ChatMessage;
    index: number;
    serverUrl?: string;
    entrance: MessageEntrance;
  }

  let { message, index, serverUrl = "", entrance }: Props = $props();

  // Read once at mount: a bubble animates when it arrives, never when the list re-renders.
  const initialEntrance = untrack(() => entrance);

  const group = $derived(messageGroupMeta($chatMessages, index));
  const showAssistantAvatar = $derived(message.role === "assistant" && !group.groupWithPrevious);
  const showUserAvatar = $derived(message.role === "user" && !group.groupWithPrevious);
  const showTime = $derived(!group.groupWithNext);
  const chatPersonaImage = $derived(resolvePersonaChatImage($personaState));
</script>

<div
  class="message-row"
  class:message-entry={initialEntrance.animate}
  class:user={message.role === "user"}
  class:assistant={message.role === "assistant"}
  class:system={message.role === "system"}
  class:grouped={group.groupWithPrevious}
  style:--entry-delay="{initialEntrance.delayMs}ms"
>
  {#if message.role === "user"}
    <article
      class="bubble"
      class:tail-user={!group.groupWithNext}
      class:grouped={group.groupWithPrevious}
    >
      {#if message.attachments?.length}
        <ChatUserAttachmentPreview attachments={message.attachments} {serverUrl} />
      {/if}
      {#if message.text.trim()}
        <ChatMessageBody text={message.text} tone={message.role} />
      {/if}
      {#if showTime}
        <time datetime={message.timestamp}>{formatMessageTime(message.timestamp)}</time>
      {/if}
    </article>
    {#if showUserAvatar}
      <PersonaAvatar tone="user" size="sm" />
    {:else}
      <span class="avatar-spacer" aria-hidden="true"></span>
    {/if}
  {:else}
    {#if showAssistantAvatar}
      <PersonaAvatar
        imageUrl={chatPersonaImage.imageUrl}
        fallbackImageUrl={chatPersonaImage.fallbackImageUrl}
        label={$personaState.persona}
        size="sm"
        imageFit="contain"
        loading={$personaState.loading}
      />
    {:else if message.role === "assistant"}
      <span class="avatar-spacer" aria-hidden="true"></span>
    {/if}

    <article
      class="bubble"
      class:tail-assistant={message.role === "assistant" && !group.groupWithNext}
      class:grouped={group.groupWithPrevious}
      class:streaming={message.streaming === true}
    >
      {#if message.role === "system"}
        <p>{message.text}</p>
      {:else}
        <ChatMessageBody text={message.text} tone={message.role} />
      {/if}
      {#if showTime && !message.streaming}
        <time datetime={message.timestamp}>{formatMessageTime(message.timestamp)}</time>
      {/if}
    </article>
  {/if}
</div>

<style>
  .message-row {
    display: flex;
    gap: var(--space-2);
    align-items: flex-end;
    max-width: min(92%, 820px);
  }

  /* `backwards`: the bubble waits invisible during its delay but keeps no effect afterwards. */
  .message-entry {
    animation: bubble-in var(--dur-3) var(--ease-out) backwards;
    animation-delay: var(--entry-delay, 0ms);
  }

  @keyframes bubble-in {
    from {
      opacity: 0;
      transform: translate3d(var(--entry-x, 0), 10px, 0) scale(0.98);
    }
  }

  /*
   * The global reduce-motion rules only shorten animations. A `backwards` fill would
   * still hold the bubble invisible until the animation's first tick, so drop it.
   */
  @media (prefers-reduced-motion: reduce) {
    .message-entry {
      animation: none;
    }
  }

  :global(:root[data-reduce-motion="true"]) .message-entry {
    animation: none;
  }

  .message-row.user {
    align-self: flex-end;
    --entry-x: 12px;
    transform-origin: bottom right;
  }

  .message-row.assistant {
    align-self: flex-start;
    --entry-x: -8px;
    transform-origin: bottom left;
  }

  .message-row.system {
    align-self: center;
    max-width: 100%;
    justify-content: center;
  }

  .message-row.grouped {
    margin-top: -0.35rem;
  }

  .avatar-spacer {
    width: 2.125rem;
    flex-shrink: 0;
  }

  .bubble {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-xl);
    line-height: var(--line-height-normal);
    word-break: break-word;
    min-width: 0;
    flex: 1;
    font-variant-numeric: tabular-nums;
  }

  .bubble :global(.message-body p) {
    margin: 0;
  }

  .bubble :global(.message-body p + p) {
    margin-top: 0.45rem;
  }

  .bubble :global(.message-body .md-heading + p),
  .bubble :global(.message-body .md-heading + .md-list),
  .bubble :global(.message-body p + .md-heading),
  .bubble :global(.message-body .md-list + p) {
    margin-top: 0.45rem;
  }

  .bubble time {
    display: block;
    margin-top: var(--space-2);
    font-size: var(--font-size-xs);
    color: var(--color-footnote);
    opacity: 0.78;
    font-variant-numeric: tabular-nums;
    transition: opacity var(--transition-fast);
  }

  .message-row:hover .bubble time {
    opacity: 1;
  }

  .user .bubble time {
    color: color-mix(in srgb, var(--color-user-text) 78%, transparent);
  }

  .user .bubble {
    background: var(--color-user-bg);
    color: var(--color-user-text);
    box-shadow: var(--accent-glow);
    border: 1px solid color-mix(in srgb, var(--aurora-2) 28%, transparent);
    transition: filter var(--transition-fast);
  }

  .message-row.user:hover .bubble {
    filter: brightness(1.04);
  }

  .user .bubble.tail-user {
    border-bottom-right-radius: var(--radius-sm);
  }

  .user .bubble.grouped {
    border-top-right-radius: var(--radius-sm);
  }

  .assistant .bubble {
    position: relative;
    background: var(--color-assistant-bg);
    color: var(--color-assistant-text);
    border: none;
    box-shadow: none;
    padding-inline: var(--space-2);
  }

  /*
   * The streaming bar stays rendered on every assistant bubble and only its
   * opacity changes, so it fades out when the answer is complete. It sits in the
   * bubble's own inline padding: the text must not shift when streaming ends.
   */
  .assistant .bubble::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0.35rem;
    bottom: 0.35rem;
    width: 3px;
    border-radius: var(--radius-full);
    background: var(--aurora-gradient);
    background-size: 200% 200%;
    box-shadow: 0 0 12px color-mix(in srgb, var(--aurora-2) 45%, transparent);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--dur-3) var(--ease-out);
  }

  .assistant .bubble.streaming::before {
    opacity: 1;
    animation: aurora-shimmer 2.4s linear infinite;
  }

  /*
   * Blinking caret after the last text of a streaming answer. It is skipped when
   * the answer currently ends in a code block or table, on a task-list item (a
   * flex row, the caret cannot sit inline there), and on a list item that has
   * nested content. When that nested content is a list (one level deep) the caret
   * goes on its last item instead; when it is a paragraph, code block or anything
   * else, the answer shows no caret until more text arrives.
   *
   * The caret is two rules with the same declarations (keep them in sync). A
   * selector list is dropped as a whole when one selector is invalid, and `:has()`
   * is missing in older engines (for example WebKitGTK), so the selector without
   * it must not share a rule with the ones that use it: the paragraph, heading and
   * blockquote caret then survives there, only the list caret is lost.
   *
   * Keep every `:global(...)` on one line: Prettier would wrap the long ones, and
   * Svelte keeps that whitespace, which turns `)::after` into `) ::after`.
   */
  .streaming :global(.message-body > :is(p, h1, h2, h3, h4, h5, h6, blockquote):last-child)::after {
    content: "";
    display: inline-block;
    width: 2px;
    height: 1.05em;
    margin-left: 2px;
    vertical-align: text-bottom;
    border-radius: 1px;
    background: currentColor;
    animation: caret-blink 1.1s step-end infinite;
  }

  /* prettier-ignore */
  .streaming :global(.message-body > :is(ul, ol):last-child > li:last-child:not(.task-item, :has(> .md-nested)))::after,
  .streaming :global(.message-body > :is(ul, ol):last-child > li:last-child > .md-nested:last-child > :is(ul, ol):last-child > li:last-child:not(.task-item, :has(> .md-nested)))::after {
    content: "";
    display: inline-block;
    width: 2px;
    height: 1.05em;
    margin-left: 2px;
    vertical-align: text-bottom;
    border-radius: 1px;
    background: currentColor;
    animation: caret-blink 1.1s step-end infinite;
  }

  @keyframes caret-blink {
    0%,
    100% {
      opacity: 1;
    }

    50% {
      opacity: 0;
    }
  }

  .assistant .bubble.tail-assistant {
    border-bottom-left-radius: var(--radius-sm);
  }

  .assistant .bubble.grouped {
    border-top-left-radius: var(--radius-sm);
  }

  .system .bubble {
    background: var(--color-system-bg);
    color: var(--color-system-text);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    text-align: center;
    font-size: 0.8125rem;
    box-shadow: var(--shadow-1);
  }

  .system .bubble p {
    margin: 0;
  }
</style>
