# UX & Conversion Leap Audit

## Audit Summary
Audited the full day-1 user journey in `kalb2/3d-woodworking`:
- **Home → New Project:** Previously asked only for Name and Units, then dropped the user onto a single 12"×12"×12" `Box`.
- **Home → Templates:** Contains abstract primitive shapes (`Starter Box`, `Board Stack`, `Dowel and Ball`, `Sheet and Strips`, `Open Frame`, `Beveled Slab`) rather than real woodworking projects.
- **Cut List & Shopping List (`CutListDrawer`):** Already strong—includes dimensional lumber stick packing (8/10/12 ft), 4×8 sheet nesting with yield %, hardware counts, cost estimator, and Plus-gated Sheet Layout, Cut Layout, and CSV export. However, `Build plans (PDF)` was only reachable in the editor `•••` menu, not inside the Cut List itself.
- **Parametric Generators (`src/generators/modules.ts`):** Powerful real woodworking builders (`Base cabinet`, `Upper cabinet`, `Bookshelf`, `Window bench`) already existed, but were buried inside the editor's Add menu and unreachable from New Project.

## Single Biggest UX & Conversion Gap
**The Blank-Box Cold Start.** Most day-1 woodworkers never get past the starter cube to build a multi-part project—which means they never experience The Workbench's strongest differentiator (instant lumber/sheet shopping lists, cut lists, and cost estimates) and never naturally reach the Plus moments of value (sheet layout diagrams, stick cut layouts, CSV export, and shop-ready Build Plans PDF).

## What Was Built (`ux/quick-start-project-wizard`)
1. **Parametric Quick-Start Engine (`src/quickstart/quickStartProjects.ts`):**
   - 3 new zero-overlap, floor-grounded woodworking generators using real surfaced lumber dimensions: **Shop Workbench** (2×4 Pine frame & 3/4" Plywood top + optional lower shelf), **Table** (hardwood top, 4 legs, 4 aprons), and **Raised Bed** (stacked 2×6 courses + interior 2×4 corner posts).
   - Surfaces 4 existing parametric cabinet/shelving modules (**Bookshelf**, **Base Cabinet**, **Upper Cabinet**, **Window Bench**) with full joinery and hardware metadata, plus **Blank**.
   - Real-time `summarizeQuickStart()` powered by the app's actual cut-list, stick-packing, sheet-nesting, hardware, and cost engines.
2. **Quick-Start Project Wizard in `NewProjectSheet.tsx`:**
   - Clean, labeled project picker grid (2-col phone / 4-col tablet) with progressive disclosure (dimensions and live shop summary collapse cleanly when `Blank` is chosen).
   - Live dimension controls using `LengthField` (respecting `in / ft / cm / mm`) and instant shop summary showing part count, lumber/sheets to buy, hardware count, and estimated cost before opening the 3D editor.
   - Preserves LiDAR room scan option and exact 3-project free limit (`fourth_project` paywall).
3. **One-Tap `Plans PDF` in `CutListDrawer.tsx`:**
   - Places a labeled `Plans PDF` button beside `CSV` inside the Cut List header (hidden when canvas is empty—no disabled ghost button), gated by `canExportCutList` at the exact moment of value.

## Product Rules & Plus Boundaries Verified
- No unlabeled icon buttons, no disabled ghost buttons, no clutter, no nagging on launch.
- Properties (bottom left), Add (bottom right), single `•••` menu, on-device Describe it, and 3D export hold are untouched.
- Plus pricing and tier gates are completely unchanged.
