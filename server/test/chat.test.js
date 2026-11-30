'use strict';
/* Room chat: text and stickers reach everyone in the same room (and nobody else), with a rate limit. */
process.env.ROOM_AUTH = 'off';
const assert = require('assert');
const hub = require('../hub');
const sock = () => { const ws = { open: true, got: [], send(t) { this.got.push(JSON.parse(t)); }, ping() {}, terminate() { this.open = false; } }; hub.connected(ws); return ws; };
const last = (ws, t) => ws.got.filter((m) => m.t === t).pop();
(async () => {
  const a = sock(), b = sock(), other = sock();
  hub.message(a, JSON.stringify({ t: 'create', game: 'ludo', token: 'tok-aaaaaaaa', name: 'Asha', passcode: '1234' }));
  await new Promise((r) => setTimeout(r, 30));
  const code = last(a, 'state').code;
  hub.message(b, JSON.stringify({ t: 'join', game: 'ludo', token: 'tok-bbbbbbbb', name: 'Bala', code, passcode: '1234' }));
  hub.message(other, JSON.stringify({ t: 'create', game: 'ludo', token: 'tok-cccccccc', name: 'Chetan', passcode: '9999' }));
  await new Promise((r) => setTimeout(r, 30));
  hub.message(a, JSON.stringify({ t: 'say', text: 'Need a six!', av: 'a0' }));
  assert.deepStrictEqual([last(b, 'say').text, last(b, 'say').name, last(b, 'say').av, last(b, 'say').seat], ['Need a six!', 'Asha', 'a0', 0]);
  assert.strictEqual(last(other, 'say'), undefined, 'other rooms never see it');
  hub.message(a, JSON.stringify({ t: 'say', sticker: 'party' }));
  assert.strictEqual(last(a, 'err').msg, 'Slow down a little', 'too fast');
  await new Promise((r) => setTimeout(r, 950));
  hub.message(b, JSON.stringify({ t: 'say', sticker: 'party' }));
  assert.strictEqual(last(a, 'say').sticker, 'party');
  await new Promise((r) => setTimeout(r, 950));
  hub.message(b, JSON.stringify({ t: 'say', sticker: 'nope' }));
  assert.strictEqual(last(b, 'err').msg, 'Unknown sticker');
  // a player who reconnects gets the recent messages
  const b2 = sock();
  hub.message(b2, JSON.stringify({ t: 'hello', game: 'ludo', token: 'tok-bbbbbbbb', code }));
  assert.strictEqual(last(b2, 'sayLog').items.length, 2);
  for (const r of hub.rooms.values()) r.destroy();
  console.log('room chat: ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
