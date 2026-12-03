// Registers the app-shell service worker in production builds only (dev would cache stale modules).
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app works without it; nothing to tell the user.
    });
  });
}
