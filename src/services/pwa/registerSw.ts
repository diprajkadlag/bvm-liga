import { resolveFetchUrl } from '../../utils/assetUrl';

/**
 * Registers the PWA Service Worker strictly in production builds using
 * `resolveFetchUrl` so both GitHub Pages subpaths (`/bvm-liga/`) and root
 * custom domains (`liga.1-bv-muelheim.de/`) work cleanly.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    const swUrl = resolveFetchUrl('sw.js');
    navigator.serviceWorker
      .register(swUrl)
      .then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void reg.update().catch(() => {
              // Ignore offline update check errors
            });
          }
        });
      })
      .catch(() => {
        // Fail silently in private/restricted browsers where SW registration is blocked
      });
  });
}
