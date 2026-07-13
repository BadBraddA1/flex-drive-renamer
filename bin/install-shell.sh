#!/usr/bin/env bash
# Install flexdr + /flexdr (macOS / zsh)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOCAL_BIN="${HOME}/.local/bin"
ZSHENV="${HOME}/.zshenv"

mkdir -p "$LOCAL_BIN"
ln -sfn "$ROOT/bin/flexdr" "$LOCAL_BIN/flexdr"
chmod +x "$ROOT/bin/flexdr" "$ROOT/bin/install-shell.sh"

MARKER="# flex-drive-renamer flexdr"
if [[ -f "$ZSHENV" ]] && grep -qF "$MARKER" "$ZSHENV"; then
  echo "Shell functions already present in $ZSHENV"
else
  cat >> "$ZSHENV" <<EOF

$MARKER
function flexdr() {
  "\$HOME/.local/bin/flexdr" "\$@"
}
function '/flexdr'() {
  "\$HOME/.local/bin/flexdr" "\$@"
}
function flexdrive() {
  "\$HOME/.local/bin/flexdr" "\$@"
}
function '/flexdrive'() {
  "\$HOME/.local/bin/flexdr" "\$@"
}
EOF
  echo "Added flexdr / flexdrive slash commands to $ZSHENV"
fi

ln -sfn "$LOCAL_BIN/flexdr" "$LOCAL_BIN/flexdrive"

echo "Done. Open a new terminal tab, then try: /flexdr --help  (or /flexdrive)"
