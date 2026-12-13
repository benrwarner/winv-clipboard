#!/usr/bin/env bash
set -euo pipefail

UUID=winv-clipboard@local
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"
cd "$(dirname "$0")"

command -v gnome-shell >/dev/null || { echo "GNOME Shell not found: this needs Ubuntu's default GNOME desktop." >&2; exit 1; }

rm -rf "$DEST"
mkdir -p "$DEST"
cp -r extension/. "$DEST/"
glib-compile-schemas "$DEST/schemas"

# GNOME binds Super+V to the notification list; free it (Super+M still opens notifications).
gsettings set org.gnome.shell.keybindings toggle-message-tray "['<Super>m']"

gsettings set org.gnome.shell disable-user-extensions false
enabled=$(gsettings get org.gnome.shell enabled-extensions)
if [[ $enabled != *"'$UUID'"* ]]; then
  if [[ $enabled == "@as []" || $enabled == "[]" ]]; then
    gsettings set org.gnome.shell enabled-extensions "['$UUID']"
  else
    gsettings set org.gnome.shell enabled-extensions "${enabled%]}, '$UUID']"
  fi
fi

echo "Installed to $DEST"
if [[ ${XDG_SESSION_TYPE:-} == wayland ]]; then
  echo "Log out and back in once to load it, then press Super+V."
else
  echo "Press Alt+F2, type r, Enter (or log out and back in), then press Super+V."
fi
