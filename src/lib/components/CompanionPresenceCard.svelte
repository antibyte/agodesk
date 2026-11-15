<script lang="ts">
  import { spotlight } from "../actions/spotlight";
  import { i18n } from "../i18n";
  import PersonaAvatar from "./PersonaAvatar.svelte";
  import type { CompanionPresenceState } from "../services/companion-presence";

  interface CompanionFact {
    label: string;
    value: string;
    tone?: "ready" | "listening" | "thinking" | "blocked" | "error" | "neutral";
  }

  interface Props {
    state: CompanionPresenceState;
    imageUrl?: string;
    fallbackImageUrl?: string;
    label?: string;
    loading?: boolean;
    compact?: boolean;
    primaryActionLabel?: string;
    onPrimaryAction?: () => void;
    facts?: CompanionFact[];
  }

  let {
    state,
    imageUrl = "",
    fallbackImageUrl = "",
    label,
    loading = false,
    compact = false,
    primaryActionLabel,
    onPrimaryAction,
    facts = [],
  }: Props = $props();
</script>

<section class="companion-card aurora-edge" data-tone={state.tone} class:compact use:spotlight>
  <div class="companion-visual">
    <div class="avatar-wrap">
      <div class="avatar-aura" aria-hidden="true"></div>
      <PersonaAvatar {imageUrl} {fallbackImageUrl} {label} size={compact ? "md" : "lg"} {loading} />
      <span class="ui-status-orb companion-orb" data-tone={state.tone} aria-hidden="true"></span>
    </div>
  </div>

  <div class="companion-copy">
    <p class="companion-greeting font-display">{$i18n(state.labelKey)}</p>
    <p class="companion-description">{$i18n(state.descriptionKey)}</p>

    {#if primaryActionLabel && onPrimaryAction}
      <button
        type="button"
        class="ui-btn ui-btn-primary companion-action"
        onclick={() => onPrimaryAction()}
      >
        {primaryActionLabel}
      </button>
    {/if}

    {#if facts.length > 0}
      <dl class="companion-facts">
        {#each facts as fact (fact.label + fact.value)}
          <div class="companion-fact" data-tone={fact.tone ?? "neutral"}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
</section>

<style>
  .companion-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-6);
    width: 100%;
    max-width: 32rem;
    margin: 0 auto;
    padding: var(--space-7) var(--space-6);
    border-radius: var(--radius-2xl);
    background: color-mix(in srgb, var(--glass-surface) 72%, transparent);
    box-shadow: var(--shadow-companion);
    border: 1px solid var(--glass-border);
    backdrop-filter: blur(var(--blur));
    -webkit-backdrop-filter: blur(var(--blur));
    transition:
      box-shadow var(--motion-companion),
      transform var(--motion-companion);
  }

  .companion-card:hover {
    box-shadow:
      var(--shadow-companion),
      0 0 0 1px var(--color-companion-ring);
  }

  .companion-card.compact {
    padding: var(--space-4);
    gap: var(--space-4);
  }

  .companion-visual {
    display: flex;
    justify-content: center;
  }

  .avatar-wrap {
    position: relative;
    display: inline-flex;
    transition: transform var(--motion-companion);
  }

  .companion-card:hover .avatar-wrap {
    transform: translateY(-1px) scale(1.02);
  }

  .avatar-aura {
    position: absolute;
    inset: -18%;
    border-radius: var(--radius-full);
    background: radial-gradient(
      circle,
      color-mix(in srgb, var(--aurora-2) 35%, transparent),
      transparent 68%
    );
    animation: aurora-breathe 4.8s ease-in-out infinite;
    pointer-events: none;
    transition: filter var(--transition-base);
  }

  .companion-card:hover .avatar-aura {
    filter: saturate(1.25) brightness(1.1);
  }

  .companion-orb {
    position: absolute;
    right: 0.15rem;
    bottom: 0.15rem;
  }

  .companion-copy {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    text-align: center;
  }

  .companion-greeting {
    margin: 0;
    font-size: var(--font-size-3xl);
    font-weight: 600;
    color: var(--color-text-strong);
    letter-spacing: -0.03em;
    line-height: var(--line-height-tight);
  }

  .companion-description {
    margin: 0;
    font-size: var(--font-size-md);
    line-height: var(--line-height-normal);
    color: var(--color-muted);
  }

  .companion-action {
    align-self: center;
    margin-top: var(--space-1);
  }

  .companion-facts {
    margin: var(--space-2) 0 0;
    padding: var(--space-3);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--glass-surface) 70%, transparent);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    text-align: left;
  }

  .companion-fact {
    display: grid;
    gap: 0.15rem;
  }

  .companion-fact dt {
    margin: 0;
    font-size: var(--font-size-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-text-muted);
  }

  .companion-fact dd {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--color-text);
    overflow-wrap: anywhere;
    line-height: var(--line-height-normal);
  }

  @media (prefers-reduced-motion: no-preference) {
    .companion-card[data-tone="listening"]::before,
    .companion-card[data-tone="thinking"]::before {
      content: "";
      position: absolute;
      inset: -2px;
      border-radius: inherit;
      pointer-events: none;
      z-index: -1;
      opacity: 0.55;
      background: radial-gradient(
        ellipse 80% 60% at 50% 0%,
        color-mix(in srgb, var(--color-accent) 22%, transparent),
        transparent 70%
      );
      animation: companion-aura 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
  }

  @keyframes companion-aura {
    0%,
    100% {
      opacity: 0.35;
      transform: scale(1);
    }

    50% {
      opacity: 0.7;
      transform: scale(1.02);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .companion-card[data-tone="listening"]::before,
    .companion-card[data-tone="thinking"]::before {
      animation: none;
    }
  }
</style>
