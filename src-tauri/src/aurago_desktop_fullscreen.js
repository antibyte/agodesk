// Use the same Fullscreen API as the AuraGo taskbar so its toggle stays in sync.
if (window === window.top) {
  // Capture before the desktop's document handler maximizes an individual app.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const active = document.fullscreenElement;
      if (event.key !== "F11" && !(event.key === "Escape" && active)) return;
      if (!document.fullscreenEnabled || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const action = active
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      action.catch(() => {}); // The webview may already have handled Escape.
    },
    { capture: true },
  );
}
