# Monetization

## Workbench Plus (Apple IAP)

**Free:** full editor, up to 3 projects, Community browse/share (sign-in), LiDAR room scan, cut list on screen, 5 on-device **Describe it** uses.

**Plus (Apple IAP):** unlimited projects, cloud sync/backup, cut-list export / build plans / sheet layouts, unlimited Describe it (cloud AI when enabled in a future build).

Prices (USD list): monthly $4.99, yearly $39.99 (7-day trial on yearly), lifetime $79.99. Product identifiers and ASC steps: **`docs/app-store-plus.md`**.

Implementation: `@capgo/native-purchases` (StoreKit 2), entitlement logic in `src/plus/`, paywall in `src/components/plus/PaywallSheet.tsx`. Server gate: `worker/migrations/0004_plus_entitlement.sql` + sync handler (deploy separately).

There is no website checkout or Stripe for digital goods on iOS.

## Community creators (later)

Phase 2 may add paid featured creator plans via Apple IAP price tiers. Schema already has nullable `price_tier`, `featured`, and `visibility`.