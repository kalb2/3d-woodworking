#!/bin/sh
# Upload dSYMs for the App target and embedded frameworks (e.g. Sentry.framework) to Sentry.
# Release archives only. Requires SENTRY_AUTH_TOKEN in the environment (never commit it).

set -eu

if [ "${CONFIGURATION:-}" != "Release" ]; then
  exit 0
fi

if [ -z "${SENTRY_AUTH_TOKEN:-}" ]; then
  echo "warning: SENTRY_AUTH_TOKEN is not set; skipping Sentry dSYM upload."
  exit 0
fi

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "${SCRIPT_DIR}/../../.." && pwd)"
SENTRY_CLI="${REPO_ROOT}/node_modules/@sentry/cli/bin/sentry-cli"

if [ ! -x "$SENTRY_CLI" ]; then
  echo "warning: sentry-cli not found at ${SENTRY_CLI}. Run npm install at the repo root."
  exit 0
fi

DSYM_DIR="${DWARF_DSYM_FOLDER_PATH:-}"
if [ -z "$DSYM_DIR" ] || [ ! -d "$DSYM_DIR" ]; then
  echo "warning: DWARF_DSYM_FOLDER_PATH is empty or missing; nothing to upload."
  exit 0
fi

export SENTRY_ORG="${SENTRY_ORG:-k24-0o}"
export SENTRY_PROJECT="${SENTRY_PROJECT:-the-workbench}"

echo "Uploading dSYMs from ${DSYM_DIR} to Sentry (${SENTRY_ORG}/${SENTRY_PROJECT})…"
"$SENTRY_CLI" debug-files upload --include-sources "$DSYM_DIR"