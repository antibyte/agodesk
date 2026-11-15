<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import { flip } from "svelte/animate";
  import { spotlight } from "../actions/spotlight";
  import { i18n } from "../i18n";
  import { dur, prefersReducedMotion } from "../services/motion";
  import { enterFade, exitFade, enterScale, exitScale, flipMove } from "../services/ui-transitions";

  import SpeechControl from "./SpeechControl.svelte";
  import Icon from "./Icon.svelte";

  import type { SpeechStatus } from "../types/speech";

  import type { ChatAttachmentLimits, KnowledgeArchiveLimits } from "../types/protocol";

  import {
    DEFAULT_CHAT_ATTACHMENT_LIMITS,
    DEFAULT_KNOWLEDGE_ARCHIVE_LIMITS,
  } from "../types/protocol";

  interface Props {
    disabled?: boolean;

    hint?: string;

    draft?: string;

    speechStatus?: SpeechStatus;

    speechEnabled?: boolean;

    stopVisible?: boolean;

    showFootnote?: boolean;

    attachmentsEnabled?: boolean;

    attachmentLimits?: ChatAttachmentLimits;

    knowledgeArchiveEnabled?: boolean;

    knowledgeArchiveLimits?: KnowledgeArchiveLimits;

    pageAgentEnabled?: boolean;

    pageAgentBusy?: boolean;

    speechTranscript?: string;

    vadLoading?: boolean;

    onSubmit?: (text: string, files?: File[]) => void;

    onAddToKnowledge?: (files: File[]) => void;

    onSpeechToggle?: () => void;

    onOpenPageAgent?: () => void;

    onStop?: () => void;
  }

  let {
    disabled = false,

    hint = "",

    draft = $bindable(""),

    speechStatus = "idle",

    speechEnabled = false,

    stopVisible = false,

    showFootnote = true,

    attachmentsEnabled = false,

    attachmentLimits = DEFAULT_CHAT_ATTACHMENT_LIMITS,

    knowledgeArchiveEnabled = false,

    knowledgeArchiveLimits = DEFAULT_KNOWLEDGE_ARCHIVE_LIMITS,

    pageAgentEnabled = false,

    pageAgentBusy = false,

    speechTranscript = "",

    vadLoading = false,

    onSubmit,

    onAddToKnowledge,

    onSpeechToggle,

    onOpenPageAgent,

    onStop,
  }: Props = $props();

  let textareaEl = $state<HTMLTextAreaElement>();

  let fileInputEl = $state<HTMLInputElement>();

  let knowledgeInputEl = $state<HTMLInputElement>();

  let pendingFiles = $state<File[]>([]);

  let attachmentError = $state("");

  let dragActive = $state(false);

  let dragDepth = $state(0);

  let focusedPillIndex = $state<number | null>(null);

  let formEl = $state<HTMLFormElement>();

  /** Counts animated sends; keys the ghost so a send right after the last one restarts it. */
  let sendPulse = $state(0);

  let sendGhostVisible = $state(false);

  let sendRing: Animation | null = null;

  const canSend = $derived(!disabled && (draft.trim().length > 0 || pendingFiles.length > 0));

  const attachmentHint = $derived.by(() => {
    if (!attachmentsEnabled || pendingFiles.length === 0) {
      return "";
    }
    return $i18n("inputBox.attachments.countHint", {
      count: String(pendingFiles.length),
      max: String(attachmentLimits.max_files_per_message),
    });
  });

  const composerHint = $derived(hint || attachmentHint);

  function resizeTextarea(): void {
    if (!textareaEl) {
      return;
    }

    textareaEl.style.height = "auto";

    const maxHeight = 160;

    textareaEl.style.height = `${Math.min(textareaEl.scrollHeight, maxHeight)}px`;
  }

  $effect(() => {
    void draft;

    resizeTextarea();
  });

  function isMimeAllowed(mimeType: string): boolean {
    const mime = mimeType.trim().toLowerCase();
    if (!mime || mime === "application/octet-stream") {
      return true;
    }
    return attachmentLimits.allowed_mime_prefixes.some((prefix) => mime.startsWith(prefix));
  }

  function validateFiles(files: File[]): string | null {
    if (files.length > attachmentLimits.max_files_per_message) {
      return $i18n("inputBox.attachments.error.tooMany", {
        count: String(attachmentLimits.max_files_per_message),
      });
    }

    let totalBytes = 0;

    for (const file of files) {
      if (file.size > attachmentLimits.max_file_bytes) {
        return $i18n("inputBox.attachments.error.fileTooLarge");
      }

      totalBytes += file.size;

      const mime = file.type || "application/octet-stream";

      if (!isMimeAllowed(mime)) {
        return $i18n("inputBox.attachments.error.mimeNotAllowed", { mime });
      }
    }

    if (totalBytes > attachmentLimits.max_total_bytes_per_message) {
      return $i18n("inputBox.attachments.error.totalTooLarge");
    }

    return null;
  }

  function addFiles(fileList: FileList | File[] | null | undefined): void {
    if (!attachmentsEnabled || disabled || !fileList) {
      return;
    }

    const incoming = [...fileList];

    if (incoming.length === 0) {
      return;
    }

    const merged = [...pendingFiles];

    for (const file of incoming) {
      if (!merged.some((existing) => existing.name === file.name && existing.size === file.size)) {
        merged.push(file);
      }
    }

    const error = validateFiles(merged);

    if (error) {
      attachmentError = error;

      return;
    }

    attachmentError = "";

    pendingFiles = merged;
  }

  function removePendingFile(index: number): void {
    pendingFiles = pendingFiles.filter((_, fileIndex) => fileIndex !== index);

    attachmentError = "";
  }

  /**
   * Send animation: a copy of the send icon flies off the button and a ring runs once around the
   * composer. The ring is a Web Animation on the outline, not a CSS `animation`, because several
   * themes run their own `animation` on `.input-box` and a class-driven ring would replace it.
   */
  function playSendAnimation(): void {
    if (prefersReducedMotion()) {
      return;
    }

    sendPulse += 1;

    sendGhostVisible = true;

    if (!formEl || typeof formEl.animate !== "function") {
      return;
    }

    sendRing?.cancel();

    try {
      sendRing = formEl.animate(
        [
          {
            outlineStyle: "solid",
            outlineWidth: "2px",
            outlineColor: "color-mix(in srgb, var(--color-accent) 55%, transparent)",
            outlineOffset: "0px",
          },
          {
            outlineStyle: "solid",
            outlineWidth: "2px",
            outlineColor: "transparent",
            outlineOffset: "8px",
          },
        ],
        {
          duration: dur("--dur-4"),
          easing: getComputedStyle(formEl).getPropertyValue("--ease-out").trim() || "ease-out",
        },
      );
    } catch {
      sendRing = null;
    }
  }

  function endSendGhost(event: AnimationEvent): void {
    // Only the ghost's own animation, not one bubbling up from the icon inside it, and never a
    // ghost that {#key} already replaced (ending it would remove the new one).
    const ghost = event.currentTarget;
    if (event.target === ghost && ghost instanceof Element && ghost.isConnected) {
      sendGhostVisible = false;
    }
  }

  function submit(): void {
    if (!canSend) {
      return;
    }

    onSubmit?.(draft.trim(), pendingFiles.length > 0 ? [...pendingFiles] : undefined);

    draft = "";

    pendingFiles = [];

    attachmentError = "";

    resizeTextarea();

    if (onSubmit) {
      playSendAnimation();
    }
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      submit();
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      submit();
      return;
    }

    if (
      (event.key === "Backspace" || event.key === "Delete") &&
      pendingFiles.length > 0 &&
      draft.trim().length === 0
    ) {
      const index = focusedPillIndex ?? (event.key === "Backspace" ? pendingFiles.length - 1 : 0);
      if (index >= 0 && index < pendingFiles.length) {
        event.preventDefault();
        removePendingFile(index);
        focusedPillIndex =
          pendingFiles.length > 0 ? Math.min(index, pendingFiles.length - 1) : null;
      }
    }
  }

  function handlePillKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      removePendingFile(index);
      return;
    }
    focusedPillIndex = index;
  }

  function openFilePicker(): void {
    fileInputEl?.click();
  }

  function knowledgeMimeAllowed(mime: string): boolean {
    if (knowledgeArchiveLimits.allowed_mime_prefixes.length === 0) {
      return true;
    }
    return knowledgeArchiveLimits.allowed_mime_prefixes.some((prefix) => mime.startsWith(prefix));
  }

  function openKnowledgePicker(): void {
    if (!knowledgeArchiveEnabled || disabled) {
      return;
    }
    knowledgeInputEl?.click();
  }

  function handleKnowledgeFiles(fileList: FileList | File[] | null | undefined): void {
    if (!knowledgeArchiveEnabled || disabled || !fileList) {
      return;
    }
    const incoming = [...fileList];
    if (incoming.length === 0) {
      return;
    }
    if (incoming.length > knowledgeArchiveLimits.max_files_per_batch) {
      attachmentError = $i18n("inputBox.knowledgeArchive.error.tooMany", {
        count: String(knowledgeArchiveLimits.max_files_per_batch),
      });
      return;
    }
    for (const file of incoming) {
      if (file.size > knowledgeArchiveLimits.max_file_bytes) {
        attachmentError = $i18n("inputBox.knowledgeArchive.error.fileTooLarge");
        return;
      }
      const mime = file.type || "application/octet-stream";
      if (!knowledgeMimeAllowed(mime)) {
        attachmentError = $i18n("inputBox.knowledgeArchive.error.mimeNotAllowed", { mime });
        return;
      }
    }
    attachmentError = "";
    onAddToKnowledge?.(incoming);
  }

  function handleDragOver(event: DragEvent): void {
    if (!attachmentsEnabled || disabled) {
      return;
    }

    event.preventDefault();
  }

  function handleDragEnter(event: DragEvent): void {
    if (!attachmentsEnabled || disabled) {
      return;
    }

    event.preventDefault();
    dragDepth += 1;
    dragActive = dragDepth > 0;
  }

  function handleDragLeave(event: DragEvent): void {
    if (!attachmentsEnabled || disabled) {
      return;
    }

    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    dragActive = dragDepth > 0;
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault();

    dragDepth = 0;
    dragActive = false;

    addFiles(event.dataTransfer?.files);
  }
</script>

<form
  bind:this={formEl}
  class="input-box composer-capsule"
  class:drag-active={dragActive}
  use:spotlight
  onsubmit={(event) => {
    event.preventDefault();
    submit();
  }}
  ondragover={handleDragOver}
  ondragenter={handleDragEnter}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
>
  {#if dragActive}
    <div
      class="drop-overlay"
      role="status"
      aria-live="polite"
      in:fade={enterFade()}
      out:fade={exitFade()}
    >
      <strong>{$i18n("inputBox.attachments.dropHere.title")}</strong>
      <span>{$i18n("inputBox.attachments.dropHere.description")}</span>
    </div>
  {/if}

  {#if composerHint}
    <p class="hint" in:fade={enterFade()} out:fade={exitFade()}>{composerHint}</p>
  {/if}

  {#if pendingFiles.length > 0}
    <ul
      class="pending-list"
      aria-label={$i18n("inputBox.attachments.pending.ariaLabel")}
      out:fade={exitFade()}
    >
      {#each pendingFiles as file, index (file.name + file.size)}
        <li
          class="pending-chip"
          class:focused={focusedPillIndex === index}
          animate:flip={flipMove()}
          out:scale={exitScale()}
        >
          <span class="pending-name">{file.name}</span>

          <button
            type="button"
            class="remove-btn ui-btn ui-btn-icon"
            aria-label={$i18n("inputBox.attachments.remove.ariaLabel", { name: file.name })}
            onfocus={() => (focusedPillIndex = index)}
            onkeydown={(event) => handlePillKeydown(event, index)}
            onclick={() => removePendingFile(index)}
          >
            <Icon name="close" size={12} />
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if attachmentError}
    <p class="attachment-error" role="alert" in:fade={enterFade()} out:fade={exitFade()}>
      {attachmentError}
    </p>
  {/if}

  {#if speechTranscript.trim() || vadLoading}
    <p
      class="speech-transcript"
      role="status"
      aria-label={$i18n("inputBox.partialTranscript.ariaLabel")}
      in:fade={enterFade()}
      out:fade={exitFade()}
    >
      {#if vadLoading && !speechTranscript.trim()}
        {$i18n("speechBanner.vad.loading")}
      {:else}
        <span class="speech-transcript-label">{$i18n("speechBanner.recognizing.label")}</span>
        {speechTranscript}
      {/if}
    </p>
  {/if}

  <div class="composer">
    <div class="row">
      {#if attachmentsEnabled}
        <input
          bind:this={fileInputEl}
          type="file"
          multiple
          hidden
          aria-hidden="true"
          tabindex="-1"
          onchange={(event) => {
            const target = event.currentTarget as HTMLInputElement;

            addFiles(target.files);

            target.value = "";
          }}
        />

        <button
          type="button"
          class="attach-btn ui-btn ui-btn-icon"
          {disabled}
          aria-label={$i18n("inputBox.attachments.add.ariaLabel")}
          title={$i18n("inputBox.attachments.add.title")}
          onclick={openFilePicker}
        >
          <Icon name="attach" size={16} />
        </button>
      {/if}

      {#if knowledgeArchiveEnabled}
        <input
          bind:this={knowledgeInputEl}
          type="file"
          multiple
          hidden
          aria-hidden="true"
          tabindex="-1"
          onchange={(event) => {
            const target = event.currentTarget as HTMLInputElement;

            handleKnowledgeFiles(target.files);

            target.value = "";
          }}
        />

        <button
          type="button"
          class="knowledge-btn ui-btn ui-btn-icon"
          {disabled}
          aria-label={$i18n("inputBox.knowledgeArchive.add.ariaLabel")}
          title={$i18n("inputBox.knowledgeArchive.add.title")}
          onclick={openKnowledgePicker}
        >
          <Icon name="knowledge" size={16} />
        </button>
      {/if}

      {#if pageAgentEnabled}
        <button
          type="button"
          class="page-agent-btn ui-btn ui-btn-icon"
          disabled={pageAgentBusy}
          aria-busy={pageAgentBusy}
          aria-label={$i18n("inputBox.pageAgent.label")}
          title={$i18n("inputBox.pageAgent.label")}
          onclick={() => onOpenPageAgent?.()}
        >
          <Icon name="browser" size={16} />
        </button>
      {/if}

      {#if speechEnabled}
        <SpeechControl status={speechStatus} {disabled} onToggle={() => onSpeechToggle?.()} />
      {/if}

      <textarea
        bind:this={textareaEl}
        bind:value={draft}
        placeholder={disabled
          ? $i18n("inputBox.placeholder.disabled")
          : $i18n("inputBox.placeholder.default")}
        rows="1"
        {disabled}
        aria-label={$i18n("inputBox.message.ariaLabel")}
        onkeydown={handleKeydown}
        oninput={resizeTextarea}
      ></textarea>

      {#if stopVisible}
        <button
          type="button"
          class="stop-btn ui-btn ui-btn-icon"
          aria-label={$i18n("chatView.stop.ariaLabel")}
          title={$i18n("chatView.stop.title")}
          onclick={() => onStop?.()}
          in:scale={enterScale(0.8)}
        >
          <Icon name="stop" size={14} />
        </button>
      {/if}

      <button
        type="submit"
        class="ui-btn ui-btn-primary send-btn"
        disabled={!canSend}
        aria-label={disabled
          ? $i18n("inputBox.send.disabled.ariaLabel")
          : $i18n("inputBox.send.ariaLabel")}
        title={$i18n("inputBox.send.title")}
      >
        <Icon name="send" size={14} />
      </button>

      {#if sendGhostVisible}
        {#key sendPulse}
          <span class="send-ghost" aria-hidden="true" onanimationend={endSendGhost}>
            <Icon name="send" size={14} />
          </span>
        {/key}
      {/if}
    </div>
  </div>

  {#if showFootnote}
    <p class="footnote" aria-label={$i18n("inputBox.shortcuts.ariaLabel")}>
      <span class="footnote-item">
        <span class="ui-kbd">Enter</span>
        <span>{$i18n("inputBox.shortcut.send")}</span>
      </span>
      <span class="footnote-sep" aria-hidden="true">·</span>
      <span class="footnote-item">
        <span class="shortcut-keys">
          <span class="ui-kbd">Shift</span><span class="shortcut-plus">+</span><span class="ui-kbd"
            >Enter</span
          >
        </span>
        <span>{$i18n("inputBox.shortcut.newline")}</span>
      </span>
      {#if attachmentsEnabled}
        <span class="footnote-sep" aria-hidden="true">·</span>
        <span class="footnote-item">{$i18n("inputBox.shortcut.attachments")}</span>
      {/if}
    </p>
  {/if}
</form>

<style>
  .input-box {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4) var(--space-4);
    margin: 0 var(--space-3) var(--space-3);
    border-radius: var(--radius-composer);
    flex-shrink: 0;
    z-index: var(--z-status);
    overflow: hidden;
    background: color-mix(in srgb, var(--glass-surface) 78%, transparent);
    border: 1px solid var(--glass-border);
    backdrop-filter: blur(var(--blur-strong));
    -webkit-backdrop-filter: blur(var(--blur-strong));
    box-shadow:
      inset 0 1px 0 var(--edge-light),
      var(--shadow-2);
    transition:
      box-shadow var(--transition-base),
      border-color var(--transition-base);
  }

  .composer-capsule:focus-within {
    border-color: color-mix(in srgb, var(--color-companion) 42%, var(--glass-border));
    box-shadow:
      inset 0 1px 0 var(--edge-light),
      var(--accent-glow),
      var(--shadow-2);
  }

  .input-box.drag-active {
    outline: 2px dashed color-mix(in srgb, var(--color-accent) 55%, transparent);

    outline-offset: -4px;
  }

  .hint {
    margin: 0;

    font-size: 0.8125rem;

    color: var(--color-muted);

    padding-left: var(--space-1);
  }

  .pending-list {
    list-style: none;

    margin: 0;

    padding: 0;

    display: flex;

    flex-wrap: wrap;

    gap: var(--space-2);
  }

  .pending-chip {
    display: inline-flex;

    align-items: center;

    gap: var(--space-1);

    padding: 0.2rem 0.45rem 0.2rem 0.65rem;

    border-radius: var(--radius-full);

    background: color-mix(in srgb, var(--color-accent) 12%, transparent);

    border: 1px solid color-mix(in srgb, var(--color-accent) 25%, var(--color-border));

    font-size: 0.75rem;

    max-width: 100%;
    animation: spring-in 320ms var(--ease-spring) backwards;
  }

  .pending-name {
    overflow: hidden;

    text-overflow: ellipsis;

    white-space: nowrap;

    max-width: 14rem;
  }

  .pending-chip.focused {
    outline: 2px solid color-mix(in srgb, var(--color-accent) 45%, transparent);
    outline-offset: 1px;
  }

  .remove-btn {
    width: 1.5rem;

    height: 1.5rem;

    min-width: 1.5rem;

    padding: 0;

    line-height: 1;

    font-size: 1rem;
  }

  .remove-btn:active:not(:disabled) {
    transform: scale(0.96);
  }

  .attachment-error {
    margin: 0;

    font-size: 0.8125rem;

    color: var(--color-danger);

    padding-left: var(--space-1);
  }

  .speech-transcript {
    margin: 0;
    padding: 0 var(--space-1);
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
    line-height: var(--line-height-normal);
  }

  .speech-transcript-label {
    font-weight: 600;
    margin-right: var(--space-2);
    color: var(--color-text);
  }

  .composer {
    border-radius: var(--radius-2xl);
    padding: 5px;
    background: color-mix(in srgb, var(--glass-surface) 35%, transparent);
    border: 1px solid var(--color-border-subtle);
    transition:
      border-color var(--transition-fast),
      box-shadow var(--transition-fast);
  }
  .composer > :global(.row) {
    border-radius: calc(var(--radius-2xl) - 5px);
    background: var(--glass-surface);
    box-shadow: inset 0 1px 0 var(--glass-highlight);
  }

  .row {
    display: flex;

    gap: var(--space-2);

    align-items: center;

    /*
     * No effect on the items (the textarea takes all free space, and `safe` keeps an overflowing row
     * start-aligned). It parks the static position of the absolutely positioned send ghost at the
     * end of the row, i.e. on the send button, whatever height the textarea has.
     */
    justify-content: safe flex-end;
  }

  .attach-btn,
  .knowledge-btn,
  .page-agent-btn {
    width: 2.625rem;

    height: 2.625rem;

    min-width: 2.625rem;

    padding: 0;

    border-radius: var(--radius-sm);

    flex-shrink: 0;
  }

  .attach-btn:active:not(:disabled),
  .knowledge-btn:active:not(:disabled),
  .page-agent-btn:active:not(:disabled) {
    transform: scale(0.96);
  }

  textarea {
    flex: 1;

    resize: none;

    border: none;

    border-radius: var(--radius-lg);

    padding: var(--space-3) var(--space-4);

    font: inherit;

    line-height: 1.5;

    background: transparent;

    color: var(--color-text);

    min-height: 2.75rem;

    max-height: 10rem;

    overflow-y: auto;
  }

  textarea:focus {
    outline: none;
  }

  textarea::placeholder {
    color: var(--color-text-muted);
    transition: opacity var(--transition-base);
  }

  textarea:focus::placeholder {
    opacity: 0.55;
  }

  textarea:disabled {
    opacity: 0.6;

    cursor: not-allowed;
  }

  .composer:focus-within {
    border-color: color-mix(in srgb, var(--color-accent) 45%, var(--color-border));

    box-shadow: var(--focus-ring);
  }

  .stop-btn {
    width: 2.625rem;
    height: 2.625rem;
    min-width: 2.625rem;
    padding: 0;
    border-radius: var(--radius-sm);
    border: 2px solid var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 16%, transparent);
    color: var(--color-danger);
    flex-shrink: 0;
  }

  .stop-btn:not(:disabled):hover {
    background: color-mix(in srgb, var(--color-danger) 22%, transparent);

    border-color: var(--color-danger);
    color: var(--color-danger);
  }

  .send-btn {
    width: 2.625rem;
    height: 2.625rem;
    min-width: 2.625rem;
    padding: 0;
    border-radius: var(--radius-full);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: var(--aurora-gradient);
    border: none;
    box-shadow: var(--accent-glow);
    transition:
      transform var(--transition-fast),
      box-shadow var(--transition-fast),
      opacity var(--transition-fast),
      filter var(--transition-fast);
  }

  .send-btn :global(svg) {
    transition: transform var(--transition-fast);
  }

  .send-btn:not(:disabled):hover {
    transform: scale(1.04) translateY(-1px);
  }

  .send-btn:not(:disabled):hover :global(svg) {
    transform: translate(1px, -1px);
  }

  .send-btn:not(:disabled):active {
    transform: scale(0.96) translateY(0);
  }

  /*
   * Copy of the send icon that flies off after a send. Its own element, not the button: the button
   * turns disabled at once and the stop button can appear next to it. No insets, so it sits at its
   * static position (see .row) over the send button and follows it if the composer moves. Removed
   * on animationend; the base opacity keeps it invisible should the animation not run.
   */
  .send-ghost {
    position: absolute;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.625rem;
    height: 2.625rem;
    color: var(--color-accent);
    pointer-events: none;
    opacity: 0;
    animation: send-launch var(--dur-4) var(--ease-standard);
  }

  @keyframes send-launch {
    from {
      opacity: 0.9;
      transform: translate(0, 0) scale(1);
    }

    to {
      opacity: 0;
      transform: translate(18px, -22px) scale(0.6);
    }
  }

  .drop-overlay {
    position: absolute;
    inset: var(--space-2);
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    border-radius: var(--radius-xl);
    background: color-mix(in srgb, var(--color-companion-surface) 92%, transparent);
    border: 1px dashed color-mix(in srgb, var(--color-accent) 45%, var(--color-border));
    color: var(--color-text);
    text-align: center;
    pointer-events: none;
  }

  .drop-overlay strong {
    font-size: var(--font-size-md);
  }

  .drop-overlay span {
    font-size: var(--font-size-sm);
    color: var(--color-muted);
  }

  .footnote {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.45rem;
    margin: 0;
    padding: 0 0 0 var(--space-1);
    font-size: 0.625rem;
    line-height: 1.2;
    color: var(--color-footnote);
    opacity: 0.88;
  }

  .footnote-item {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    white-space: nowrap;
  }

  .footnote-sep {
    opacity: 0.45;
    user-select: none;
  }

  .shortcut-keys {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
  }

  .shortcut-plus {
    font-size: var(--font-size-xs);
    color: var(--color-muted);
  }
</style>
