<script lang="ts">
  import { flip } from "svelte/animate";
  import { fly } from "svelte/transition";
  import { toastService, toastState } from "../services/toast";
  import { exitFly, flipMove } from "../services/ui-transitions";
  import { i18n } from "../i18n";
  import Icon from "./Icon.svelte";

  const toneForType = {
    info: "info",
    success: "success",
    warning: "warning",
    error: "danger",
  } as const;
</script>

<div class="toast-stack" aria-live="polite">
  {#each $toastState.active as toast (toast.id)}
    <div
      class="toast-item banner-glass spring-enter"
      data-tone={toneForType[toast.type]}
      role={toast.type === "error" ? "alert" : "status"}
      animate:flip={flipMove()}
      out:fly={exitFly(0, 24)}
    >
      <p>{toast.message}</p>
      {#if toast.dismissible}
        <button
          type="button"
          class="ui-btn ui-btn-icon toast-dismiss"
          aria-label={$i18n("toast.dismiss")}
          onclick={() => toastService.dismiss(toast.id)}
        >
          <Icon name="close" size={14} />
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .toast-stack {
    position: fixed;
    right: var(--space-5);
    bottom: var(--space-5);
    z-index: var(--z-toast);
    display: grid;
    gap: var(--space-2);
    max-width: min(22rem, calc(100vw - 2rem));
    pointer-events: none;
  }

  .toast-item {
    margin: 0;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-2);
    pointer-events: auto;
    border-left: 4px solid transparent;
    padding-left: var(--space-3) !important;
    /* No transform transition: it would tween the position fix Svelte applies to a leaving toast. */
    transition: box-shadow var(--transition-fast);
  }

  .toast-item[data-tone="success"] {
    border-left-color: var(--color-success);
    box-shadow:
      0 4px 16px color-mix(in srgb, var(--color-success) 10%, rgba(0, 0, 0, 0.15)),
      0 1px 2px rgba(0, 0, 0, 0.05);
  }

  .toast-item[data-tone="danger"] {
    border-left-color: var(--color-danger);
    box-shadow:
      0 4px 16px color-mix(in srgb, var(--color-danger) 10%, rgba(0, 0, 0, 0.15)),
      0 1px 2px rgba(0, 0, 0, 0.05);
  }

  .toast-item[data-tone="warning"] {
    border-left-color: var(--color-warning);
    box-shadow:
      0 4px 16px color-mix(in srgb, var(--color-warning) 10%, rgba(0, 0, 0, 0.15)),
      0 1px 2px rgba(0, 0, 0, 0.05);
  }

  .toast-item[data-tone="info"] {
    border-left-color: var(--color-accent);
    box-shadow:
      0 4px 16px color-mix(in srgb, var(--color-accent) 10%, rgba(0, 0, 0, 0.15)),
      0 1px 2px rgba(0, 0, 0, 0.05);
  }

  .toast-item p {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: var(--line-height-normal);
  }

  .toast-dismiss {
    width: 1.75rem;
    height: 1.75rem;
    min-width: 1.75rem;
    flex-shrink: 0;
  }

  .toast-dismiss:active:not(:disabled) {
    transform: scale(0.96);
  }

  @media (prefers-reduced-motion: reduce) {
    .toast-item {
      animation: none;
    }
  }
</style>
