/**
 * Reload into a new app version as soon as its service worker takes over,
 * instead of waiting for a second launch. Never reloads over a half-typed message.
 */

/** True while any visible text field holds text the user would lose on reload. */
function hasUnsavedText(): boolean {
  return [...document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input[type="text"], input:not([type])')].some(
    (el) => el.value.trim() !== '',
  );
}

export function autoUpdate(reg: ServiceWorkerRegistration): void {
  const sw = navigator.serviceWorker;
  // First install also fires controllerchange: nothing new to reload into.
  if (!sw.controller) return;

  let pending = false;
  const tryReload = () => {
    if (pending && !hasUnsavedText()) window.location.reload();
  };
  sw.addEventListener('controllerchange', () => {
    pending = true;
    tryReload();
    // Composer busy: retry once it is cleared (sent or deleted).
    if (pending) setInterval(tryReload, 2000);
  });

  // A long-open app checks for a new version each time it comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
  });
}
