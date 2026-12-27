/**
 * Registers the PWA Service Worker strictly in production builds using a
 * document-relative URL so GitHub Pages project subpaths (`/bvm-liga/`) work cleanly.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI).toString();
    navigator.serviceWorker
      .register(swUrl)
      .catch(() => {
        // Fail silently in private/restricted browsers where SW registration is blocked
      });
  });
}
