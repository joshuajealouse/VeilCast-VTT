export function registerServiceWorker(onUpdate) {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;

  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname.toLowerCase())) {
    navigator.serviceWorker.getRegistrations()
      .then(registrations => Promise.all(registrations.map(registration => registration.unregister())))
      .catch(error => console.error('Could not unregister the local service worker.', error));
    return;
  }

  addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('../../../sw.js', import.meta.url)).then(reg => {
      reg.addEventListener('updatefound', () => {
        const installingWorker = reg.installing;
        if (!installingWorker) return;
        installingWorker.addEventListener('statechange', () => {
          if (installingWorker.state === 'installed' && navigator.serviceWorker.controller)
            onUpdate();
        });
      });
    }).catch(() => {});
  });
}
