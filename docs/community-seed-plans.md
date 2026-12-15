# Community seed plans

`src/community/seed/seedPlans.ts` holds 24 original starter plans for the Community feed. Nothing has been uploaded. They live in the repo only.

## Format

Each plan uses the same shape Community already stores. `POST /api/v1/community/plans` takes `{ title, description, project }` (see `src/sync/community/handler.ts`), and `project` is a normal `FurnitureProject` (`src/types/furniture.ts`), the same object the editor saves, syncs and exports as JSON.

- **Parts** are `FurnitureObject`s built like `src/catalog/templates.ts`. Each one has `shape: 'board'` with `defaultBoardOptions()` (or `'cylinder'` for dowels and pegs), a `PRESET_WOOD_MATERIALS` finish, and `visible: true`.
- **Units** are inches (`unit: 'in'`). `length` runs along X, `height` along Y (up) and `width` along Z. A position is the center of the part. Every plan sits on the floor (y = 0).
- **Stock** uses real lumber sizes: 1x boards are 3/4" thick, 2x boards are 1 1/2", and 4x4s are 3 1/2". Widths are 1 1/2", 2 1/2", 3 1/2", 5 1/2", 7 1/4", 9 1/4" and 11 1/4", unless a part is ripped narrower. Plywood is 3/4", 1/2" or 1/4". Hardwood parts (cutting board strips, sled runners, pegs) are milled to size.
- **Joinery:** `seedPlanProject()` adds a butt joint (`Joint`, `type: 'butt'`, `depth: 0`, `extended: 0`) for every pair of touching parts. It finds the pairs with `pairContact()`, the same check the Join sheet uses. Each plan sets how those joints are held: `glue`, `screws` or `glue-screws`. Some parts also carry board options: roundovers, a rounded top on the kids table, and screwdriver holes in the cleat-wall rack.
- **Seed-only fields:** `difficulty` and `tags` have no Community column yet, so they stay in the seed file.
- **Ids** are stable: `proj_<plan id>`, `seed_<plan id>_<n>` for parts and `seed_<plan id>_j<n>` for joints. Timestamps are fixed at `SEED_EPOCH`. Importing a plan gives it fresh ids anyway.

Helpers:

- `seedPlanProject(plan)` returns the `FurnitureProject`.
- `seedPlanPublishBody(plan)` returns the exact publish body.
- `seedPlanMeta(plan)` returns the title, description, a featured flag, difficulty and tags.

## Checks

`src/community/seed/seedPlans.test.ts` checks every plan for the following:

- It passes `validatePlanText` (80/500 character limits, no links, no blocked words) and stays under the payload limit.
- It survives `importProjectData` (the file/share import path) with every part and joint kept, and `importedPartOk` accepts every part.
- It has a non-empty cut list (`generateCutList`) with positive sizes.
- It uses real lumber and plywood sizes, no part is over 8 ft, and plywood fits within a 4x8 sheet.
- It sits on the floor, no two parts overlap, and every part connects to the floor through parts it touches (nothing floats).
- Every joint passes `fitCheck` as `fits`.

## Plans

1. Weekend 2x4 Workbench
2. Upright 2x4 Sawhorse
3. Two-Step Kitchen Stool
4. Simple 1x12 Bookshelf
5. Hidden-Cleat Floating Shelf
6. Porch Planter Box
7. 4x8 Raised Garden Bed
8. Backyard 2x4 Bench
9. Peg Coat Rack with Hat Shelf
10. Three-Tier Shoe Rack
11. 2x4 and Plywood Garage Shelves
12. Table Saw Crosscut Sled
13. Kids Play Table
14. Open Plywood Nightstand
15. Two-Tone Cutting Board
16. Slatted Storage Crate
17. French Cleat Tool Wall Starter
18. Five-Piece Plywood Desk
19. 6 ft Harvest Table
20. Pine Tool Tote
21. Entryway Bench with Shoe Shelf
22. 4 ft Firewood Rack
23. Two-Tier Plant Stand
24. Rolling Under-Bed Box

## Loading them into Community later (not done)

None of this has been run.

1. Pick or create the account that will own the plans. A "The Workbench" maker account is one option. `community_plans.creator_id` must point to a real `accounts` row.
2. Pick one of two ways to load them:
   - **API:** sign in as that account and send `POST /api/v1/community/plans` once per plan with `seedPlanPublishBody(plan)`. Publishing allows 10 per account per 15 minutes, so send them in batches or wait between batches.
   - **D1:** generate `INSERT INTO community_plans (id, creator_id, title, description, payload, preview_json, published_at, updated_at, visibility, featured)` rows. Here `payload` is `JSON.stringify(project)` and `preview_json` is `JSON.stringify(buildPreviewFromProject(project))`. Review them before applying with `wrangler d1 execute workbench --remote`.
3. If you want them curated, set `featured` with `PATCH /community/plans/:id/moderation`. This needs an id listed in `COMMUNITY_ADMIN_ACCOUNT_IDS`.
4. Preview images: the feed falls back to a client thumbnail when `preview_image_key` is empty. To store real previews, render each plan once in the app and `PUT /community/plans/:id/preview`.
