'use strict';
/* Reminder alerts stay polite: none at night (India time), at most 3 a day; "your move" alerts always go out. */
const assert = require('assert');
const { notify, sent, quietAt } = require('../notify');
const ist = (h, m = 0) => Date.UTC(2026, 11, 15, h, m) - 5.5 * 3600 * 1000;   // 15 Dec 2026, h:m in India
assert(quietAt(ist(23)) && quietAt(ist(7, 59)) && !quietAt(ist(8)) && !quietAt(ist(21, 59)));
const count = (uid) => sent.filter((m) => m.uid === uid).length;
notify('a', { title: 'x', kind: 'remind' }, ist(23));
assert.strictEqual(count('a'), 0, 'no reminders at night');
notify('a', { title: 'move', kind: 'move' }, ist(23));
assert.strictEqual(count('a'), 1, 'moves go out at night');
for (let i = 0; i < 5; i++) notify('a', { title: 'r' + i, kind: 'remind' }, ist(10 + i));
assert.strictEqual(count('a'), 4, 'three reminders a day');
notify('a', { title: 'next day', kind: 'remind' }, ist(10) + 25 * 3600 * 1000);
assert.strictEqual(count('a'), 5, 'a new day allows reminders again');
console.log('alerts: ok (quiet hours, 3 reminders a day)');
