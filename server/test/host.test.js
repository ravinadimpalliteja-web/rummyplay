'use strict';
/* When the host drops out, a connected player stands in as host (and sees the room code and passcode controls).
   When the creator comes back, they are the host again (e.g. a short drop between games must not hand over the room). */
const assert = require('assert');
const { LudoRoom } = require('../ludo');
const { SnakesRoom } = require('../snakes');
const { EkahRoom } = require('../ekah');
const { ChessRoom } = require('../chess');
const { SudokuRoom } = require('../sudoku');
const { Room } = require('../hub');

for (const make of [() => new LudoRoom('ABCD', '1234'), () => new SnakesRoom('ABCD', '1234'), () => new EkahRoom('ABCD', '1234'), () => new ChessRoom('ABCD', '1234'), () => new SudokuRoom('ABCD', '1234'), () => new Room('ABCD', '1234')]) {
  const r = make();
  const seat = (token, connected) => ({ token, name: token, connected, ws: null, missed: 0 });
  r.seats[0] = seat('host-token-1', true);
  r.seats[1] = seat('guest-token-2', true);
  r.hostToken = 'host-token-1';
  assert.strictEqual(r.hostSeat(), 0, r.kind + ': creator is host');
  r.seats[0].connected = false;                       // the host's app closed without them knowing
  assert.strictEqual(r.hostSeat(), 1, r.kind + ': the connected player takes over');
  r.seats[0].connected = true;                        // the creator comes back: host returns to them
  assert.strictEqual(r.hostSeat(), 0, r.kind + ': creator is host again after coming back');
  assert.strictEqual(r.hostToken, 'host-token-1', r.kind + ': host token back with the creator');
  r.seats[1].connected = false; r.seats[0].connected = false;
  assert.strictEqual(r.hostSeat(), 0, r.kind + ': nobody connected: the creator keeps it');
  r.seats[1].connected = true;                        // creator away, the other player plays on
  assert.strictEqual(r.hostSeat(), 1, r.kind + ': stand-in while the creator is away');
  require('../host').retoken(r, 0, 'host-token-new'); // the creator signs in on another device
  r.seats[0].connected = true;
  assert.strictEqual(r.hostSeat(), 0, r.kind + ': creator on a new device is host again');
  if (r.clearTimer) r.clearTimer();
}
console.log('host handover: ok');
