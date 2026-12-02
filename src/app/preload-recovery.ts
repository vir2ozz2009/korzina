const reloadKey = "korzina:preload-reloaded";

export function installPreloadRecovery() {
  window.addEventListener("vite:preloadError", (event) => {
    try {
      if (window.sessionStorage.getItem(reloadKey)) return;
      // Write before reloading. Keep the flag for this tab's session so a second
      // missing chunk cannot loop, even if the next document also fails to load.
      window.sessionStorage.setItem(reloadKey, "1");
    } catch {
      // Without persistent session storage we cannot safely guard a reload.
      return;
    }
    event.preventDefault();
    window.location.reload();
  });
}
