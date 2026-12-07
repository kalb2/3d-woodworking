/** App Store Connect in-app purchase product identifiers (bundle com.k24corp.workbench). */

export const PLUS_PRODUCT_MONTHLY = 'com.k24corp.workbench.plus.monthly' as const;
export const PLUS_PRODUCT_YEARLY = 'com.k24corp.workbench.plus.yearly' as const;
export const PLUS_PRODUCT_LIFETIME = 'com.k24corp.workbench.plus.lifetime' as const;

export const PLUS_PRODUCT_IDS = [
  PLUS_PRODUCT_MONTHLY,
  PLUS_PRODUCT_YEARLY,
  PLUS_PRODUCT_LIFETIME,
] as const;

export type PlusProductId = (typeof PLUS_PRODUCT_IDS)[number];

/** Approved list prices for docs / paywall copy (actual charge uses App Store localization). */
export const PLUS_LIST_PRICES = {
  monthlyUsd: 4.99,
  yearlyUsd: 39.99,
  lifetimeUsd: 79.99,
  yearlyTrialDays: 7,
} as const;

export const PLUS_SUBSCRIPTION_GROUP_ID = 'workbench_plus';