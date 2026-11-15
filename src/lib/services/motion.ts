import { get } from "svelte/store";
import { settings } from "../stores/settings";

export function applyReduceMotionSetting(enabled: boolean): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.setAttribute("data-reduce-motion", enabled ? "true" : "false");
}

export function initMotionSettingsSync(): () => void {
  applyReduceMotionSetting(get(settings).reduceMotion);
  return settings.subscribe((next) => {
    applyReduceMotionSetting(next.reduceMotion);
  });
}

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
