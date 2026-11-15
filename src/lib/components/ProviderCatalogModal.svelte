<script lang="ts">
  import { focusTrap } from "../actions/focusTrap";
  import { dialogModal } from "../actions/dialogModal";
  import { spotlight } from "../actions/spotlight";
  import { i18n } from "../i18n";
  import { filterSelectableCatalogEntries } from "../services/provider-display";
  import type { ConfigProviderCatalogEntry } from "../types/protocol";

  interface Props {
    open?: boolean;
    entries?: ConfigProviderCatalogEntry[];
    busy?: boolean;
    onClose?: () => void;
    onSelect?: (entry: ConfigProviderCatalogEntry) => void;
  }

  let { open = false, entries = [], busy = false, onClose, onSelect }: Props = $props();

  const selectableEntries = $derived(filterSelectableCatalogEntries(entries));
</script>

{#if open}
  <dialog
    class="catalog-modal ui-card glass-panel"
    use:dialogModal={{ open, onClose }}
    use:focusTrap
    aria-modal="true"
    aria-labelledby="catalog-title"
    onclick={(event) => event.stopPropagation()}
  >
    <header class="catalog-header">
      <h2 id="catalog-title">{$i18n("settings.llmProviders.catalog.title")}</h2>
      <p>{$i18n("settings.llmProviders.catalog.description")}</p>
    </header>

    {#if busy}
      <p class="catalog-loading">{$i18n("settings.llmProviders.catalog.loading")}</p>
    {:else if selectableEntries.length === 0}
      <p class="catalog-empty">{$i18n("settings.llmProviders.catalog.empty")}</p>
    {:else}
      <ul class="catalog-list">
        {#each selectableEntries as entry (entry.id)}
          <li>
            <button
              type="button"
              class="catalog-item"
              onclick={() => onSelect?.(entry)}
              use:spotlight
            >
              <span class="catalog-name">{entry.name}</span>
              {#if entry.base_url}
                <span class="catalog-base-url">{entry.base_url}</span>
              {/if}
              {#if entry.default_model}
                <span class="catalog-model">{entry.default_model}</span>
              {/if}
              {#if entry.models_count !== undefined}
                <span class="catalog-models-count">
                  {$i18n("settings.llmProviders.catalog.modelsCount", {
                    count: String(entry.models_count),
                  })}
                </span>
              {/if}
              {#if entry.missing_credentials && entry.missing_credentials.length > 0}
                <span class="catalog-missing">
                  {$i18n("settings.llmProviders.missingFields")}:
                  {entry.missing_credentials.join(", ")}
                </span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="catalog-actions">
      <button type="button" class="ui-btn ui-btn-secondary" onclick={() => onClose?.()}>
        {$i18n("certModal.cancel")}
      </button>
    </div>
  </dialog>
{/if}

<style>
  .catalog-modal {
    width: min(560px, calc(100vw - 2rem));
    max-height: min(80vh, 720px);
    padding: 1.25rem;
  }

  .catalog-header h2 {
    margin: 0;
    font-size: 1.125rem;
  }

  .catalog-header p {
    margin: 0.35rem 0 1rem;
    opacity: 0.85;
  }

  .catalog-loading,
  .catalog-empty {
    padding: var(--space-4);
    text-align: center;
    color: var(--color-muted);
  }

  .catalog-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .catalog-item {
    width: 100%;
    text-align: left;
    display: grid;
    gap: 0.25rem;
    padding: 0.75rem;
    border-radius: 0.75rem;
    border: 1px solid color-mix(in srgb, var(--color-text) 12%, transparent);
    background: color-mix(in srgb, var(--color-surface) 92%, transparent);
    color: var(--color-text);
    cursor: pointer;
    transition:
      background var(--transition-fast),
      border-color var(--transition-fast),
      transform var(--transition-fast),
      box-shadow var(--transition-fast);
  }

  .catalog-item:hover {
    border-color: color-mix(in srgb, var(--color-accent) 30%, transparent);
    background: color-mix(in srgb, var(--color-accent) 8%, var(--color-bg-elevated));
  }

  .catalog-item:active {
    transform: scale(0.99);
  }

  .catalog-item:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--color-companion) 55%, transparent);
  }

  .catalog-name {
    font-weight: 600;
  }

  .catalog-model {
    font-size: 0.85rem;
    opacity: 0.75;
  }

  .catalog-base-url,
  .catalog-models-count,
  .catalog-missing {
    font-size: 0.82rem;
    opacity: 0.72;
  }

  .catalog-missing {
    color: var(--color-danger);
  }

  .catalog-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 1rem;
  }
</style>
