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
 * and `--spot-y` on that layer in sync with the pointer. They are written on
 * the layer, not on `node`: only the layer and its pseudo-elements read them,
 * so a pointer frame restyles the layer alone instead of the host's whole
 * subtree. All drawing is CSS (`.ui-spotlight` in app.css). Mouse and pen only.
 * With reduced motion the position is not tracked, so CSS falls back to a
 * static highlight.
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
    layer.style.setProperty("--spot-x", `${point.x}px`);
    layer.style.setProperty("--spot-y", `${point.y}px`);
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
    // A frame that is still queued would write a position after the pointer left.
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pointer = null;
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
      leave();
      node.removeEventListener("pointerenter", enter);
      node.removeEventListener("pointermove", track);
      node.removeEventListener("pointerleave", leave);
      layer.remove();
      node.classList.remove("ui-spotlight");
    },
  };
}
