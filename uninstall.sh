#!/usr/bin/env bash
set -euo pipefail

UUID=winv-clipboard@local

gnome-extensions disable "$UUID" 2>/dev/null || true
enabled=$(gsettings get org.gnome.shell enabled-extensions)
gsettings set org.gnome.shell enabled-extensions "$(sed -E "s/,? *'$UUID'//; s/\[, */[/" <<<"$enabled")"
rm -rf "$HOME/.local/share/gnome-shell/extensions/$UUID"
gsettings reset org.gnome.shell.keybindings toggle-message-tray   # Super+V opens notifications again

echo "Uninstalled. Log out and back in to finish."
