import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {ensureActorVisibleInScrollView} from 'resource:///org/gnome/shell/misc/animationUtils.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {History} from './history.js';

// Terminals paste with Ctrl+Shift+V instead of Ctrl+V.
const TERMINAL_RE = /terminal|kgx|ptyxis|console|alacritty|kitty|wezterm|tilix|terminator|foot|xterm|konsole|ghostty/i;
// Password managers (KeePassXC, Bitwarden…) tag secrets with this; never record them.
const PASSWORD_HINT = 'x-kde-passwordManagerHint';
const PREVIEW_CHARS = 200;

export default class WinVClipboard extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._history = new History(this._settings.get_strv('pinned'));
        // Created up front (as GNOME's on-screen keyboard does): a brand-new device can drop its first keys.
        const backend = global.stage.context?.get_backend() ?? Clutter.get_default_backend();
        this._keyboard = backend.get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);

        this._selection = global.display.get_selection();
        this._ownerId = this._selection.connect('owner-changed', (_sel, type, source) => {
            if (type !== Meta.SelectionType.SELECTION_CLIPBOARD || !source)
                return;
            if (source.get_mimetypes().includes(PASSWORD_HINT))
                return;
            St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_cb, text) => {
                if (text?.trim() && this._history)
                    this._history.add(text);
            });
        });

        Main.wm.addKeybinding('toggle-history', this._settings, Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => (this._backdrop ? this._close() : this._open()));
    }

    disable() {
        this._close();
        Main.wm.removeKeybinding('toggle-history');
        this._selection.disconnect(this._ownerId);
        if (this._pasteId)
            GLib.source_remove(this._pasteId);
        this._pasteId = 0;
        this._history = this._settings = this._selection = this._keyboard = null;
    }

    _open() {
        this._backdrop = new St.Widget({reactive: true, width: global.stage.width, height: global.stage.height});
        this._backdrop.connect('button-press-event', () => {
            this._close();
            return Clutter.EVENT_STOP;
        });
        this._backdrop.connect('captured-event', (_a, event) => this._onKey(event));

        this._popup = new St.BoxLayout({style_class: 'winv-popup', orientation: Clutter.Orientation.VERTICAL, reactive: true});
        this._popup.connect('button-press-event', () => Clutter.EVENT_STOP); // clicks inside don't close

        const header = new St.BoxLayout({style_class: 'winv-header'});
        header.add_child(new St.Label({text: 'Clipboard', style_class: 'winv-title', x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
        const clearBtn = new St.Button({label: 'Clear all', style_class: 'winv-clear', can_focus: true});
        clearBtn.connect('clicked', () => {
            this._history.clear();
            this._render(0);
        });
        header.add_child(clearBtn);
        this._popup.add_child(header);

        this._list = new St.BoxLayout({style_class: 'winv-list', orientation: Clutter.Orientation.VERTICAL});
        this._scroll = new St.ScrollView({style_class: 'winv-scroll', hscrollbar_policy: St.PolicyType.NEVER, child: this._list});
        this._popup.add_child(this._scroll);

        this._backdrop.add_child(this._popup);
        Main.layoutManager.uiGroup.add_child(this._backdrop);

        this._grab = Main.pushModal(this._backdrop);
        this._render(0);
        this._place();
    }

    _close() {
        if (!this._backdrop)
            return;
        if (this._grab)
            Main.popModal(this._grab);
        this._backdrop.destroy();
        this._backdrop = this._popup = this._list = this._scroll = this._grab = null;
        this._buttons = [];
    }

    // Windows anchors to the text caret; GNOME doesn't expose it, so use the pointer.
    _place() {
        const [px, py] = global.get_pointer();
        const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.currentMonitor.index);
        const [, w] = this._popup.get_preferred_width(-1);
        const [, h] = this._popup.get_preferred_height(w);
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
        this._popup.set_position(
            clamp(px, area.x, area.x + area.width - w),
            clamp(py, area.y, area.y + area.height - h));
    }

    // Buttons are built in history order, so this._buttons[i] is this._history.items[i].
    _render(focusIndex) {
        this._list.destroy_all_children();
        this._buttons = [];
        const items = this._history.items;

        if (!items.length) {
            this._list.add_child(new St.Label({
                style_class: 'winv-empty',
                text: 'Nothing here yet.\nCopy some text and it will show up here.',
            }));
            this._backdrop.grab_key_focus();
            return;
        }

        for (const item of items) {
            const row = new St.BoxLayout({style_class: 'winv-item'});
            const trimmed = item.text.trim();
            const preview = trimmed.length > PREVIEW_CHARS ? `${trimmed.slice(0, PREVIEW_CHARS)}…` : trimmed;
            const label = new St.Label({text: preview, x_align: Clutter.ActorAlign.START, x_expand: true});
            label.clutter_text.line_wrap = true;
            const main = new St.Button({child: label, style_class: 'winv-item-text', can_focus: true, x_expand: true, accessible_name: preview});
            main.connect('clicked', () => this._paste(item.text));

            const pin = this._iconButton('view-pin-symbolic', item.pinned ? 'Unpin' : 'Pin', () => {
                this._history.togglePin(item);
                this._savePinned();
                this._render(this._buttons.indexOf(main));
            });
            if (item.pinned)
                pin.add_style_class_name('winv-pinned');
            const del = this._iconButton('user-trash-symbolic', 'Delete', () => this._remove(item, this._buttons.indexOf(main)));

            row.add_child(main);
            row.add_child(pin);
            row.add_child(del);
            this._list.add_child(row);
            this._buttons.push(main);
        }
        this._focus(Math.min(focusIndex, this._buttons.length - 1));
    }

    _iconButton(icon, name, onClick) {
        const btn = new St.Button({
            style_class: 'winv-icon-btn', can_focus: true, accessible_name: name,
            child: new St.Icon({icon_name: icon, icon_size: 16}), y_align: Clutter.ActorAlign.CENTER,
        });
        btn.connect('clicked', onClick);
        return btn;
    }

    _focus(i) {
        const btn = this._buttons[i];
        if (!btn)
            return;
        btn.grab_key_focus();
        ensureActorVisibleInScrollView(this._scroll, btn);
    }

    _remove(item, index) {
        this._history.remove(item);
        if (item.pinned)
            this._savePinned();
        this._render(index);
    }

    _savePinned() {
        this._settings.set_strv('pinned', this._history.pinnedTexts());
    }

    // Runs in the capture phase so the scroll view and buttons can't swallow these keys first.
    _onKey(event) {
        if (event.type() !== Clutter.EventType.KEY_PRESS)
            return Clutter.EVENT_PROPAGATE;
        const current = this._buttons.indexOf(global.stage.get_key_focus());
        switch (event.get_key_symbol()) {
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
            if (current < 0)
                return Clutter.EVENT_PROPAGATE; // e.g. Enter on "Clear all" or a pin button
            this._paste(this._history.items[current].text);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Tab:
        case Clutter.KEY_ISO_Left_Tab: // Shift+Tab
            this._popup.navigate_focus(global.stage.get_key_focus(),
                event.get_key_symbol() === Clutter.KEY_Tab ? St.DirectionType.TAB_FORWARD : St.DirectionType.TAB_BACKWARD, true);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Escape:
            this._close();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Down:
            this._focus(Math.min(current + 1, this._buttons.length - 1));
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Up:
            this._focus(Math.max(current - 1, 0));
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Delete:
            if (current >= 0)
                this._remove(this._history.items[current], current);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE; // Space activates the focused button
    }

    _paste(text) {
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, text);
        this._close();
        // Give focus a moment to return to the previous window before typing Ctrl+V into it.
        if (this._pasteId)
            GLib.source_remove(this._pasteId);
        this._pasteId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
            this._pasteId = 0;
            this._sendPasteKeys();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sendPasteKeys() {
        const wmClass = global.display.focus_window?.get_wm_class() ?? '';
        const keys = TERMINAL_RE.test(wmClass)
            ? [Clutter.KEY_Control_L, Clutter.KEY_Shift_L, Clutter.KEY_v]
            : [Clutter.KEY_Control_L, Clutter.KEY_v];
        const time = GLib.get_monotonic_time();
        keys.forEach(k => this._keyboard.notify_keyval(time, k, Clutter.KeyState.PRESSED));
        keys.reverse().forEach(k => this._keyboard.notify_keyval(time, k, Clutter.KeyState.RELEASED));
    }
}
