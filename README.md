# Win+V Clipboard History for Ubuntu

Windows-style clipboard history on **Super+V** (the Windows key + V) for Ubuntu's GNOME desktop.
Press Super+V, pick something you copied earlier, and it's pasted straight into the app you were using.

## Features

- **Super+V** opens a flyout at your mouse with everything you've copied, newest first.
- **Paste with a click or the keyboard:** arrow to an item and press **Enter**.
- **Pin** items to keep them across logouts and "Clear all". Unpinned history clears on logout, like Windows.
- **Delete** single items, or **Clear all** at once.
- Keeps the last 25 items, plus any you've pinned.
- **Skips secrets:** passwords copied from password managers that mark them (KeePassXC, Bitwarden and others) are not recorded.
- **Works in terminals:** pastes with Ctrl+Shift+V there automatically.
- Works on Wayland and X11. No extra packages: it's a small GNOME Shell extension.

## Requirements

| | |
|---|---|
| OS | Ubuntu 25.04 or newer (or any Linux with GNOME Shell 48, 49 or 50) |
| Desktop | GNOME, Ubuntu's default desktop |
| Packages | `git` to download it. Everything else (`gsettings`, `glib-compile-schemas`, `gnome-extensions`) ships with Ubuntu. |

Check your GNOME version with:

```bash
gnome-shell --version
```

## Install

```bash
git clone https://github.com/benrwarner/winv-clipboard.git
cd winv-clipboard
./install.sh
```

Then **log out and back in once**. On Wayland, GNOME only loads new extensions at login. After that, press **Super+V**.

What the installer does:

1. Copies the extension to `~/.local/share/gnome-shell/extensions/winv-clipboard@local`.
2. Turns it on for your user. No `sudo` is needed.
3. Moves GNOME's "show notifications" shortcut from Super+V to **Super+M**, so Super+V is free.

To update, run `git pull && ./install.sh` and log out and back in.

## Keyboard shortcuts

| Key | Action |
|---|---|
| Super+V | Open or close clipboard history |
| ↑ / ↓ | Move between items |
| Enter | Paste the selected item |
| Delete | Remove the selected item |
| Tab | Move to the pin / delete / Clear all buttons |
| Esc | Close |

## Change the shortcut

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/winv-clipboard@local/schemas \
  set org.gnome.shell.extensions.winv-clipboard toggle-history "['<Super><Shift>v']"
```

## Uninstall

```bash
./uninstall.sh
```

This removes the extension and gives Super+V back to notifications. Log out and back in to finish.

## Troubleshooting

- **Super+V does nothing:** run `gnome-extensions info winv-clipboard@local`. It should say `State: ACTIVE`. If it says the extension doesn't exist, you haven't logged out and back in since installing.
- **Errors:** `journalctl -b -o cat /usr/bin/gnome-shell | grep -A2 winv`
- **An app doesn't paste:** the extension pastes by typing Ctrl+V (Ctrl+Shift+V in terminals). An app with a different paste shortcut won't respond. The item is still on your clipboard, so paste it by hand.

## Limitations

- Text only. No images or files.
- No emoji, GIF or symbol tabs, and no cloud sync.
- The flyout opens at the mouse rather than at the text cursor. GNOME doesn't tell extensions where the text cursor is.

## How it works

- [`extension/history.js`](extension/history.js) holds the history rules: de-duplication, the 25-item cap, pinning. It has no GNOME dependencies.
- [`extension/extension.js`](extension/extension.js) handles the GNOME side:
  - watches the clipboard,
  - registers the shortcut,
  - draws the flyout,
  - and pastes by setting the clipboard and typing the paste shortcut through a virtual keyboard.

Pinned items are stored in GSettings (`org.gnome.shell.extensions.winv-clipboard pinned`). Nothing is written to disk otherwise.

## Development

```bash
gjs -m tests/history.test.js                  # history logic tests
./install.sh                                  # then log out and back in to load changes
journalctl -f -o cat /usr/bin/gnome-shell     # live shell log
```
