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
