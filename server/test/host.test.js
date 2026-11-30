'use strict';
/* When the host drops out, a connected player becomes the host (and sees the room code and passcode controls). */
const assert = require('assert');
const { LudoRoom } = require('../ludo');
const { SnakesRoom } = require('../snakes');
const { EkahRoom } = require('../ekah');
const { ChessRoom } = require('../chess');
const { Room } = require('../hub');

for (const make of [() => new LudoRoom('ABCD', '1234'), () => new SnakesRoom('ABCD', '1234'), () => new EkahRoom('ABCD', '1234'), () => new ChessRoom('ABCD', '1234'), () => new Room('ABCD', '1234')]) {
  const r = make();
  const seat = (token, connected) => ({ token, name: token, connected, ws: null, missed: 0 });
  r.seats[0] = seat('host-token-1', true);
  r.seats[1] = seat('guest-token-2', true);
  r.hostToken = 'host-token-1';
  assert.strictEqual(r.hostSeat(), 0, r.kind + ': creator is host');
  r.seats[0].connected = false;                       // the host's app closed without them knowing
  assert.strictEqual(r.hostSeat(), 1, r.kind + ': the connected player takes over');
  r.seats[0].connected = true;                        // the old host comes back: the new host keeps the role
  assert.strictEqual(r.hostSeat(), 1, r.kind + ': host stays with the player who took over');
  r.seats[1].connected = false; r.seats[0].connected = false;
  assert.strictEqual(r.hostSeat(), 1, r.kind + ': nobody connected: nothing changes');
  if (r.clearTimer) r.clearTimer();
}
console.log('host handover: ok');
