import { onStoreTransactionUpdated } from './iap';
import { usePlusStore } from './usePlusStore';

/**
 * Keeps Plus current while the app is open: re-reads StoreKit when the app returns to the
 * foreground and when StoreKit reports a transaction update. Bursts are debounced into one read.
 * It only reads current entitlements; it never calls restorePurchases().
 */
export function startPlusAutoRefresh(debounceMs = 800): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void usePlusStore.getState().refreshQuietly();
    }, debounceMs);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') schedule();
  };
  document.addEventListener('visibilitychange', onVisibility);
  const stopUpdates = onStoreTransactionUpdated(schedule);
  return () => {
    if (timer) clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    stopUpdates();
  };
}
