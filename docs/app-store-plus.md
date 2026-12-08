# Workbench Plus (App Store Connect)

Bundle id: `com.k24corp.workbench`

## In-app purchase products to create

Create a subscription group named **Workbench Plus** (`workbench_plus` in the local StoreKit file). Add:

| Product ID | Type | Price (USD) | Notes |
|------------|------|-------------|--------|
| `com.k24corp.workbench.plus.monthly` | Auto-renewable subscription | $4.99 / month | No intro offer |
| `com.k24corp.workbench.plus.yearly` | Auto-renewable subscription | $39.99 / year | **7-day free trial** introductory offer (yearly only) |
| `com.k24corp.workbench.plus.lifetime` | Non-consumable | $79.99 | One-time |

Localized display names can mirror the StoreKit config in `ios/App/App/Products.storekit`.

## Local / simulator testing

1. In Xcode, open **Products.storekit** and assign it under the scheme’s **Run → Options → StoreKit Configuration**.
2. Use a Sandbox Apple ID on device, or StoreKit Testing in Xcode for the simulator.
3. See `docs/iap-test-plan.md` for purchase / restore / lapse scenarios.

## Server

After deploy, run D1 migration `worker/migrations/0004_plus_entitlement.sql` on database `workbench`.

The sync Worker gates `GET`/`PUT` `/api/v1/projects` on Plus. After purchase or restore, the app posts the StoreKit 2 signed transaction JWS (`transaction.jwsRepresentation` from `@capgo/native-purchases`) to `POST /api/v1/plus/entitlement`. The Worker verifies the JWS (x5c chain to Apple Root CA G3, bundle id, product id, environment, expiry, revocation) before updating `plus_*` on the account—no App Store Connect API key is required.

## Paywall placement (app)

- Fourth project (new, duplicate, template, room scan)
- Cut list CSV / build plans export and sheet layout toggles
- Cloud sync (save device to account, sync now, background sync)
- After the free Describe it taste (`5` on-device generations)

Profile and editor **•••** menus include **Restore Purchases** and **Manage Subscription**.