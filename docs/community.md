# Community public plans (Phase 1)

Signed-in users can publish a project as a **public plan** (title, short description, full project payload, and a lightweight preview snapshot). Anyone can browse the feed while signed out. Makers can remove their own plans. Viewers can report plans, block makers, and contact support from the Community tab (Apple guideline 1.2).

Phase 2 (not in this cut) adds paid featured creator plans via Apple IAP price tiers, locked previews, and Stripe Connect payouts. The schema already has nullable `price_tier`, `featured`, and `visibility` for that work.

## API

Prefix: `/api/v1` (same Worker as account sync)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/community/plans` | optional | Newest public plans (`?featured=1` for curated featured) |
| GET | `/community/plans/mine` | bearer | Plans you published |
| GET | `/community/plans/:id` | optional | Plan detail + project payload |
| POST | `/community/plans` | bearer | Publish `{ title, description, project }` |
| DELETE | `/community/plans/:id` | bearer | Remove your plan |
| POST | `/community/plans/:id/report` | optional | `{ reason }` — auto-hides after 5 reports |
| PATCH | `/community/plans/:id/moderation` | admin bearer | `{ visibility?, featured? }` |
| POST | `/community/blocks` | bearer | `{ accountId }` hide a maker's plans |
| DELETE | `/community/blocks/:accountId` | bearer | Unblock |
| PUT | `/community/plans/:id/preview` | bearer | 3D preview image (JPEG/WebP, owner) |
| POST | `/community/plans/:id/photos` | bearer | Build photo upload (owner, max 6) |
| DELETE | `/community/plans/:id/photos/:photoId` | bearer | Remove a build photo |
| PUT | `/community/plans/:id/photos/order` | bearer | Reorder photos |
| POST | `/community/plans/:id/photos/:photoId/report` | optional | Report a build photo |
| GET | `/community/media/*` | optional | Serve an R2 image with cache headers |

Limits: title 80 chars, description 500 chars, payload 500,000 chars. Titles/descriptions cannot include URLs or blocked words. Publish: 10 per account per 15 minutes. Reports: 20 per actor per 15 minutes.

Admin accounts: set Worker secret `COMMUNITY_ADMIN_ACCOUNT_IDS` to a comma-separated list of account ids (from `GET /me` after sign-in).

## Database

Migrations:

- `worker/migrations/0002_community_plans.sql` — plans, reports, blocks
- `worker/migrations/0003_community_media.sql` — `preview_image_key`, `community_plan_photos`, photo reports

Images live in R2 (`workbench-community`), not D1. The Worker binding is `COMMUNITY_MEDIA` in `worker/wrangler.toml`.

`community_plans` columns reserved for Phase 2:

- `creator_id` — payout owner
- `price_tier` — nullable Apple IAP tier id
- `featured` — admin-curated spotlight
- `visibility` — `public` \| `hidden` \| `removed`

## Deploy (Kalb-Mini)

Review the migration and Worker changes first. **Do not apply the migration or deploy until this PR is merged** unless you are intentionally shipping Community.

From the repo root, with Wrangler 4 logged in:

**One-time (per Cloudflare account):** create the public Community media bucket if it does not exist yet:

```sh
npx wrangler r2 bucket create workbench-community --config worker/wrangler.toml
```

Apply D1 migrations (includes `0003_community_media.sql` after merge):

```sh
npx wrangler d1 migrations apply workbench --remote --config worker/wrangler.toml
```

Then deploy without dropping existing Worker vars (there is no `[vars]` block in `wrangler.toml`):

```sh
npx wrangler deploy --config worker/wrangler.toml --keep-vars
```

Optional moderation secret:

```sh
npx wrangler secret put COMMUNITY_ADMIN_ACCOUNT_IDS
# paste one or more account uuids, comma-separated
```

iOS builds still need `VITE_SYNC_API_URL` in `.env.production` pointing at the Worker origin (see `docs/account-sync.md`).

## Dev smoke test

1. `npm run dev` (or `npm run dev:host` for two devices)
2. Profile → create account on both devices if needed
3. Editor → Share → **Publish to Community**
4. Community tab → open copy / preview; use ••• → Report or Block on another account's plan
5. Community → **Import a share payload** (secondary action) still imports JSON locally without publishing

## App surfaces

- **Community tab**: public feed, featured (only when curated plans exist), **My published plans** when signed in, support link, import behind a disclosure
- **Share sheet**: **Publish to Community** (replaces the old cloud stub and on-device publish shortcut)