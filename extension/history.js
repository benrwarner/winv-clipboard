// Pure history logic (no GNOME imports) so it can be tested with plain gjs.

export const MAX_ITEMS = 25; // same limit as Windows; pinned items don't count

export class History {
    constructor(pinnedTexts = []) {
        this.items = pinnedTexts.map(text => ({text, pinned: true}));
    }

    add(text) {
        const i = this.items.findIndex(it => it.text === text);
        const pinned = i >= 0 && this.items[i].pinned;
        if (i >= 0)
            this.items.splice(i, 1);
        this.items.unshift({text, pinned});
        while (this.items.filter(it => !it.pinned).length > MAX_ITEMS)
            this.items.splice(this.items.findLastIndex(it => !it.pinned), 1);
    }

    remove(item) {
        this.items = this.items.filter(it => it !== item);
    }

    togglePin(item) {
        item.pinned = !item.pinned;
    }

    // Like Windows "Clear all": pinned items survive.
    clear() {
        this.items = this.items.filter(it => it.pinned);
    }

    pinnedTexts() {
        return this.items.filter(it => it.pinned).map(it => it.text);
    }
}
