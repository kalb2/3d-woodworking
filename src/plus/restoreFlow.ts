import { usePaywallStore } from './usePaywallStore';
import { usePlusNotice } from './usePlusNotice';
import { usePlusStore } from './usePlusStore';

export type RestoreResult = 'restored' | 'none' | 'error';

/** Explicit Restore button: restore, then say what happened and close the paywall when Plus came back. */
export async function restorePlusWithFeedback(): Promise<RestoreResult> {
  const { restore } = usePlusStore.getState();
  const found = await restore();
  const notice = usePlusNotice.getState();
  if (found) {
    usePaywallStore.getState().close();
    notice.show('Plus restored');
    return 'restored';
  }
  if (usePlusStore.getState().lastError) {
    notice.show('Could not restore purchases. Try again.');
    return 'error';
  }
  notice.show('No purchases to restore.');
  return 'none';
}
