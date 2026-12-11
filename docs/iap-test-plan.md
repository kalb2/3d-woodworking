# IAP test plan

Workbench Plus is App Store In-App Purchase. Product ids and ASC setup: **`docs/app-store-plus.md`**.

Digital goods (Plus, cloud sync, paid exports) stay inside IAP — no web checkout for the iOS app. See `docs/monetization.md`.

## Before device testing

- [ ] Products created in App Store Connect for bundle id `com.k24corp.workbench` (see product table in `docs/app-store-plus.md`)
- [ ] Yearly product has a **7-day free trial** introductory offer; monthly and lifetime do not
- [ ] Xcode scheme uses `ios/App/App/Products.storekit` for local StoreKit Testing (or Sandbox Apple ID on device)
- [ ] Production iOS build includes `@capgo/native-purchases` (included after `npm install` + `npm run build:ios`)

## Scenarios (Sandbox or StoreKit Testing)

| Scenario | Expect |
|----------|--------|
| Purchase monthly | Plus unlocks; cloud sync works; exports work |
| Purchase yearly with trial | Trial starts; Plus active; disclosure matches paywall |
| Purchase lifetime | Plus permanent on Apple ID; Manage Subscription still opens Apple settings |
| Restore | Same entitlements on a new install, no second charge |
| Lapsed subscription | Plus closes on next StoreKit refresh; projects on device stay editable; 4th project / export / sync show paywall |
| Free tier | 3 projects, on-screen cut list, 5 Describe it uses, Community with sign-in |

The sync Worker treats the account `plus_*` fields as the server-side gate for `GET`/`PUT` `/projects`. The app refreshes from StoreKit and posts `POST /api/v1/plus/entitlement` with `{ "signedTransaction": "<JWS>" }` after purchase or restore. Unsigned product-id bodies are rejected (`jws_required`).

## Manual QA hooks in the app

- Paywall: 4th project, export cut list / PDF, sheet layout toggle, cloud sync, 6th Describe it attempt (after 5 free)
- Profile + editor **•••**: Restore Purchases, Manage Subscription
- Paywall footer: Terms of Use, Privacy Policy, auto-renew disclosure

## Not allowed

- Web paywall, Stripe, or “subscribe on our site” inside the iOS app
- Deleting local projects when Plus lapses