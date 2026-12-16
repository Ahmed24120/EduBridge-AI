/**
 * Emergency exit of the offline mode (PLAN-OFFLINE §4.3 point 6): `/?reset-offline=1`.
 * It removes the service worker and ONLY its own caches (`ngsw:…`), then loads the site again from
 * the network. The student's saved lessons, words, mistakes and conversations (localStorage and
 * IndexedDB) are never touched.
 */
export function resetOfflineRequested(search: string): boolean {
  return new URLSearchParams(search).has('reset-offline');
}

export async function resetOffline(): Promise<void> {
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(registrations.map((registration) => registration.unregister()));
  } catch {
    /* nothing to remove, or the browser refuses: the caches below are still cleared */
  }
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('ngsw:')).map((name) => caches.delete(name)));
  } catch {
    /* no Cache Storage here */
  }
}
