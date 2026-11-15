/**
 * Remembers the element that had focus when `node` mounted and gives focus
 * back when `node` is destroyed, unless the user moved focus elsewhere.
 * Place it BEFORE `use:focusTrap` so it sees the trigger, not the trapped element.
 */
export function restoreFocus(node: HTMLElement) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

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
