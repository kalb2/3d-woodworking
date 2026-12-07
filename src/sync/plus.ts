import type { Account } from './types.ts';

export function accountHasPlus(account: Account, now = Date.now()): boolean {
  if (account.plusLifetime) return true;
  if (account.plusExpiresAt != null && account.plusExpiresAt > now) return true;
  return false;
}

export const PLUS_REQUIRED_ERROR = 'Workbench Plus is required for cloud sync.';
export const PLUS_REQUIRED_CODE = 'plus_required';