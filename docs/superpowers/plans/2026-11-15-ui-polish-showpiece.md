# UI Polish "Showpiece" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every piece of agodesk chrome an enter/exit motion and complete interaction states, make the chat feel live, refresh the Aurora default look, and add three showpiece effects (cursor spotlight, send animation, animated theme switch).

**Architecture:** One shared motion vocabulary: CSS tokens and keyframes in `src/app.css`, plus a JS helper in `src/lib/services/motion.ts` that every Svelte transition goes through. Anything with logic lives in a small pure module with unit tests (`message-entrance.ts`, `theme-transition.ts`, `actions/spotlight.ts`). Aurora-only look changes live in one scoped block in `src/themes.css`.

**Tech Stack:** Svelte 5 (runes, `svelte/transition`, `svelte/animate`), CSS custom properties, View Transitions API (feature-detected), `node:test` via tsx, Playwright for screenshots.

**Spec:** `docs/superpowers/specs/2026-11-15-ui-polish-showpiece-design.md`

---

## Ground rules

Read these before any task. They are not optional.

1. **Working tree is sacred (AGENTS.md).** Never run `git checkout --`, `git restore`, `git reset`, `git clean`, or `git stash`. Workers do not stage or commit; the orchestrator commits after each phase gate. `graft/.cache/**` is untracked tool output: leave it alone and never stage it.
2. **Line endings are LF** (`.gitattributes`: `* text=auto eol=lf`). Write LF. After editing, `git diff --stat` must show only the lines you meant to change. A whole-file diff means you changed line endings: fix it by rewriting the file with LF, not with git.
3. **Line numbers are approximate.** Every `file:line` here comes from a read-only audit at commit `1f271db` and drifts as phases land. Locate targets by selector or snippet, then edit.
4. **Source-text tests.** `src/lib/services/chrome-placement.test.ts` reads Svelte files as strings. Keep these intact:
   - `ChatView.svelte` contains `<ApprovalRail` and the exact string `visible={inboxAvailable && $chatMediaState.warningsOpen}`; it must not contain `<SpeechBanner`, `<UpdateBanner`, `<ChatPlanFloatingPanel`, `<ActivityTimelinePanel`, `info-banner`, or `bannerStackCompact`.
   - `StatusBar.svelte` contains `class="status-pill"` with no `onOpenSettings` before its first `</button>`.
   - `InputBox.svelte` contains `speechTranscript`.
   - `UpdateBanner`, `RemoteControlBanner`, `ShellApprovalBanner` must not gain `aria-modal="true"`, `use:focusTrap`, or `role="dialog"`.
5. **No new i18n keys** (every key must exist in all 16 locale files), no new dependencies, no new settings, no Rust changes.
6. **Motion rules.** Animate only `opacity`, `transform`, and custom properties. Never animate `height`, `width`, or the composer textarea. Exits are shorter than enters. No new infinite animation except the streaming caret.
7. **Reduced motion.** CSS animations and transitions are already zeroed globally (`app.css` blanket rules for the OS query and `:root[data-reduce-motion="true"]`). Anything driven from JS must go through `dur()` / `prefersReducedMotion()` from `src/lib/services/motion.ts` (Task 1.2).
8. **Formatting.** The whole `src` tree is Prettier-clean at the baseline. Keep it that way: run `npx prettier --write <path>` on every file you touched, and nothing else.
9. **Phase gate.** After each phase: `npm run check`, `npm run lint`, `npm test`, `npm run format:check:src`. Baseline at `1f271db`: svelte-check 0 errors and 0 warnings in 500 files, eslint clean, 458 of 458 tests passing, Prettier clean. A phase may not add errors, warnings, or failing tests.

## Execution map

Tasks inside one phase touch disjoint files, so they can run in parallel. Phases 2 and 3 touch the same files as each other and must run in order.

| Phase | Tasks | Concurrency |
| --- | --- | --- |
| 0 | Screenshot harness | alongside Phase 1 |
| 1 | 1.1 – 1.5 Foundation | one worker |
| 2 | 2A global, 2B chat + shell, 2C settings + modals | three workers in parallel |
| 3 | 3A shell, 3B composer + media, 3C settings | three workers in parallel |
| 4 and 5 | Chat feel; showpiece effects | two workers in parallel |
| 6 | Aurora refresh | one worker, after 4 and 5 |
| 7 | Theme sweep and final verification | orchestrator + test worker |

When workers run in parallel, `npm run check` may report errors in files another worker is editing. A worker fixes only errors in its own files and says which other errors it saw.

## File structure

**Create**

| File | Responsibility |
| --- | --- |
| `src/lib/services/ui-transitions.ts` | Parameter builders for `svelte/transition`, all routed through `dur()` |
| `src/lib/services/motion.test.ts` | Tests for the motion helper (extend if the file already exists) |
| `src/lib/actions/restoreFocus.ts` | Returns focus to the trigger when a popover unmounts |
| `src/lib/services/message-entrance.ts` + `.test.ts` | Decides whether and when a message bubble animates in |
| `src/lib/actions/spotlight.ts` + `.test.ts` | Cursor spotlight action and its coordinate math |
| `src/lib/services/theme-transition.ts` + `.test.ts` | View Transition wrapper and reveal-radius math |

**Modify**

| File | Phase | Why |
| --- | --- | --- |
| `src/app.css` | 1, 2A, 3A, 5 | tokens, keyframes, primitive states, dialog entrance, spotlight, view-transition rules |
| `src/themes.css` | 1, 5, 6 | Minimal token overrides, Aurora block |
| `src/lib/services/motion.ts` | 1 | `dur()`, `prefersReducedMotion()` |
| `src/lib/components/*.svelte` | 2 – 5 | states, transitions, effects (see each task) |
| `src/App.svelte` | 6 | Aurora grain layer |

---

## Phase 0 — Screenshot harness (not committed)

**Files:** everything goes into the scratchpad directory, outside the repo:
`C:\Users\Andi\AppData\Local\Temp\claude\C--Users-Andi-orca-workspaces-agodesk-scylla\3ba9c1d4-92dc-44f5-a8bb-38c32b51aae3\scratchpad\ui-shots\`

- [ ] **Step 1: Find out how the UI boots without Tauri.** Read `src/main.ts`, `src/lib/services/settings.ts` (`loadSettings`), and grep `src/` for `__TAURI` and `isTauri` to see which calls already degrade gracefully in a plain browser.

- [ ] **Step 2: Write `ui-shots.mjs`.** It must:
  - resolve Playwright from the repo (`createRequire("<repo>/package.json")("playwright")`), not from the scratchpad;
  - launch with `chromium.launch({ channel: "msedge" })`. The Chromium build that Playwright 1.63 expects (revision 1243) is not installed, and system Edge shares its engine with the WebView2 runtime the app ships on. Do not run `playwright install`;
  - spawn `npx vite --port 5199 --strictPort` in the repo, wait for the port, and kill it on exit;
  - install a Tauri IPC stub with `page.addInitScript` (`window.__TAURI_INTERNALS__` with `invoke`, `transformCallback`, `metadata`) that answers store, event, and window calls with harmless defaults and rejects nothing the boot path awaits;
  - seed state by importing the app's own modules in the page (`await import("/src/lib/stores/<name>.ts")` resolves to the same module instance the app uses) rather than by faking backend messages;
  - set the theme through the `data-ui-theme` / `data-theme` attributes on `<html>`;
  - accept `--out <dir>`, `--themes a,b,c`, `--scenes x,y,z`, `--scheme light|dark`.

- [ ] **Step 3: Scenes.** `chat-empty`, `chat-messages` (user + assistant, markdown, one code block, one long conversation of 12+ messages), `chat-streaming`, `toast`, `overflow-menu`, `header-panel`, `settings-appearance`, `settings-providers`, `dialog`, `onboarding`. Window size 1100 × 760. If a scene cannot be staged without changing repo code, skip it and report why.

- [ ] **Step 4: Capture "before".** Run for all eight themes (`aurora`, `minimal`, `blossom`, `cyberpunk`, `papyrus`, `chaos`, `blackgloss`, `radioactive`); Aurora in light and dark, and once with `data-theme="system"` plus Playwright `colorScheme: "dark"`. Output to `ui-shots\before\<theme>-<scheme>\<scene>.png`.

- [ ] **Step 5: Write `README.md`** next to the script with the exact command lines and the list of scenes that work.

The repo must stay untouched: `git status --porcelain` shows nothing new from this task.

---

## Phase 1 — Foundation

### Task 1.1: Motion tokens

**Files:** Modify `src/app.css` (base `:root` block, next to `--transition-fast` near line 97), `src/themes.css` (Minimal block, next to its `--transition-*` overrides near lines 82-84)

- [ ] **Step 1: Add the tokens to the base `:root` block in `app.css`**, directly after `--entry-stagger`. Do not repeat them in the dark blocks; they do not vary by scheme.

```css
  /* Motion scale. Additive: --transition-fast/base keep their values. */
  --dur-1: 120ms;
  --dur-2: 180ms;
  --dur-3: 260ms;
  --dur-4: 420ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in: cubic-bezier(0.4, 0, 1, 1);
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
```

- [ ] **Step 2: Override them in the Minimal theme block in `themes.css`**, next to its existing `--transition-fast` override.

```css
  --dur-1: 80ms;
  --dur-2: 120ms;
  --dur-3: 160ms;
  --dur-4: 220ms;
  --ease-out: ease;
  --ease-in: ease;
  --ease-standard: ease;
```

### Task 1.2: Motion helper (TDD)

**Files:** Modify `src/lib/services/motion.ts`; Create or extend `src/lib/services/motion.test.ts`

- [ ] **Step 1: Write the failing tests.** Match the import style of the existing tests in `src/lib/services/`.

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { dur, parseCssTime, prefersReducedMotion, resolveReducedMotion } from "./motion";

test("parseCssTime reads milliseconds and seconds", () => {
  assert.equal(parseCssTime("180ms"), 180);
  assert.equal(parseCssTime(" 0.18s "), 180);
  assert.equal(parseCssTime(".2s"), 200);
});

test("parseCssTime rejects empty, negative, and unitless values", () => {
  assert.equal(parseCssTime(""), null);
  assert.equal(parseCssTime("-10ms"), null);
  assert.equal(parseCssTime("180"), null);
  assert.equal(parseCssTime("ease"), null);
});

test("resolveReducedMotion is true when either switch is on", () => {
  assert.equal(resolveReducedMotion(false, undefined), false);
  assert.equal(resolveReducedMotion(false, "false"), false);
  assert.equal(resolveReducedMotion(true, "false"), true);
  assert.equal(resolveReducedMotion(false, "true"), true);
});

test("outside the browser dur() returns the token defaults", () => {
  assert.equal(prefersReducedMotion(), false);
  assert.equal(dur("--dur-1"), 120);
  assert.equal(dur("--dur-2"), 180);
  assert.equal(dur("--dur-3"), 260);
  assert.equal(dur("--dur-4"), 420);
});
```

- [ ] **Step 2: Run them and watch them fail.**

Run: `node --import tsx --test src/lib/services/motion.test.ts`
Expected: FAIL, the four names are not exported from `./motion`.

- [ ] **Step 3: Append the implementation to `motion.ts`.** Leave the existing exports untouched.

```ts
export type DurToken = "--dur-1" | "--dur-2" | "--dur-3" | "--dur-4";

const DUR_FALLBACK_MS: Record<DurToken, number> = {
  "--dur-1": 120,
  "--dur-2": 180,
  "--dur-3": 260,
  "--dur-4": 420,
};

/** Parses a CSS `<time>` such as "180ms" or "0.18s" into whole milliseconds. */
export function parseCssTime(raw: string): number | null {
  const match = /^\s*(-?\d*\.?\d+)(ms|s)\s*$/i.exec(raw);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(match[2].toLowerCase() === "s" ? value * 1000 : value);
}

/** Combines the OS setting with the in-app switch (`data-reduce-motion`). */
export function resolveReducedMotion(
  osReduce: boolean,
  appFlag: string | null | undefined,
): boolean {
  return osReduce || appFlag === "true";
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const osReduce =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return resolveReducedMotion(osReduce, document.documentElement.dataset.reduceMotion);
}

/**
 * Duration of a motion token in milliseconds, read from the active theme.
 * Returns 0 when either reduce-motion switch is on.
 */
export function dur(token: DurToken): number {
  if (prefersReducedMotion()) return 0;
  if (typeof document === "undefined") return DUR_FALLBACK_MS[token];
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token);
  return parseCssTime(raw) ?? DUR_FALLBACK_MS[token];
}
```

- [ ] **Step 4: Run the tests again.**

Run: `node --import tsx --test src/lib/services/motion.test.ts`
Expected: PASS, 4 tests.

### Task 1.3: Transition parameter builders

**Files:** Create `src/lib/services/ui-transitions.ts`

- [ ] **Step 1: Create the file.**

```ts
import { cubicIn, cubicOut } from "svelte/easing";
import { dur } from "./motion";

/**
 * Parameter builders for `svelte/transition` and `svelte/animate`.
 * Call them inside the directive (`in:fly={enterFly()}`) so the duration is
 * read when the transition starts: it then follows the theme tokens and both
 * reduce-motion switches.
 */
export const enterFade = () => ({ duration: dur("--dur-2"), easing: cubicOut });
export const exitFade = () => ({ duration: dur("--dur-1"), easing: cubicIn });
export const enterFly = (y = 8, x = 0) => ({ x, y, duration: dur("--dur-3"), easing: cubicOut });
export const exitFly = (y = -6, x = 0) => ({ x, y, duration: dur("--dur-2"), easing: cubicIn });
export const enterScale = (start = 0.94) => ({
  start,
  duration: dur("--dur-2"),
  easing: cubicOut,
});
export const exitScale = (start = 0.94) => ({ start, duration: dur("--dur-1"), easing: cubicIn });
export const flipMove = () => ({ duration: dur("--dur-2"), easing: cubicOut });
```

### Task 1.4: Shared enter keyframes

**Files:** Modify `src/app.css` (after the `.panel-slide-in` rule, near line 990)

- [ ] **Step 1: Add keyframes and utilities.** The keyframes have only a `from` block, so they animate to whatever the element's own styles are and leave no transform behind (`backwards` fill).

```css
/* ── Shared enter motion ── */
@keyframes ui-fade-in {
  from {
    opacity: 0;
  }
}

@keyframes ui-rise-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@keyframes ui-pop-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.97);
  }
}

.ui-enter-fade {
  animation: ui-fade-in var(--dur-2) var(--ease-out) backwards;
}

.ui-enter-rise {
  animation: ui-rise-in var(--dur-3) var(--ease-out) backwards;
}

.ui-enter-pop {
  animation: ui-pop-in var(--dur-3) var(--ease-out) backwards;
}
```

### Task 1.5: Gate smooth scrolling and route the FAB transition through the helper

**Files:** Modify `src/app.css` (`html { scroll-behavior: smooth }` near line 370), `src/lib/components/MessageList.svelte` (JS guard near lines 118-121, `scroll-behavior` near line 216)

- [ ] **Step 1: In `app.css`,** keep the `html` rule but make smooth scrolling conditional.

```css
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
}

:root[data-reduce-motion="true"] {
  scroll-behavior: auto;
}
```

- [ ] **Step 2: In `MessageList.svelte`,** add the same two overrides for the scrolling list element (use `:global(:root[data-reduce-motion="true"])` as the prefix inside the component style).

- [ ] **Step 3: In `MessageList.svelte`,** replace the local `matchMedia` duration logic of the scroll-to-bottom button with `transition:fade={enterFade()}` (import `enterFade` from `../services/ui-transitions`). Remove the now-unused local variable.

- [ ] **Step 4: Phase gate.**

Run: `npm run check` then `npm run lint` then `npm test`
Expected: same counts as the baseline, plus 4 new passing tests.

- [ ] **Step 5: Commit (orchestrator).**

```bash
git add src/app.css src/themes.css src/lib/services/motion.ts src/lib/services/motion.test.ts src/lib/services/ui-transitions.ts src/lib/components/MessageList.svelte
git commit -m "feat(ui): add motion tokens and reduce-motion aware helpers"
```

---

## Phase 2 — States and look fixes (CSS only)

No markup changes in this phase except adding a missing base class. No Svelte transitions yet.

### Task 2A: Global primitives

**Files:** Modify `src/app.css` only.

- [ ] **Step 1: `.ui-btn` (near lines 443-476).** Add `opacity` and `filter` to its `transition` list, both at `var(--transition-fast)`. This makes `:disabled` and the primary `brightness()` hover blend instead of snapping.

- [ ] **Step 2: Ghost alias (near lines 493-502).** `ui-btn-ghost` is used in seven places and has no rule. Extend the existing selectors:

```css
.ui-btn.ghost,
.ui-btn-ghost {
  /* existing declarations of .ui-btn.ghost stay here */
}

.ui-btn.ghost:hover:not(:disabled),
.ui-btn-ghost:hover:not(:disabled) {
  /* existing hover declarations stay here */
}
```

- [ ] **Step 3: `.ui-btn-icon` and `.ui-btn-link`.**

```css
.ui-btn-icon:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
  color: var(--color-text-strong);
}

.ui-btn-link {
  transition:
    color var(--transition-fast),
    opacity var(--transition-fast);
}

.ui-btn-link:hover:not(:disabled) {
  color: var(--color-text-strong);
  text-decoration: underline;
}

.ui-btn-link:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
```

- [ ] **Step 4: `.ui-input` (near lines 613-623).**

```css
.ui-input:hover:not(:disabled):not(:focus-visible) {
  border-color: color-mix(in srgb, var(--color-accent) 35%, var(--color-border));
}

.ui-input:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
```

- [ ] **Step 5: Global focus fallback.** Place it right after the `.ui-btn:focus-visible` rule. It uses an outline, not `--focus-ring`: the ring is a `box-shadow` that component shadows would override, and pairing it with `outline: none` would then hide focus completely.

```css
:where(button, a, select, textarea, summary, [role="button"], [role="tab"]):focus-visible {
  outline: 2px solid color-mix(in srgb, var(--color-accent) 75%, transparent);
  outline-offset: 2px;
}
```

- [ ] **Step 6: Scrollbar hover (near line 747).** `color-mix(… 160% …)` is invalid. Replace the thumb hover colour:

```css
::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--color-text) 38%, transparent);
}
```

Keep any other declarations that rule already has.

- [ ] **Step 7: System-dark token gap (block near lines 312-363).** Confirm by reading that the block scoped to `data-theme="system"` under `prefers-color-scheme: dark` does not define `--color-footnote`, `--surface-2`, `--edge-light`, `--shadow-1`, `--shadow-2`, `--accent-glow`, `--color-panel-shadow`, `--color-bubble-shadow`, while `:root[data-theme="dark"]` (near lines 184-310) does. Copy those eight declarations, values unchanged, from the dark block into the system-dark block. If any of them is already present, leave it and report that.

- [ ] **Step 8: Selection, skeleton, banner tone.**

```css
::selection {
  background: color-mix(in srgb, var(--color-accent) 28%, transparent);
  color: inherit;
}

@keyframes ui-skeleton-sweep {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -100% 0;
  }
}
```

In `.ui-skeleton` (near lines 762-771) keep the base colour, add the highlight below, and replace the `ui-skeleton-pulse` animation with the sweep. Leave the `ui-skeleton-pulse` keyframes in place.

```css
  background-image: linear-gradient(
    100deg,
    transparent 30%,
    color-mix(in srgb, var(--color-text) 10%, transparent) 50%,
    transparent 70%
  );
  background-size: 200% 100%;
  background-repeat: no-repeat;
  animation: ui-skeleton-sweep 1.4s var(--ease-standard) infinite;
```

Add to `.banner-glass` (near line 687):

```css
  transition:
    background var(--transition-base),
    border-color var(--transition-base),
    color var(--transition-base);
```

The `::selection` rule goes in `app.css` so Aurora gets one; the seven other themes already override it in `themes.css`.

### Task 2B: Chat and shell components

**Files:** Modify the `<style>` blocks of `InputBox`, `ChatMessageBody`, `ChatMediaBlock`, `ChatUserAttachmentPreview`, `SpeechControl`, `StatusBar`, `WindowControls`, `ToastContainer`, `ChatHistoryPanel`, `IntegrationsPanel`, `SystemWarningsPanel`, `ArtifactInspectorPanel`, `ActivityTimelinePanel`, `ChatPlanFloatingPanel`, `CompanionPresenceCard`, `OnboardingFlow` (all in `src/lib/components/`).

State recipe for this task. Apply it to each target, adapting only the selector:

```css
.target {
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast),
    opacity var(--transition-fast);
}

.target:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
  color: var(--color-text-strong);
}

.target:active:not(:disabled) {
  transform: scale(0.96);
}
```

Rows (list items, menu entries) use `transform: scale(0.99)` for `:active`. Anything focusable that sets `outline: none` must set `box-shadow: var(--focus-ring)` in the same `:focus-visible` rule.

- [ ] **Step 1: `InputBox.svelte`.** Apply the recipe to the attach, knowledge, page-agent buttons (markup near lines 450-502) and the pending-chip remove button (near line 397). Do not touch the send and stop buttons; they already have states.
- [ ] **Step 2: `ChatMessageBody.svelte`.** `.codeblock-copy` (near lines 387-397): add `:active` (`transform: scale(0.94)`) and `:focus-visible` (`outline: none; box-shadow: var(--focus-ring)`), and add `transform` to its transition.
- [ ] **Step 3: `ChatMediaBlock.svelte`.** `.is-inspectable` (near lines 384-400): add hover (`transform: translateY(-1px); box-shadow: var(--shadow-2)`) and `:active` (`transform: scale(0.99)`), with a transition on `transform` and `box-shadow`. Replace the undefined `var(--ui-accent, #6af)` with `var(--color-accent)`.
- [ ] **Step 4: `ChatUserAttachmentPreview.svelte`.** `.open-link` (markup near lines 132-139) has no styles: give it `color: var(--color-accent)`, no underline, underline on hover, and a colour transition.
- [ ] **Step 5: `SpeechControl.svelte`.** The mic button gets the recipe hover; its `:disabled` opacity blends (covered by Task 2A Step 1 if it carries `.ui-btn`, otherwise add `transition: opacity var(--transition-fast)`).
- [ ] **Step 6: `StatusBar.svelte`.** `.overflow-item` (near lines 714-737): add `:active`.
- [ ] **Step 7: `WindowControls.svelte`.** Minimise and maximise get the recipe hover and `:active`. The close button keeps its red hover (near lines 166-169) and gains `:active`.
- [ ] **Step 8: `ToastContainer.svelte`.** `.toast-dismiss`: recipe.
- [ ] **Step 9: Panels.** `.session-item` (`ChatHistoryPanel`, near lines 153-157), `.webhost-item` (`IntegrationsPanel`, near lines 140-156), warning rows (`SystemWarningsPanel`), `.activity-row` (`ActivityTimelinePanel`): row hover tint, `:active`, and a `:focus-visible` ring where the row is focusable.
- [ ] **Step 10: `ArtifactInspectorPanel.svelte`.** `.artifact-tab` (near lines 199-230): hover, `:active`, `:focus-visible`, and a transition; the selected tab keeps its current look.
- [ ] **Step 11: Ghost buttons.** At `ArtifactInspectorPanel.svelte:190`, `ActivityTimelinePanel.svelte:106,115,150`, `ChatPlanFloatingPanel.svelte:112,121`: if the element has `ui-btn-ghost` but not `ui-btn`, add `ui-btn` so it gets the base button rules.
- [ ] **Step 12: `CompanionPresenceCard.svelte`.** Remove the hover lift (`translateY(-2px)`, near lines 95-100). The card is not clickable. Keep the rest of its transition.
- [ ] **Step 13: `OnboardingFlow.svelte`.** `.locale-card` (near lines 215-228): recipe hover and `:active`, plus `:focus-within { box-shadow: var(--focus-ring); }` because its radio input is visually hidden.

### Task 2C: Settings and modals

**Files:** Modify `SettingsView`, `LlmProvidersSection`, `ProviderEditorPanel`, `ProviderCatalogModal`, `OAuthProgressModal`, `VaultSecretPromptModal`, `CertificateTrustModal`, `SettingsHealthSummary`, `HotkeyField` (all in `src/lib/components/`).

State recipe for this task (same as 2B, repeated so this task stands alone):

```css
.target {
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast),
    opacity var(--transition-fast);
}

.target:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
  color: var(--color-text-strong);
}

.target:active:not(:disabled) {
  transform: scale(0.98);
}
```

- [ ] **Step 1: Native controls (`SettingsView.svelte`, near lines 4039-4082).**

```css
.checkbox-field input[type="checkbox"],
input[type="radio"],
input[type="range"] {
  accent-color: var(--color-accent);
}
```

Scope the selectors to the component's own wrappers; do not use `:global`.

- [ ] **Step 2: Radio cards** (`.theme-card`, `.sound-theme-card`, `.locale-card`, speech `.provider-card`, near lines 4190-4249): hover (`border-color: color-mix(in srgb, var(--color-accent) 45%, var(--color-border))`), `:active` (`transform: scale(0.98)`), and `:focus-within { box-shadow: var(--focus-ring); }`. They already have a transition; add `transform` to it.
- [ ] **Step 3: Button cards** (`button.preset-card`, `button.ui-theme-card`, near lines 4207-4282): the same hover and `:active`. Focus comes from the global fallback of Task 2A.
- [ ] **Step 4: Navigation.** `.nav-item` (near lines 3954-3983): add `:active { transform: scale(0.98); }`. `.speech-subnav-item` (near lines 4465-4481): full recipe plus `:focus-visible { outline: none; box-shadow: var(--focus-ring); }`.
- [ ] **Step 5: Form fields.** Inputs and selects (near lines 4055-4078): `:disabled { opacity: 0.55; cursor: not-allowed; }`. `.tts-test-input` (near lines 4130-4140): the same focus treatment the other inputs have. `fieldset.provider-fieldset` (near lines 4172-4176): `:disabled { opacity: 0.55; }` with an opacity transition.
- [ ] **Step 6: Orphaned classes.** For each of `.toggle-field`, `.radio-field`, `.field-help`, `.status-block`, `.status-warning`, `.field-grid`, `.root-list`, `.root-item`, `.meta-list`, `.help.warning` in `SettingsView.svelte`, `.catalog-loading` and `.catalog-empty` in `ProviderCatalogModal.svelte`, `.ui-chip.compact` used in `LlmProvidersSection.svelte`, and the `data-tone` variants of `.health-card` in `SettingsHealthSummary.svelte`: first check that no rule matches it (component `<style>`, `app.css`, `themes.css`, `:global`). Only where none exists, add a rule that mirrors its closest existing sibling:
  - `.toggle-field`, `.radio-field` → same layout as `.checkbox-field` (control and label on one row, `gap: var(--space-2)`, `align-items: center`).
  - `.field-help` → same as `.help`. `.help.warning` → same as `.help.warn`.
  - `.status-block` → `padding: var(--space-3); border-radius: var(--radius-md); background: var(--color-system-bg);`. `.status-warning` → `color: var(--color-warning); background: var(--color-warning-soft);`.
  - `.field-grid` → `display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: var(--space-3);`.
  - `.root-list`, `.meta-list` → `list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2);`. `.root-item` → `display: flex; align-items: center; justify-content: space-between; gap: var(--space-2);`.
  - `.catalog-loading`, `.catalog-empty` → `padding: var(--space-4); text-align: center; color: var(--color-muted);`.
  - `.ui-chip.compact` → in `LlmProvidersSection.svelte` as `:global(.ui-chip.compact) { padding: 0.1rem 0.45rem; font-size: 0.6875rem; }`. It does not go into `app.css`, because Task 2A owns that file in this phase.
  - `.health-card[data-tone="ok" | "warn" | "error"]` → left border `3px solid var(--color-success | --color-warning | --color-danger)`. Use the tone names the component actually emits.
  
  Report which classes were truly unstyled and which already had rules.
- [ ] **Step 7: Undefined tokens.** Replace across `LlmProvidersSection`, `ProviderEditorPanel`, `ProviderCatalogModal`, `OAuthProgressModal`: `var(--text…)` → `var(--color-text)`, `var(--surface…)` → `var(--color-surface)`, `var(--success…)` → `var(--color-success)`, `var(--danger…)` → `var(--color-danger)`, `var(--color-error…)` → `var(--color-danger)`. Drop the hex fallbacks.
- [ ] **Step 8: Provider list.** `.provider-toggle` (`LlmProvidersSection`, near lines 822-839), `.catalog-item` (`ProviderCatalogModal`, near lines 102-118): `:active` and `:focus-visible { outline: none; box-shadow: inset var(--focus-ring); }` (inset, because `.provider-card` clips with `overflow: hidden`).
- [ ] **Step 9: Dialog consistency.** Heading size `1.125rem` in all five dialogs. Cancel buttons use `ui-btn ui-btn-secondary` everywhere (catalog near line 71, OAuth near 92, editor near 439 currently use `ui-btn ghost`). `VaultSecretPromptModal.svelte:114`: `ui-btn-ghost` → `ui-btn ghost`. Add `aria-modal="true"` to the `<dialog>` in `OAuthProgressModal.svelte` (near lines 41-47).

- [ ] **Step 10: Phase gate.** `npm run check`, `npm run lint`, `npm test`. Expected: baseline counts.

- [ ] **Step 11: Commit (orchestrator).**

```bash
git add src/app.css src/lib/components
git commit -m "feat(ui): complete hover, pressed, focus and disabled states"
```

---

## Phase 3 — Transitions

Imports used throughout this phase:

```ts
import { fade, fly, scale } from "svelte/transition";
import { flip } from "svelte/animate";
import { enterFade, exitFade, enterFly, exitFly, enterScale, exitScale, flipMove } from "../services/ui-transitions";
```

Svelte transitions are local by default: they play only when the block that directly contains the element is created or destroyed. Where a parent block does the toggling, use the `|global` modifier.

### Task 3A: Shell

**Files:** Create `src/lib/actions/restoreFocus.ts`; Modify `src/app.css` (dialog rules near lines 994-1043), `ChatView`, `ToastContainer`, `StatusBar`, `ChatHistoryPanel`, `IntegrationsPanel`, `SystemWarningsPanel`, `PairingBanner`, `RemoteControlBanner`, `ShellApprovalBanner`, `OnboardingFlow`.

- [ ] **Step 1: Create `restoreFocus.ts`.**

```ts
/**
 * Remembers the element that had focus when `node` mounted and gives focus
 * back when `node` is destroyed, unless the user moved focus elsewhere.
 * Place it BEFORE `use:focusTrap` so it sees the trigger, not the trapped element.
 */
export function restoreFocus(node: HTMLElement) {
  const previous =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  return {
    destroy() {
      if (!previous || !previous.isConnected) return;
      const active = document.activeElement;
      if (active === null || active === document.body || node.contains(active)) {
        previous.focus({ preventScroll: true });
      }
    },
  };
}
```

- [ ] **Step 2: Header panels** (`ChatHistoryPanel` near line 45, `IntegrationsPanel` near 54, `SystemWarningsPanel` near 84). On the panel root inside `{#if visible}`:

```svelte
<aside
  class="… panel-slide-in"
  use:restoreFocus
  use:focusTrap
  out:fly={exitFly()}
  onoutrostart={(event) => (event.currentTarget.inert = true)}
>
```

Keep every existing attribute. `inert` stops the focus trap from holding Tab inside a panel that is fading out.

- [ ] **Step 3: Panel scrim** (`ChatView.svelte`, `.header-panel-backdrop` near lines 1241-1248): add `transition:fade={enterFade()}`.

- [ ] **Step 4: Toasts** (`ToastContainer.svelte`, keyed each near lines 15-33). On the toast element:

```svelte
animate:flip={flipMove()}
out:fly={exitFly(0, 24)}
```

Delete the unused `@keyframes toast-in` (near lines 103-112).

- [ ] **Step 5: Overflow menu** (`StatusBar.svelte`, markup near lines 352-428, style near 702-712).

```svelte
<div class="overflow-menu" … in:scale={enterScale()} out:fade={exitFade()}>
```

Add `transform-origin: top right;` to `.overflow-menu`. The focus code near line 132 queries the menu element: make that access null-safe (`overflowMenuEl?.…`), because the element now outlives the state flag by one outro.

- [ ] **Step 6: View switch** (`ChatView.svelte`, near lines 1177-1233).

```svelte
<div
  class="settings-shell view-transition-enter"
  out:fade|global={{ duration: dur("--dur-2") }}
  onoutrostart={(event) => event.currentTarget.classList.add("is-leaving")}
>
```

```css
.settings-shell:global(.is-leaving) {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}
```

Import `dur` from `../services/motion`. `|global` is required: the outer `{#if settingsOpen}` does the toggling, not the block that directly contains the shell. While it fades, the shell is taken out of flow so the chat view lays out underneath it. The parent of `.settings-shell` must be a positioned element: if its computed `position` is `static`, add `position: relative` to it. In `.chat-view` (near line 1470) change the animation fill mode from `both` to `backwards`, so no transform stays on the element after the entrance.

- [ ] **Step 7: Approval banners.** Add the class `ui-enter-rise` to the root element of `PairingBanner`, `RemoteControlBanner`, and `ShellApprovalBanner`. Enter only, no exit. Do not add anything to the `aria-live` region in `ApprovalRail.svelte`.

- [ ] **Step 8: Native dialogs** (`app.css`, near lines 994-1015).

```css
dialog[open] {
  animation: ui-pop-in var(--dur-3) var(--ease-out) backwards;
}

dialog[open]::backdrop {
  animation: ui-fade-in var(--dur-2) var(--ease-out) backwards;
}

.ui-overlay-backdrop {
  animation: ui-fade-in var(--dur-2) var(--ease-out) backwards;
}
```

Merge these into the existing rules instead of duplicating selectors. `.ui-overlay-shell` keeps `animation: none`: the native embed overlay measures its bounds.

- [ ] **Step 9: Onboarding** (`OnboardingFlow.svelte`). Track direction and key the step content:

```ts
let stepDirection = $state(1);
```

Set it to `1` in the handler that advances and `-1` in the one that goes back. Wrap the step title and body (near lines 69-148) in one keyed container:

```svelte
{#key step}
  <div class="step-content" in:fly={enterFly(0, stepDirection * 28)}>
    <!-- existing title and body -->
  </div>
{/key}
```

Give `.dot` a transition on `width`, `background`, and `opacity` (the dots are fixed-size chrome, not layout that affects the chat), and add `out:fade={exitFade()}` to the root inside `{#if open}`.

### Task 3B: Composer and media

**Files:** Modify `InputBox`, `ChatMediaBlock`, `ChatUserAttachmentPreview`, `SpeechBanner` (all in `src/lib/components/`).

- [ ] **Step 1: Pending chips** (`InputBox.svelte`, keyed each near lines 391-410): `animate:flip={flipMove()}` and `out:scale={exitScale()}` on the chip element. The existing `spring-in` entrance stays.
- [ ] **Step 2: Drop overlay, hint, attachment error, transcript** (near lines 380-429): `in:fade={enterFade()} out:fade={exitFade()}` on each conditional element. Opacity only.
- [ ] **Step 3: Send and stop** (near lines 522-532): `in:scale={enterScale(0.8)}` on whichever button mounts. No `out:`; two buttons must never sit side by side.
- [ ] **Step 4: Media fade-in** (`ChatMediaBlock.svelte`, `<img>` near line 289). Add a local action and use it on the image:

```ts
function fadeOnLoad(node: HTMLImageElement) {
  const show = () => node.classList.add("is-loaded");
  if (node.complete) show();
  else {
    node.addEventListener("load", show, { once: true });
    node.addEventListener("error", show, { once: true });
  }
}
```

```css
img {
  opacity: 0;
  transition: opacity var(--dur-3) var(--ease-out);
}

img:global(.is-loaded) {
  opacity: 1;
}
```

Scope the selector to the media image's existing class. `<video>` and `<audio>` (near lines 313, 320) get the class `ui-enter-fade`.

- [ ] **Step 5: Attachment thumbnails** (`ChatUserAttachmentPreview.svelte`, near lines 115-121): class `ui-enter-fade` on the chip list.
- [ ] **Step 6: `SpeechBanner.svelte`.** First run `grep -rn "<SpeechBanner" src/`. If it is mounted nowhere, leave the file alone and report that. Otherwise replace `fade` with `fly` (import near line 2, parameters near lines 34-35) so the existing `y` offsets take effect, and replace its local `matchMedia` duration logic with `dur()`.

### Task 3C: Settings

**Files:** Modify `SettingsView`, `LlmProvidersSection`.

- [ ] **Step 1: Section entrance** (`SettingsView.svelte`, `.section-panel` near lines 4006-4010).

```css
.section-panel {
  animation: ui-rise-in var(--dur-3) var(--ease-out) backwards;
}
```

The existing `{#key activeSection}` (near line 1738) replays it on every switch. Do not add `out:` there: two `LlmProvidersSection` instances would overlap and its `onDestroy` stops the OAuth loopback listener.

- [ ] **Step 2: Scroll reset.** Bind the scrolling container `.settings-content` (near lines 3995-4004) and reset it when the section changes:

```ts
let settingsContentEl = $state<HTMLElement | null>(null);

$effect(() => {
  void activeSection;
  if (settingsContentEl) settingsContentEl.scrollTop = 0;
});
```

- [ ] **Step 3: Speech sub-tabs.** Wrap the sub-section content in `{#key speechSubSection}` with a container carrying the class `ui-enter-rise`, if the content is not already keyed.
- [ ] **Step 4: Dirty badge and footer** (`dirty-badge` near lines 1664-1668, `.settings-footer` near lines 3813-3835): class `ui-enter-rise` on both, and `out:fade={exitFade()}` on the footer.
- [ ] **Step 5: Provider disclosure** (`LlmProvidersSection.svelte`, chevron near line 602, `.provider-details` near line 885). Render one chevron glyph and rotate it:

```css
.provider-toggle .chevron {
  display: inline-block;
  transition: transform var(--dur-2) var(--ease-standard);
}

.provider-toggle[aria-expanded="true"] .chevron {
  transform: rotate(90deg);
}
```

Use the collapsed glyph for both states. Add the class `ui-enter-rise` to `.provider-details`.

- [ ] **Step 6: Phase gate.** `npm run check`, `npm run lint`, `npm test`. Expected: baseline counts.

- [ ] **Step 7: Commit (orchestrator).**

```bash
git add src/app.css src/lib/actions/restoreFocus.ts src/lib/components
git commit -m "feat(ui): animate entrances and exits of panels, toasts, dialogs and views"
```

---

## Phase 4 — Chat feel

**Files:** Create `src/lib/services/message-entrance.ts`, `src/lib/services/message-entrance.test.ts`; Modify `MessageList`, `MessageBubble`, `ChatMessageBody`.

### Task 4.1: Entrance policy (TDD)

- [ ] **Step 1: Write the failing tests.**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  createEntranceTracker,
  messageEntrance,
  resetEntranceTrackingForTests,
} from "./message-entrance";

test("a single arriving message animates immediately", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  assert.deepEqual(tracker.entranceFor(0, 1, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(1, 2, false), { animate: true, delayMs: 0 });
});

test("a bulk load staggers from the start of the batch and caps the delay", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  assert.deepEqual(tracker.entranceFor(0, 12, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(3, 12, false), { animate: true, delayMs: 120 });
  assert.deepEqual(tracker.entranceFor(11, 12, false), { animate: true, delayMs: 320 });
});

test("a reply after a long history is not delayed", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  tracker.entranceFor(0, 30, false);
  assert.deepEqual(tracker.entranceFor(30, 31, false), { animate: true, delayMs: 0 });
});

test("the first mount staggers messages that are already there", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 5, false), { animate: true, delayMs: 80 });
});

test("a remount does not replay messages that were already there", () => {
  resetEntranceTrackingForTests();
  createEntranceTracker(0);
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 5, false), { animate: false, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(5, 6, false), { animate: true, delayMs: 0 });
});

test("replacing the list lifts the remount suppression", () => {
  resetEntranceTrackingForTests();
  createEntranceTracker(0);
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 3, false), { animate: true, delayMs: 80 });
});

test("reduced motion never delays", () => {
  assert.deepEqual(
    messageEntrance({ index: 9, batchStart: 0, batchSize: 12, suppress: false, reducedMotion: true }),
    { animate: true, delayMs: 0 },
  );
});
```

- [ ] **Step 2: Run them and watch them fail.**

Run: `node --import tsx --test src/lib/services/message-entrance.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `message-entrance.ts`.**

```ts
export interface MessageEntrance {
  animate: boolean;
  delayMs: number;
}

export interface MessageEntranceInput {
  /** Index of the message in the rendered list. */
  index: number;
  /** List length before the update that added this message. */
  batchStart: number;
  /** Number of messages that update added. */
  batchSize: number;
  /** True for messages the user already saw before the list re-mounted. */
  suppress: boolean;
  /** True when either reduce-motion switch is on. */
  reducedMotion: boolean;
}

export const ENTRANCE_STAGGER_MS = 40;
export const ENTRANCE_MAX_DELAY_MS = 320;

export function messageEntrance(input: MessageEntranceInput): MessageEntrance {
  if (input.suppress) return { animate: false, delayMs: 0 };
  if (input.reducedMotion || input.batchSize <= 1) return { animate: true, delayMs: 0 };
  const offset = Math.max(0, input.index - input.batchStart);
  return {
    animate: true,
    delayMs: Math.min(offset * ENTRANCE_STAGGER_MS, ENTRANCE_MAX_DELAY_MS),
  };
}

export interface EntranceTracker {
  /** Entrance for the bubble at `index`, given the current list length. */
  entranceFor(index: number, length: number, reducedMotion: boolean): MessageEntrance;
}

// The message list unmounts while the settings view is open. Only its first
// mount in an app session may animate the messages it starts with.
let listMountedBefore = false;

export function createEntranceTracker(initialLength: number): EntranceTracker {
  let suppressUpTo = listMountedBefore ? initialLength : 0;
  listMountedBefore = true;
  let batchStart = 0;
  let batchSize = initialLength;
  let lastLength = initialLength;

  function observe(length: number): void {
    if (length === lastLength) return;
    if (length > lastLength) {
      batchStart = lastLength;
      batchSize = length - lastLength;
    } else {
      // The list was replaced or trimmed: what is left is a fresh batch.
      batchStart = 0;
      batchSize = length;
      suppressUpTo = 0;
    }
    lastLength = length;
  }

  return {
    entranceFor(index, length, reducedMotion) {
      observe(length);
      return messageEntrance({
        index,
        batchStart,
        batchSize,
        suppress: index < suppressUpTo,
        reducedMotion,
      });
    },
  };
}

export function resetEntranceTrackingForTests(): void {
  listMountedBefore = false;
}
```

- [ ] **Step 4: Run the tests again.**

Run: `node --import tsx --test src/lib/services/message-entrance.test.ts`
Expected: PASS, 7 tests.

### Task 4.2: Wire the policy into the list

- [ ] **Step 1: `MessageList.svelte`.** Create one tracker per list instance and pass each bubble its entrance:

```ts
import { untrack } from "svelte";
import { createEntranceTracker } from "../services/message-entrance";
import { prefersReducedMotion } from "../services/motion";

const entranceTracker = createEntranceTracker(untrack(() => messages.length));
```

```svelte
<MessageBubble
  …
  entrance={entranceTracker.entranceFor(index, messages.length, prefersReducedMotion())}
/>
```

Use the list variable and index name the each block already has (near lines 151-159).

- [ ] **Step 2: `MessageBubble.svelte`.** Accept the prop, capture it once at mount, and drop the index-based delay (near line 32):

```ts
import { untrack } from "svelte";
import type { MessageEntrance } from "../services/message-entrance";

let { /* existing props */, entrance }: { /* existing types */; entrance: MessageEntrance } = $props();

const initialEntrance = untrack(() => entrance);
```

```svelte
<div
  class="…"
  class:message-entry={initialEntrance.animate}
  style:--entry-delay="{initialEntrance.delayMs}ms"
>
```

Remove the `index` prop if nothing else uses it.

- [ ] **Step 3: Bubble animation** (`MessageBubble.svelte`, `.message-entry` near lines 95-97). Replace the global `ui-entry` keyframes (which animate `filter: blur`) with a scoped one:

```css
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
```

Set `--entry-x: 12px; transform-origin: bottom right;` on the user variant and `--entry-x: -8px; transform-origin: bottom left;` on the assistant variant, using the classes the component already has. Check `themes.css` for rules that target `.message-entry` or reference `ui-entry` and keep them working.

### Task 4.3: Streaming caret, bar fade-out, copy feedback

- [ ] **Step 1: Caret.** In `MessageBubble.svelte`, for the bubble's `streaming` state, target the last text block rendered by `ChatMessageBody` (paragraph, heading, or the last item of a trailing list). Use `:global()` for the body's elements and the class names `ChatMessageBody` actually renders:

```css
.streaming :global(.BODY > :is(p, h1, h2, h3, h4, h5, h6):last-child)::after,
.streaming :global(.BODY > :is(ul, ol):last-child > li:last-child)::after {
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
```

Replace `.BODY` with the real class. Under reduced motion the global rule ends the animation at `opacity: 1`, which leaves a steady caret.

- [ ] **Step 2: Bar fade-out.** The streaming bar (near lines 193-210) vanishes when streaming ends. Keep it rendered with `opacity: 0` and `transition: opacity var(--dur-3) var(--ease-out)`, and set `opacity: 1` only in the streaming state. Its shimmer animation runs only while streaming.

- [ ] **Step 3: Copy feedback** (`ChatMessageBody.svelte`, copied-state swap near lines 82-111): add the class `ui-enter-pop` to the confirmation icon that appears after copying.

- [ ] **Step 4: Phase gate.** `npm run check`, `npm run lint`, `npm test`. Expected: baseline counts plus 7 new passing tests.

- [ ] **Step 5: Commit (orchestrator).**

```bash
git add src/lib/services/message-entrance.ts src/lib/services/message-entrance.test.ts src/lib/components/MessageList.svelte src/lib/components/MessageBubble.svelte src/lib/components/ChatMessageBody.svelte
git commit -m "feat(chat): immediate message entrance, streaming caret, copy feedback"
```

---

## Phase 5 — Showpiece effects

**Files:** Create `src/lib/actions/spotlight.ts` + `.test.ts`, `src/lib/services/theme-transition.ts` + `.test.ts`; Modify `src/app.css`, `src/themes.css` (Minimal block only), `InputBox`, `CompanionPresenceCard`, `StatusBar`, `SettingsView`, `SettingsHealthSummary`, `LlmProvidersSection`, `ProviderCatalogModal`, `OnboardingFlow`.

### Task 5.1: Spotlight action (TDD)

- [ ] **Step 1: Write the failing tests** (`src/lib/actions/spotlight.test.ts`).

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { spotPosition } from "./spotlight";

const rect = { left: 100, top: 50, width: 200, height: 100 };

test("spotPosition is relative to the element box", () => {
  assert.deepEqual(spotPosition(150, 80, rect), { x: 50, y: 30 });
});

test("spotPosition clamps to the box", () => {
  assert.deepEqual(spotPosition(20, 10, rect), { x: 0, y: 0 });
  assert.deepEqual(spotPosition(900, 900, rect), { x: 200, y: 100 });
});
```

- [ ] **Step 2: Run them and watch them fail.**

Run: `node --import tsx --test src/lib/actions/spotlight.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `spotlight.ts`.**

```ts
import { prefersReducedMotion } from "../services/motion";

export interface SpotPoint {
  x: number;
  y: number;
}

export interface SpotRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Pointer position relative to the element's top-left corner, clamped to its box. */
export function spotPosition(clientX: number, clientY: number, rect: SpotRect): SpotPoint {
  return {
    x: Math.min(Math.max(clientX - rect.left, 0), rect.width),
    y: Math.min(Math.max(clientY - rect.top, 0), rect.height),
  };
}

/**
 * Cursor spotlight. Appends a decorative layer to `node` and keeps `--spot-x`
 * and `--spot-y` in sync with the pointer. All drawing is CSS (`.ui-spotlight`
 * in app.css). Mouse and pen only. With reduced motion the position is not
 * tracked, so CSS falls back to a static highlight.
 */
export function spotlight(node: HTMLElement, enabled: boolean = true) {
  const layer = document.createElement("span");
  layer.className = "ui-spotlight-layer";
  layer.setAttribute("aria-hidden", "true");

  let active = enabled;
  let frame = 0;
  let pointer: { x: number; y: number } | null = null;

  function apply(): void {
    frame = 0;
    if (!pointer) return;
    const point = spotPosition(pointer.x, pointer.y, node.getBoundingClientRect());
    node.style.setProperty("--spot-x", `${point.x}px`);
    node.style.setProperty("--spot-y", `${point.y}px`);
  }

  function track(event: PointerEvent): void {
    if (!active || event.pointerType === "touch" || prefersReducedMotion()) return;
    pointer = { x: event.clientX, y: event.clientY };
    if (!frame) frame = requestAnimationFrame(apply);
  }

  function enter(event: PointerEvent): void {
    if (!active || event.pointerType === "touch") return;
    node.dataset.spot = "on";
    track(event);
  }

  function leave(): void {
    delete node.dataset.spot;
  }

  node.classList.add("ui-spotlight");
  node.append(layer);
  node.addEventListener("pointerenter", enter);
  node.addEventListener("pointermove", track);
  node.addEventListener("pointerleave", leave);

  return {
    update(next: boolean = true) {
      active = next;
      if (!active) leave();
    },
    destroy() {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("pointerenter", enter);
      node.removeEventListener("pointermove", track);
      node.removeEventListener("pointerleave", leave);
      layer.remove();
      node.classList.remove("ui-spotlight");
      delete node.dataset.spot;
      node.style.removeProperty("--spot-x");
      node.style.removeProperty("--spot-y");
    },
  };
}
```

- [ ] **Step 4: Run the tests again.** Expected: PASS, 2 tests.

- [ ] **Step 5: Spotlight CSS** (`app.css`, new section at the end of the primitives). Tokens go into the base `:root` block.

```css
  --spotlight-color: var(--color-companion);
  --spotlight-size: 260px;
  --spotlight-strength: 1;
```

```css
/* ── Cursor spotlight (use:spotlight) ── */
:where(.ui-spotlight) {
  position: relative;
}

.ui-spotlight-layer {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--dur-3) var(--ease-out);
  background: radial-gradient(
    var(--spotlight-size) circle at var(--spot-x, 50%) var(--spot-y, 0%),
    color-mix(in srgb, var(--spotlight-color) 10%, transparent),
    transparent 70%
  );
}

.ui-spotlight-layer::before {
  content: "";
  position: absolute;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: radial-gradient(
    calc(var(--spotlight-size) * 0.8) circle at var(--spot-x, 50%) var(--spot-y, 0%),
    color-mix(in srgb, var(--spotlight-color) 70%, transparent),
    transparent 70%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
}

.ui-spotlight[data-spot="on"] > .ui-spotlight-layer {
  opacity: var(--spotlight-strength);
}
```

`:where()` keeps the `position` rule at zero specificity, so a host that is already `absolute`, `fixed`, or `sticky` keeps its own value.

In the Minimal block of `themes.css`: `--spotlight-strength: 0;`.

- [ ] **Step 6: Apply it.** Add `use:spotlight` (import from `../actions/spotlight`) to:
  - the composer container in `InputBox.svelte` (`.input-box`);
  - the card root in `CompanionPresenceCard.svelte`;
  - in `SettingsView.svelte`: `.theme-card`, `.sound-theme-card`, `.locale-card`, speech `.provider-card`, `button.preset-card`, `button.ui-theme-card`;
  - `.health-card` in `SettingsHealthSummary.svelte`;
  - `li.provider-card` in `LlmProvidersSection.svelte` and `.catalog-item` in `ProviderCatalogModal.svelte`;
  - `.locale-card` in `OnboardingFlow.svelte`.

  The layer is appended as the host's last child. For each host, check its styles for `:last-child`, `:only-child`, and `:nth-last-child` selectors on direct children; where one exists, rewrite it so the real last element is still matched (`:nth-last-child(2)`), or skip that host and report it. Do not apply it to message bubbles, banners, the approval rail, or whole form sections.

### Task 5.2: Send animation

**Files:** Modify `InputBox.svelte`.

- [ ] **Step 1: State.** In the function that actually sends (not on disabled or empty input):

```ts
import { prefersReducedMotion } from "../services/motion";

let sendPulse = $state(0);

// inside the send handler, after the message has been accepted:
if (!prefersReducedMotion()) sendPulse += 1;
```

- [ ] **Step 2: Markup.** The ghost is its own element because the send button may be replaced by the stop button at the same moment. Put it inside the composer container, and key both effects on the counter:

```svelte
{#if sendPulse > 0}
  {#key sendPulse}
    <span class="send-ghost" aria-hidden="true">
      <!-- the same icon component and name the send button uses -->
    </span>
  {/key}
{/if}
```

The ring must restart on every send. A CSS animation restarts only when its name changes, so alternate between two classes by the parity of the counter:

```svelte
<div class="input-box" class:sent-a={sendPulse % 2 === 1} class:sent-b={sendPulse > 0 && sendPulse % 2 === 0}>
```

- [ ] **Step 3: Styles.** Position `.send-ghost` over the send button (same corner offsets the button has inside the composer).

```css
.send-ghost {
  position: absolute;
  pointer-events: none;
  color: var(--color-accent);
  animation: send-launch var(--dur-4) var(--ease-standard) forwards;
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

.input-box.sent-a {
  animation: composer-sent-a var(--dur-4) var(--ease-out);
}

.input-box.sent-b {
  animation: composer-sent-b var(--dur-4) var(--ease-out);
}

@keyframes composer-sent-a {
  from {
    outline: 2px solid color-mix(in srgb, var(--color-accent) 55%, transparent);
    outline-offset: 0;
  }
  to {
    outline: 2px solid transparent;
    outline-offset: 8px;
  }
}

@keyframes composer-sent-b {
  from {
    outline: 2px solid color-mix(in srgb, var(--color-accent) 55%, transparent);
    outline-offset: 0;
  }
  to {
    outline: 2px solid transparent;
    outline-offset: 8px;
  }
}
```

Two identical keyframes with different names make the browser restart the ring on consecutive sends. The ring is an outline, so the composer's own `box-shadow` and focus ring are untouched. If `.input-box` already runs an animation (the `spring-in` cold start), make sure the ring class does not cancel it during the first 700 ms; if it would, apply the ring classes to an inner wrapper instead.

### Task 5.3: Theme switch (TDD)

**Files:** Create `src/lib/services/theme-transition.ts`, `src/lib/services/theme-transition.test.ts`; Modify `src/app.css`, `SettingsView.svelte`.

- [ ] **Step 1: Write the failing test.**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { revealRadius } from "./theme-transition";

test("revealRadius reaches the farthest corner", () => {
  assert.equal(revealRadius({ x: 0, y: 0 }, 300, 400), 500);
  assert.equal(revealRadius({ x: 300, y: 400 }, 300, 400), 500);
  assert.equal(revealRadius({ x: 150, y: 200 }, 300, 400), 250);
});
```

- [ ] **Step 2: Run it and watch it fail.**

Run: `node --import tsx --test src/lib/services/theme-transition.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `theme-transition.ts`.**

```ts
import { tick } from "svelte";
import { dur, prefersReducedMotion } from "./motion";

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

/** Radius of a circle centred on `origin` that covers the whole viewport. */
export function revealRadius(origin: ThemeTransitionOrigin, width: number, height: number): number {
  const dx = Math.max(origin.x, width - origin.x);
  const dy = Math.max(origin.y, height - origin.y);
  return Math.ceil(Math.hypot(dx, dy));
}

/** Click position, or the centre of the control for keyboard activation. */
export function originFromEvent(event: MouseEvent): ThemeTransitionOrigin {
  const target = event.currentTarget;
  if (event.detail === 0 && typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
    const rect = target.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: event.clientX, y: event.clientY };
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
};

/**
 * Runs `apply` (which switches the theme attributes) inside a view transition.
 * With an origin the new theme spreads as a circle from that point; without
 * one it cross-fades. Falls back to a plain `apply()` when the API is missing
 * or motion is reduced.
 */
export function runThemeTransition(
  apply: () => void,
  origin: ThemeTransitionOrigin | null = null,
): void {
  if (typeof document === "undefined") {
    apply();
    return;
  }
  const doc = document as ViewTransitionDocument;
  if (typeof doc.startViewTransition !== "function" || prefersReducedMotion()) {
    apply();
    return;
  }

  const root = document.documentElement;
  root.dataset.themeTransition = origin ? "reveal" : "fade";
  let applied = false;
  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition(async () => {
      applied = true;
      apply();
      await tick();
    });
  } catch {
    delete root.dataset.themeTransition;
    if (!applied) apply();
    return;
  }

  if (origin) {
    const radius = revealRadius(origin, window.innerWidth, window.innerHeight);
    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${origin.x}px ${origin.y}px)`,
              `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
            ],
          },
          {
            duration: dur("--dur-4"),
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
  }

  transition.finished
    .catch(() => {})
    .finally(() => {
      delete root.dataset.themeTransition;
    });
}
```

- [ ] **Step 4: Run the test again.** Expected: PASS, 1 test.

- [ ] **Step 5: CSS** (`app.css`, new section).

```css
/* ── Theme switch (View Transitions API) ── */
:root[data-theme-transition]::view-transition-old(root),
:root[data-theme-transition]::view-transition-new(root) {
  animation-duration: var(--dur-4);
  animation-timing-function: var(--ease-standard);
}

:root[data-theme-transition="reveal"]::view-transition-old(root),
:root[data-theme-transition="reveal"]::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}
```

- [ ] **Step 6: Hook it up** (`SettingsView.svelte`, `selectUiTheme` near lines 547-554 and its call sites near line 1911). Pass the click event through and wrap the code that applies the preview:

```ts
import { originFromEvent, runThemeTransition } from "../services/theme-transition";

function selectUiTheme(theme: UiTheme, event?: MouseEvent) {
  runThemeTransition(
    () => {
      // the existing body of selectUiTheme, unchanged
    },
    event ? originFromEvent(event) : null,
  );
}
```

```svelte
onclick={(event) => selectUiTheme(theme.id, event)}
```

Keep the parameter and property names the file already uses. Wrap the light/dark/system selection the same way, without an origin (it comes from a radio `change` event), so it cross-fades. Startup, save, and discard paths stay untouched and instant.

### Task 5.4: Companion orb colour

**Files:** Modify `src/app.css`, `StatusBar.svelte` (orb rules near lines 517-564), `CompanionPresenceCard.svelte`.

- [ ] **Step 1: Register the property** (`app.css`, top level, not inside a rule).

```css
@property --orb-color {
  syntax: "<color>";
  inherits: true;
  initial-value: transparent;
}
```

- [ ] **Step 2: Use it.** On the orb element in `StatusBar.svelte` and on the aura/avatar ring in `CompanionPresenceCard.svelte`:

```css
  --orb-color: var(--color-companion);
  transition: --orb-color var(--dur-4) var(--ease-standard);
```

Append the `--orb-color` transition to the element's existing `transition` list instead of replacing it. Inside that element's own rules and pseudo-elements, replace `var(--color-companion)` with `var(--orb-color)` wherever it appears in a gradient or shadow written in the component. Tokens derived at `:root` (`--shadow-companion`, `--color-companion-ring`) cannot follow the local property: leave them, and make sure the element transitions `box-shadow` and `border-color` so those blend through ordinary transitions. Browsers without `@property` keep the current instant switch.

- [ ] **Step 3: Phase gate.** `npm run check`, `npm run lint`, `npm test`. Expected: baseline counts plus 3 new passing tests.

- [ ] **Step 4: Commit (orchestrator).**

```bash
git add src/app.css src/themes.css src/lib/actions/spotlight.ts src/lib/actions/spotlight.test.ts src/lib/services/theme-transition.ts src/lib/services/theme-transition.test.ts src/lib/components
git commit -m "feat(ui): cursor spotlight, send animation and animated theme switch"
```

Phases 4 and 5 run in parallel. The orchestrator stages by explicit path so each phase lands in its own commit.

---

## Phase 6 — Aurora refresh

**Files:** Modify `src/themes.css` (new Aurora block at the top, before the Minimal block), `src/App.svelte` (grain layer inside the Aurora decor layer).

This phase is visual. Work against screenshots: run the Phase 0 harness for `aurora` light and dark (scenes `chat-messages`, `chat-streaming`, `settings-appearance`, `dialog`) before and after each step, and look at the images.

Selectors used in this phase:

```css
/* Token overrides: must beat :root and :root[data-theme="dark"] in app.css. */
:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"]) { }
:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"])[data-theme="dark"] { }
@media (prefers-color-scheme: dark) {
  :root:is(:not([data-ui-theme]), [data-ui-theme="aurora"])[data-theme="system"] { }
}

/* Rules on shared classes: zero-specificity prefix, so component styles still win. */
:where(:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"])) .glass-panel { }
```

- [ ] **Step 1: Shadows.** Read the current values of `--shadow-1`, `--shadow-2`, `--shadow-3` for light and dark in `app.css`. In the Aurora token blocks redefine each as two layers: a tight contact shadow (`0 1px 2px`, alpha about 0.08 light / 0.40 dark) plus a wide ambient shadow (blur 2.5 to 3 times the current one, alpha about 0.10 light / 0.45 dark). In light mode tint the ambient layer with `color-mix(in srgb, var(--color-accent) 8%, <current shadow colour>)`. Provide light, dark, and system-dark blocks with the three selectors above.

- [ ] **Step 2: Edge light.** Define the token and apply it to the generic glass surfaces without touching `position`:

```css
:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"]) {
  --aurora-edge:
    inset 1px 1px 0 var(--edge-light),
    inset -1px -1px 0 color-mix(in srgb, var(--color-accent) 22%, transparent);
}

:where(:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"])) :is(.glass-panel, .ui-card) {
  box-shadow: var(--aurora-edge), var(--shadow-2);
  backdrop-filter: blur(var(--blur)) saturate(1.35);
  -webkit-backdrop-filter: blur(var(--blur)) saturate(1.35);
}

:where(:root:is(:not([data-ui-theme]), [data-ui-theme="aurora"])) dialog[open] {
  box-shadow: var(--aurora-edge), var(--shadow-3);
}
```

- [ ] **Step 3: Gradient ring on the composer and assistant bubbles.** Find the global hooks other themes use for these in `themes.css` (search the Cyberpunk block for the composer and bubble selectors) and reuse them. On each host, pick a pseudo-element the component does not already use (check the component's `<style>` for `::before` and `::after`), then:

```css
  content: "";
  position: absolute;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(
    135deg,
    var(--edge-light),
    transparent 40%,
    transparent 60%,
    color-mix(in srgb, var(--color-accent) 55%, transparent)
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
  opacity: 0.7;
  transition: opacity var(--dur-2) var(--ease-out);
```

The host needs `position: relative` if it is static. On the composer raise the ring to `opacity: 1` on `:focus-within`. If both pseudo-elements of a host are taken, skip the ring there and report it.

- [ ] **Step 4: User bubble.** In the Aurora block: background `var(--aurora-gradient)`, `box-shadow: inset 0 1px 0 color-mix(in srgb, white 28%, transparent), 0 8px 24px color-mix(in srgb, var(--color-accent) 28%, transparent)`. Then measure the contrast of the bubble text against the lightest and darkest stop of the gradient (in the page: read the computed colours, compute the WCAG ratio). It must be at least 4.5 : 1 in light and dark. If it is not, darken the gradient stops with `color-mix(in srgb, <stop> 85%, black)` until it is, and report the final ratios.

- [ ] **Step 5: Grain.** In `App.svelte`, inside the element that holds the Aurora background layers (the three `aurora-breathe` blobs, near lines 464-505), add one static layer:

```svelte
<div class="aurora-grain" aria-hidden="true"></div>
```

```css
.aurora-grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.035;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
```

No blend mode, no animation. It must be visible only while the Aurora decor layer is displayed.

- [ ] **Step 6: Phase gate.** `npm run check`, `npm run lint`, `npm test`. Then capture Aurora light, dark, and system-dark with the harness and compare with "before".

- [ ] **Step 7: Commit (orchestrator).**

```bash
git add src/themes.css src/App.svelte
git commit -m "feat(theme): refresh aurora glass, edges, bubbles and grain"
```

---

## Phase 7 — Theme sweep and final verification

- [ ] **Step 1: Capture "after"** for all eight themes with the Phase 0 harness into `ui-shots\after\`.
- [ ] **Step 2: Compare.** For the seven non-Aurora themes, every difference from "before" must be explained by a shared change of Phases 1-5 (states, transitions caught mid-flight, spotlight). Unexplained differences are regressions: fix them in the phase's files and note the fix.
- [ ] **Step 3: System dark.** Compare `aurora` with `data-theme="system"` plus dark colour scheme against `data-theme="dark"`: shadows, footnote colour, and edge light must now match (Task 2A Step 7).
- [ ] **Step 4: Reduced motion.** Run the harness once with `data-reduce-motion="true"` and once with Playwright `reducedMotion: "reduce"`. Check: no spotlight tracking, no theme reveal, steady caret, bubbles visible immediately.
- [ ] **Step 5: Full checks.**

Run: `npm run check`, `npm run lint`, `npm test`, `npm run format:check:src`
Expected: no new findings against the baseline.

Run: `cargo check` in `src-tauri`
Expected: no Rust file changed in this plan, so this is the mandatory run from AGENTS.md. The worktree has no `target/` directory, so it is a cold build. If it fails for an environment reason (missing sidecar binaries or `dist/`), report the exact error instead of working around it.

- [ ] **Step 6: Commit fixes (orchestrator),** one commit, only if Step 2-4 changed anything.

```bash
git add <the files changed by the sweep>
git commit -m "fix(ui): theme sweep after polish round"
```

- [ ] **Step 7: Hand over.** Tell the user what to try in `npm run tauri dev`: theme switch, send a message, hover the composer and the settings cards, open and close panels, toggle "reduce motion".
