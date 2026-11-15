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
  ready: Promise<unknown>;
  finished: Promise<unknown>;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
};

/** The transition that owns `data-theme-transition` right now (a newer one replaces an older one). */
let currentTransition: ViewTransitionLike | null = null;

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
  const previousMode = root.dataset.themeTransition;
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
    if (previousMode) root.dataset.themeTransition = previousMode;
    else delete root.dataset.themeTransition;
    if (!applied) apply();
    return;
  }
  currentTransition = transition;

  // `ready` rejects when the transition is skipped (a newer switch, a hidden window), so it always
  // needs a handler, also for the cross-fade that has nothing to do once it is ready.
  transition.ready
    .then(() => {
      if (!origin) return;
      const radius = revealRadius(origin, window.innerWidth, window.innerHeight);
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

  transition.finished
    .catch(() => {})
    .finally(() => {
      // A second switch during the first one skips the first; its cleanup must not end the second.
      if (currentTransition !== transition) return;
      currentTransition = null;
      delete root.dataset.themeTransition;
    });
}
