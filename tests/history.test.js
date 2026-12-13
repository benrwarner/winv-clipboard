// Run: gjs -m tests/history.test.js
import {History, MAX_ITEMS} from '../extension/history.js';

const assert = (cond, msg) => {
    if (!cond)
        throw new Error(`FAIL: ${msg}`);
};
const texts = h => h.items.map(it => it.text);

let h = new History();
h.add('a');
h.add('b');
h.add('a');
assert(texts(h).join() === 'a,b', 're-copy moves item to top without duplicating');

h = new History(['pin']);
for (let i = 0; i < MAX_ITEMS + 5; i++)
    h.add(`t${i}`);
assert(h.items.filter(it => !it.pinned).length === MAX_ITEMS, 'unpinned capped at MAX_ITEMS');
assert(texts(h).includes('pin'), 'pinned item never evicted');
assert(!texts(h).includes('t0'), 'oldest unpinned evicted first');

h.add('pin');
assert(h.items[0].text === 'pin' && h.items[0].pinned, 're-copying a pinned item keeps it pinned');

h.togglePin(h.items[1]);
h.clear();
assert(h.pinnedTexts().length === 2 && h.items.length === 2, 'clear keeps only pinned');

h.remove(h.items[0]);
assert(h.items.length === 1, 'remove deletes item');

print('history tests passed');
