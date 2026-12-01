# Sentry (The Workbench iOS)

Native crashes and performance data go to **Sentry** org `k24-0o`, project `the-workbench`. JavaScript errors from the iOS WebView use the same project via `src/native/jsErrors.ts` (envelope API). Native setup is in `ios/App/App/AppDelegate.swift` (`sentry-cocoa` via Swift Package Manager).

## How the SDK is linked

The Xcode target depends on the **`Sentry-Dynamic`** SPM product (not the pre-built static `Sentry` product). Both use `import Sentry`. Dynamic linking embeds `Sentry.framework` in the app and ships matching `Sentry.framework.dSYM` slices in the archive, which fixes TestFlight / `xcodebuild -exportArchive` errors such as “The archive did not include a dSYM for the Sentry.framework”.

The static `Sentry` product is smaller at launch but does not produce a separate framework dSYM; Xcode still warns during symbol upload. For readable stack frames inside the SDK on Sentry’s side, either upload framework dSYMs (dynamic) or rely on symbols merged into `App.app.dSYM` (static).

Capacitor and plugins are built from source via `CapApp-SPM`; their debug info is included in the main app dSYM when `DEBUG_INFORMATION_FORMAT = dwarf-with-dsym` (Release).

## Release build settings

| Scope | Configuration | `DEBUG_INFORMATION_FORMAT` |
| --- | --- | --- |
| Project | Debug | `dwarf` |
| Project | Release | `dwarf-with-dsym` |
| App target | Release | `dwarf-with-dsym` |

## Automatic dSYM upload (Release archives)

A **Run Script** build phase at the end of the App target runs `ios/App/scripts/upload-dsyms-to-sentry.sh` on **Release** builds only.

| Variable | Purpose |
| --- | --- |
| `SENTRY_AUTH_TOKEN` | Required for upload. Create under Sentry → Settings → Auth Tokens. Do not commit or check into Xcode. |
| `SENTRY_ORG` | Optional; defaults to `k24-0o`. |
| `SENTRY_PROJECT` | Optional; defaults to `the-workbench`. |

If the token is missing, the script prints a warning and **exits 0** so local and CI builds without secrets still succeed.

`sentry-cli` comes from the repo devDependency `@sentry/cli`. Run `npm install` at the repo root before archiving on the Mac.

### Setting the token when archiving

**Xcode (interactive):** Edit Scheme → Archive → Pre-actions or post-actions, or export `SENTRY_AUTH_TOKEN` in the shell before opening Xcode:

```sh
export SENTRY_AUTH_TOKEN='…'   # from Sentry; never commit
open ios/App/App.xcodeproj
```

**`xcodebuild` (CLI):**

```sh
export SENTRY_AUTH_TOKEN='…'
xcodebuild archive \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -archivePath /tmp/Workbench.xcarchive
```

The upload phase runs during the archive build and sends everything under `DWARF_DSYM_FOLDER_PATH` (app + embedded frameworks).

Manual upload after the fact (same org/project):

```sh
sentry-cli debug-files upload --org k24-0o --project the-workbench \
  /path/to/Your.xcarchive/dSYMs
```

## Verify dSYMs before TestFlight

After archiving, confirm UUIDs match the binaries:

```sh
ARCHIVE="/path/to/App.xcarchive"

# App binary
dwarfdump --uuid "${ARCHIVE}/Products/Applications/App.app/App"

# App dSYM
dwarfdump --uuid "${ARCHIVE}/dSYMs/App.app.dSYM/Contents/Resources/DWARF/App"

# Sentry (dynamic product only)
dwarfdump --uuid "${ARCHIVE}/Products/Applications/App.app/Frameworks/Sentry.framework/Sentry"
dwarfdump --uuid "${ARCHIVE}/dSYMs/Sentry.framework.dSYM/Contents/Resources/DWARF/Sentry"
```

Each pair (binary + dSYM) should list the same UUID. If `Sentry.framework.dSYM` is missing from `dSYMs/`, confirm the package product is **Sentry-Dynamic** and that the archive configuration is **Release**.

Then export to TestFlight:

```sh
xcodebuild -exportArchive \
  -archivePath /path/to/App.xcarchive \
  -exportOptionsPlist ExportOptions.plist \
  -exportPath /tmp/export \
  -allowProvisioningUpdates
```

Symbol upload warnings for `Sentry.framework` should be gone when the matching dSYM is present.

## Confirm symbolicated crashes

1. Install a TestFlight build.
2. Trigger a test crash (or use Sentry’s test API from a debug menu if you add one).
3. In Sentry → Issues, open the event and confirm frames show Swift/ObjC method names, not only addresses.

## Privacy

`sendDefaultPii` is off in `AppDelegate.swift`. See `docs/app-store-readiness.md` for App Store privacy labels.