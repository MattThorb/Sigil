/**
 * Service worker registration and update notice.
 * A new version waits until you tap "Update", so nothing reloads mid-edit.
 * Checks for a new version when the app is reopened or focused (at most once a minute)
 * and every 30 minutes while open
 * (iOS home-screen apps otherwise only check on a full restart).
 */
import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

let ready = false;
const subs = new Set<() => void>();

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    ready = true;
    subs.forEach((fn) => fn());
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    let lastCheck = Date.now();
    const check = () => {
      if (!navigator.onLine || reg.installing || Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      reg.update().catch(() => {});
    };
    setInterval(check, 30 * 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    // Desktop: clicking back into the window doesn't change visibility, so check on focus too.
    window.addEventListener('focus', check);
  },
});

/** Switch to the waiting version and reload. */
export function applyUpdate() {
  void updateSW(true);
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => ready,
  );
}
