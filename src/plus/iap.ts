import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE, type Product, type Transaction } from '@capgo/native-purchases';
import {
  PLUS_PRODUCT_IDS,
  PLUS_PRODUCT_LIFETIME,
  PLUS_PRODUCT_MONTHLY,
  PLUS_PRODUCT_YEARLY,
  type PlusProductId,
} from './products';
import type { PlusSnapshot } from './entitlements';

export interface PlusProductQuote {
  id: PlusProductId;
  title: string;
  description: string;
  price: string;
  /** Raw price for sorting; undefined when StoreKit has not loaded yet. */
  priceAmount?: number;
}

const WEB_PLUS_KEY = 'workbench_plus_web_v1';

function readWebPlus(): PlusSnapshot | null {
  if (Capacitor.isNativePlatform()) return null;
  try {
    const raw = localStorage.getItem(WEB_PLUS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlusSnapshot;
  } catch {
    return null;
  }
}

function writeWebPlus(snapshot: PlusSnapshot | null) {
  if (Capacitor.isNativePlatform()) return;
  if (!snapshot) localStorage.removeItem(WEB_PLUS_KEY);
  else localStorage.setItem(WEB_PLUS_KEY, JSON.stringify(snapshot));
}

/** True when Apple revoked the transaction (refund or developer issue). */
function isRevoked(tx: Transaction): boolean {
  return Boolean(tx.revocationDate);
}

/** A subscription only counts while its current period has not ended. */
function subscriptionExpiry(tx: Transaction, now: number): number | null {
  if (tx.isActive === false) return null;
  const expiry = tx.expirationDate ? Date.parse(tx.expirationDate) : NaN;
  if (!Number.isFinite(expiry) || expiry <= now) return null;
  return expiry;
}

function plusJwsRank(tx: Transaction, now: number): number {
  if (!tx.productIdentifier || !PLUS_PRODUCT_IDS.includes(tx.productIdentifier as PlusProductId)) return 0;
  const jws = tx.jwsRepresentation?.trim();
  if (!jws) return 0;
  if (isRevoked(tx)) return 0;
  if (tx.productIdentifier === PLUS_PRODUCT_LIFETIME) return 3;
  if (subscriptionExpiry(tx, now) == null) return 0;
  return 2;
}

/** Best StoreKit 2 signed transaction JWS for Workbench Plus (lifetime wins). */
export function pickBestPlusSignedTransaction(transactions: Transaction[], now = Date.now()): string | null {
  let best: { rank: number; jws: string } | null = null;
  for (const tx of transactions) {
    const rank = plusJwsRank(tx, now);
    if (!rank) continue;
    const jws = tx.jwsRepresentation!.trim();
    if (!best || rank > best.rank) best = { rank, jws };
  }
  return best?.jws ?? null;
}

/**
 * Reads what this Apple ID is entitled to right now. This never calls restorePurchases(): that
 * can pop an Apple ID sign-in prompt, so only the explicit Restore buttons use it. A failed read
 * throws so a flaky store call cannot be mistaken for "no Plus".
 */
async function allPlusTransactions(): Promise<Transaction[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const [subs, inapp] = await Promise.all([
    NativePurchases.getPurchases({ productType: PURCHASE_TYPE.SUBS, onlyCurrentEntitlements: true }),
    NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true }),
  ]);
  return [...(subs.purchases ?? []), ...(inapp.purchases ?? [])];
}

export async function bestPlusSignedTransaction(): Promise<string | null> {
  return pickBestPlusSignedTransaction(await allPlusTransactions());
}

/** Plus from StoreKit transactions: revoked (refunded) ones never count; subscriptions need a future expiry. */
export function snapshotFromTransactions(transactions: Transaction[], now = Date.now()): PlusSnapshot {
  let lifetime = false;
  let expiresAt: number | null = null;
  for (const tx of transactions) {
    if (!tx.productIdentifier || !PLUS_PRODUCT_IDS.includes(tx.productIdentifier as PlusProductId)) continue;
    if (isRevoked(tx)) continue;
    if (tx.productIdentifier === PLUS_PRODUCT_LIFETIME) {
      lifetime = true;
      continue;
    }
    const expiry = subscriptionExpiry(tx, now);
    if (expiry != null && (!expiresAt || expiry > expiresAt)) expiresAt = expiry;
  }
  return { lifetime, expiresAt };
}

export async function loadStoreProducts(): Promise<PlusProductQuote[]> {
  if (!Capacitor.isNativePlatform()) {
    return [
      { id: PLUS_PRODUCT_MONTHLY, title: 'Monthly', description: 'Billed monthly', price: '$4.99' },
      { id: PLUS_PRODUCT_YEARLY, title: 'Yearly', description: '7-day free trial, then billed yearly', price: '$39.99' },
      { id: PLUS_PRODUCT_LIFETIME, title: 'Lifetime', description: 'One-time purchase', price: '$79.99' },
    ];
  }
  const { products } = await NativePurchases.getProducts({ productIdentifiers: [...PLUS_PRODUCT_IDS] });
  return products
    .filter((p): p is Product & { identifier: PlusProductId } =>
      PLUS_PRODUCT_IDS.includes(p.identifier as PlusProductId))
    .map((p) => ({
      id: p.identifier as PlusProductId,
      title: p.title || p.identifier,
      description: p.description || '',
      price: p.priceString || '',
      priceAmount: typeof p.price === 'number' ? p.price : undefined,
    }));
}

export async function refreshPlusFromStore(): Promise<PlusSnapshot> {
  if (!Capacitor.isNativePlatform()) {
    const web = readWebPlus();
    return web ?? { lifetime: false, expiresAt: null };
  }
  return snapshotFromTransactions(await allPlusTransactions());
}

export interface PlusPurchaseOutcome {
  snapshot: PlusSnapshot;
  signedTransaction: string | null;
}

export async function purchasePlusProduct(productId: PlusProductId): Promise<PlusPurchaseOutcome> {
  if (!Capacitor.isNativePlatform()) {
    const snapshot: PlusSnapshot = productId === PLUS_PRODUCT_LIFETIME
      ? { lifetime: true, expiresAt: null }
      : { lifetime: false, expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000 };
    writeWebPlus(snapshot);
    return { snapshot, signedTransaction: null };
  }
  const type = productId === PLUS_PRODUCT_LIFETIME ? PURCHASE_TYPE.INAPP : PURCHASE_TYPE.SUBS;
  const transaction = await NativePurchases.purchaseProduct({ productIdentifier: productId, productType: type });
  const refreshed = await refreshPlusFromStore();
  const fromPurchase = transaction.jwsRepresentation?.trim() ?? null;
  const signedTransaction = fromPurchase ?? (await bestPlusSignedTransaction());
  if (transaction.productIdentifier === PLUS_PRODUCT_LIFETIME) {
    return { snapshot: { lifetime: true, expiresAt: null }, signedTransaction };
  }
  return { snapshot: refreshed, signedTransaction };
}

/**
 * The only place restorePurchases() is called. Use it from explicit "Restore Purchases" buttons;
 * launch, purchase, and foreground refreshes just read current entitlements.
 */
export async function restorePlusPurchases(): Promise<PlusSnapshot> {
  if (Capacitor.isNativePlatform()) await NativePurchases.restorePurchases().catch(() => undefined);
  return refreshPlusFromStore();
}

/** Calls `onChange` when StoreKit reports a transaction change (renewal, refund, purchase elsewhere). Returns an unsubscribe. */
export function onStoreTransactionUpdated(onChange: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void NativePurchases.addListener('transactionUpdated', () => onChange())
    .then((h) => {
      if (removed) void h.remove();
      else handle = h;
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    if (handle) void handle.remove();
    handle = null;
  };
}

export async function openManageSubscriptions(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await NativePurchases.manageSubscriptions();
}

/** Dev-only: toggle Plus in the browser for tests. */
export function devSetWebPlus(active: boolean) {
  writeWebPlus(active ? { lifetime: true, expiresAt: null } : { lifetime: false, expiresAt: null });
}