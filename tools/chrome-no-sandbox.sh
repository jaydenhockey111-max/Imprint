#!/bin/sh
# Container helper: Chromium refuses to start as root without --no-sandbox.
# Used as CHROME_PATH for the Taste skill checker. Dev/QA only; never shipped.
exec /opt/pw-browsers/chromium --no-sandbox "$@"
