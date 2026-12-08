import { create } from 'zustand';
import { isPlusActive, plusFromAccount, type PlusSnapshot } from './entitlements';
import {
  bestPlusSignedTransaction,
  loadStoreProducts,
  purchasePlusProduct,
  refreshPlusFromStore,
  restorePlusPurchases,
  type PlusProductQuote,
} from './iap';
import type { PlusProductId } from './products';
import { pushPlusEntitlement, readStoredSession, writeStoredSession } from '../sync/client';
import { useAccountStore } from '../state/useAccountStore';
import type { Account } from '../sync/types';

interface PlusState {
  initialized: boolean;
  loading: boolean;
  purchasing: PlusProductId | null;
  restoring: boolean;
  lastError: string | null;
  local: PlusSnapshot;
  products: PlusProductQuote[];
  init: () => Promise<void>;
  refresh: () => Promise<void>;
  buy: (productId: PlusProductId) => Promise<boolean>;
  restore: () => Promise<boolean>;
}

function mergeSnapshots(local: PlusSnapshot, account: PlusSnapshot): PlusSnapshot {
  const localActive = isPlusActive(local);
  const accountActive = isPlusActive(account);
  if (localActive) return local;
  if (accountActive) return account;
  return { lifetime: false, expiresAt: null };
}

export const usePlusStore = create<PlusState>((set, get) => ({
  initialized: false,
  loading: false,
  purchasing: null,
  restoring: false,
  lastError: null,
  local: { lifetime: false, expiresAt: null },
  products: [],

  init: async () => {
    if (get().initialized) return;
    set({ loading: true, lastError: null });
    try {
      const [products, local] = await Promise.all([
        loadStoreProducts().catch(() => [] as PlusProductQuote[]),
        refreshPlusFromStore(),
      ]);
      const account = plusFromAccount(useAccountStore.getState().account);
      set({
        initialized: true,
        loading: false,
        products,
        local: mergeSnapshots(local, account),
      });
    } catch (error) {
      set({
        initialized: true,
        loading: false,
        lastError: error instanceof Error ? error.message : 'Could not load purchases.',
      });
    }
  },

  refresh: async () => {
    set({ loading: true, lastError: null });
    try {
      const local = await refreshPlusFromStore();
      const account = plusFromAccount(useAccountStore.getState().account);
      set({ local: mergeSnapshots(local, account), loading: false });
    } catch (error) {
      set({
        loading: false,
        lastError: error instanceof Error ? error.message : 'Could not refresh purchases.',
      });
    }
  },

  buy: async (productId) => {
    set({ purchasing: productId, lastError: null });
    try {
      const { snapshot: local, signedTransaction } = await purchasePlusProduct(productId);
      set({ local, purchasing: null });
      const token = useAccountStore.getState().token;
      if (token && signedTransaction) {
        await pushSignedPlusEntitlementToServer(token, signedTransaction).catch(() => undefined);
      }
      return true;
    } catch (error) {
      set({
        purchasing: null,
        lastError: error instanceof Error ? error.message : 'Purchase did not complete.',
      });
      return false;
    }
  },

  restore: async () => {
    set({ restoring: true, lastError: null });
    try {
      const local = await restorePlusPurchases();
      const account = plusFromAccount(useAccountStore.getState().account);
      const merged = mergeSnapshots(local, account);
      set({ local: merged, restoring: false });
      const token = useAccountStore.getState().token;
      if (token && isPlusActive(merged)) {
        await syncPlusEntitlementToServer(token).catch(() => undefined);
      }
      return isPlusActive(merged);
    } catch (error) {
      set({
        restoring: false,
        lastError: error instanceof Error ? error.message : 'Restore did not complete.',
      });
      return false;
    }
  },
}));

/** Vitest / browser dev: treat Plus as active without StoreKit. */
export function grantPlusForTests(active = true) {
  usePlusStore.setState({
    initialized: true,
    local: active ? { lifetime: true, expiresAt: null } : { lifetime: false, expiresAt: null },
  });
}

export function workbenchPlusActive(now = Date.now()): boolean {
  const local = usePlusStore.getState().local;
  const account = plusFromAccount(useAccountStore.getState().account);
  return isPlusActive(mergeSnapshots(local, account), now);
}

export async function pushSignedPlusEntitlementToServer(token: string, signedTransaction: string): Promise<Account> {
  const { account } = await pushPlusEntitlement(token, { signedTransaction });
  useAccountStore.setState({ account });
  writeStoredSessionFromAccount(token, account);
  applyServerPlus(account);
  return account;
}

async function syncPlusEntitlementToServer(token: string): Promise<void> {
  const signedTransaction = await bestPlusSignedTransaction();
  if (!signedTransaction) return;
  await pushSignedPlusEntitlementToServer(token, signedTransaction);
}

/** Signed-in: send the best StoreKit JWS so the server records Plus before cloud sync. */
export async function syncPlusEntitlementToServerIfPossible(token: string): Promise<boolean> {
  try {
    await syncPlusEntitlementToServer(token);
    return true;
  } catch {
    return false;
  }
}

function writeStoredSessionFromAccount(token: string, account: Account) {
  const stored = readStoredSession();
  if (stored?.token === token) writeStoredSession({ token, account });
}

/** Call after sign-in when /me returns Plus fields from the server. */
export function applyServerPlus(account: Parameters<typeof plusFromAccount>[0]) {
  const server = plusFromAccount(account);
  const { local } = usePlusStore.getState();
  usePlusStore.setState({ local: mergeSnapshots(local, server) });
}