'use strict';
/* The chat filter: bad words become stars of the same length; normal words are left alone; the server's copy is the
   same file the games load. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { clean, isBad } = require('../chat-filter');

assert.strictEqual(
  fs.readFileSync(path.join(__dirname, '..', 'chat-filter.js'), 'utf8'),
  fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'public', 'rc-filter.js'), 'utf8'),
  'server/chat-filter.js and web/public/rc-filter.js must be identical');

const masked = {
  'you are a bitch': 'you are a *****',
  'what a fucking move': 'what a ******* move',
  'f u c k you': '******* you',
  'f.u.c.k': '*******',
  '5h1t happens': '**** happens',
  'FUUUUCK': '*******',
  '@ss': '***',
  'madarchod': '*********',
  'lanja kodaka': '***** kodaka',
  'bullshit': '********',
};
for (const [a, b] of Object.entries(masked)) assert.strictEqual(clean(a), b, a);
for (const ok of ['classic move', 'assassin', 'Scunthorpe', 'pass the ball', 'Dickens', 'cocktail', 'shitake', 'tit for tat',
  'good game', 'I scored 5 points!', 'a b c d', 'grass'])
  assert.strictEqual(clean(ok), ok, ok);
assert.ok(isBad('BigFuckerX') && isBad('the_bitch'));
assert.ok(!isBad('Ravi') && !isBad('Cassandra') && !isBad('Shitij') && !isBad('Peacock'));

// the room server masks it before anyone sees it
process.env.ROOM_AUTH = 'off';
const hub = require('../hub');
const sock = () => { const ws = { open: true, got: [], send(t) { this.got.push(JSON.parse(t)); }, ping() {}, terminate() { this.open = false; } }; hub.connected(ws); return ws; };
const last = (ws, t) => ws.got.filter((m) => m.t === t).pop();
(async () => {
  const a = sock(), b = sock();
  hub.message(a, JSON.stringify({ t: 'create', game: 'ludo', token: 'tok-aaaaaaaa', name: 'Asha', passcode: '1234' }));
  await new Promise((r) => setTimeout(r, 30));
  const code = last(a, 'state').code;
  hub.message(b, JSON.stringify({ t: 'join', game: 'ludo', token: 'tok-bbbbbbbb', name: 'Bala', code, passcode: '1234' }));
  await new Promise((r) => setTimeout(r, 30));
  hub.message(a, JSON.stringify({ t: 'say', text: 'what a f u c k i n g move' }));
  const said = last(b, 'say');
  assert.ok(said && said.text === 'what a ************* move', JSON.stringify(said));
  console.log('chat filter tests passed');
  process.exit(0);
})();
