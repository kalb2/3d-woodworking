// Must stay first: @peculiar/x509 pulls in tsyringe, which needs the Reflect
// metadata polyfill before it loads (Worker, Vite config/dev plugin, tests).
import 'reflect-metadata';
import { X509Certificate } from '@peculiar/x509';
import { importX509, jwtVerify } from 'jose';
import { APPLE_ROOT_CA_G3_DER } from './appleRootCaG3.ts';
import { PLUS_PRODUCT_IDS, PLUS_PRODUCT_LIFETIME, type PlusProductId } from '../plus/products.ts';
import { APPLE_AUDIENCE } from './types.ts';

export class StoreKitJwsError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface StoreKitTransactionPayload {
  bundleId?: string;
  productId?: string;
  environment?: string;
  expiresDate?: number;
  revocationDate?: number;
  signedTransactionInfo?: string;
  type?: string;
}

export interface VerifiedPlusEntitlement {
  productId: PlusProductId;
  lifetime: boolean;
  expiresAt: number | null;
  environment: string;
}

export interface VerifyStoreKitOptions {
  allowXcode?: boolean;
  now?: number;
  bundleId?: string;
}

function b64urlToBytes(value: string): Uint8Array {
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4));
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return b64ToBytes(b64);
}

/** Copy into a standalone buffer for @peculiar/x509 typings. */
function bytesForCert(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readJwtHeader(jws: string): { alg?: string; x5c?: string[] } {
  const parts = jws.split('.');
  if (parts.length !== 3) throw new StoreKitJwsError('jws_invalid', 'That purchase receipt is not a valid signed transaction.');
  try {
    return JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0]))) as { alg?: string; x5c?: string[] };
  } catch {
    throw new StoreKitJwsError('jws_invalid', 'That purchase receipt could not be read.');
  }
}

async function verifyCertificateChain(x5c: string[]): Promise<X509Certificate> {
  if (x5c.length < 2) {
    throw new StoreKitJwsError('jws_invalid', 'Apple’s certificate chain on that receipt was incomplete.');
  }
  const leaf = new X509Certificate(bytesForCert(b64ToBytes(x5c[0])));
  const intermediate = new X509Certificate(bytesForCert(b64ToBytes(x5c[1])));
  const root = new X509Certificate(bytesForCert(APPLE_ROOT_CA_G3_DER));

  if (!(await intermediate.verify({ publicKey: root.publicKey }))) {
    throw new StoreKitJwsError('jws_invalid', 'Apple’s intermediate certificate did not chain to Apple Root CA G3.');
  }
  if (!(await leaf.verify({ publicKey: intermediate.publicKey }))) {
    throw new StoreKitJwsError('jws_invalid', 'The App Store receipt certificate chain was invalid.');
  }
  return leaf;
}

async function verifyJwtSignature(jws: string, leaf: X509Certificate): Promise<StoreKitTransactionPayload> {
  if (readJwtHeader(jws).alg !== 'ES256') {
    throw new StoreKitJwsError('jws_invalid', 'Only ES256 signed App Store receipts are accepted.');
  }
  const pem = leaf.toString('pem');
  const key = await importX509(pem, 'ES256');
  const { payload } = await jwtVerify(jws, key, { algorithms: ['ES256'] });
  return payload as StoreKitTransactionPayload;
}

/** Map a verified StoreKit transaction payload to Plus fields (unit-testable). */
export function plusEntitlementFromPayload(
  payload: StoreKitTransactionPayload,
  options: VerifyStoreKitOptions = {},
): VerifiedPlusEntitlement {
  const now = options.now ?? Date.now();
  const bundleId = options.bundleId ?? APPLE_AUDIENCE;
  const allowXcode = Boolean(options.allowXcode);

  if (payload.bundleId !== bundleId) {
    throw new StoreKitJwsError('jws_invalid', 'That purchase is for a different app.');
  }

  const env = payload.environment ?? '';
  if (env === 'Xcode' && !allowXcode) {
    throw new StoreKitJwsError('jws_invalid', 'Xcode test purchases are not accepted on the cloud server.');
  }
  if (env !== 'Sandbox' && env !== 'Production' && !(env === 'Xcode' && allowXcode)) {
    throw new StoreKitJwsError('jws_invalid', 'That purchase environment is not allowed.');
  }

  const productId = payload.productId ?? '';
  if (!PLUS_PRODUCT_IDS.includes(productId as PlusProductId)) {
    throw new StoreKitJwsError('jws_invalid', 'That product is not Workbench Plus.');
  }

  if (payload.revocationDate != null && payload.revocationDate <= now) {
    throw new StoreKitJwsError('purchase_revoked', 'That purchase was revoked.');
  }

  const lifetime = productId === PLUS_PRODUCT_LIFETIME;
  if (lifetime) {
    return { productId: productId as PlusProductId, lifetime: true, expiresAt: null, environment: env };
  }

  const expiresAt = payload.expiresDate ?? null;
  if (expiresAt == null) {
    throw new StoreKitJwsError('jws_invalid', 'That subscription receipt did not include an expiry.');
  }
  if (expiresAt <= now) {
    throw new StoreKitJwsError('purchase_expired', 'That subscription has expired.');
  }

  return {
    productId: productId as PlusProductId,
    lifetime: false,
    expiresAt,
    environment: env,
  };
}

async function decodeVerifiedPayload(jws: string, options: VerifyStoreKitOptions): Promise<StoreKitTransactionPayload> {
  const header = readJwtHeader(jws);
  if (options.allowXcode && header.x5c == null) {
    // Xcode / unsigned local configs: payload only, no chain (dev server only).
    const parts = jws.split('.');
    if (parts.length !== 3) throw new StoreKitJwsError('jws_invalid', 'That purchase receipt is not valid.');
    try {
      return JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))) as StoreKitTransactionPayload;
    } catch {
      throw new StoreKitJwsError('jws_invalid', 'That purchase receipt could not be read.');
    }
  }

  const x5c = header.x5c;
  if (!x5c?.length) {
    throw new StoreKitJwsError('jws_invalid', 'That App Store receipt was missing its certificate chain.');
  }

  const leaf = await verifyCertificateChain(x5c);
  let payload = await verifyJwtSignature(jws, leaf);
  if (typeof payload.signedTransactionInfo === 'string') {
    payload = await decodeVerifiedPayload(payload.signedTransactionInfo, options);
  }
  return payload;
}

/** Verify a StoreKit 2 signed transaction JWS and return Workbench Plus entitlement fields. */
export async function verifyStoreKitTransactionJws(
  signedTransaction: string,
  options: VerifyStoreKitOptions = {},
): Promise<VerifiedPlusEntitlement> {
  const trimmed = signedTransaction.trim();
  if (!trimmed) throw new StoreKitJwsError('jws_required', 'A signed App Store transaction is required.');
  const payload = await decodeVerifiedPayload(trimmed, options);
  return plusEntitlementFromPayload(payload, options);
}