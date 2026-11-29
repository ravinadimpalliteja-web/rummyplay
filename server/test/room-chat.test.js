'use strict';

const assert = require('assert');
const { ROOM_CHAT_CONFIG, validateRoomChat, consumeRoomChatLimit } = require('../communication');
const { message, configureRoomChatView } = require('../hub');

assert.deepStrictEqual(ROOM_CHAT_CONFIG.enabledGames, ['chess', 'ludo', 'snakes', 'ekah']);
assert.strictEqual(validateRoomChat({ text: '  e\u0301llo  ' }, 'private-room', 'chess').text, 'éllo');
assert.strictEqual(validateRoomChat({ text: ' hello ' }, 'private-room', 'ludo').text, 'hello');
assert.strictEqual(validateRoomChat({ text: ' hello ' }, 'private-room', 'snakes').text, 'hello');
assert.strictEqual(validateRoomChat({ text: ' hello ' }, 'private-room', 'ekah').text, 'hello');
assert.throws(() => validateRoomChat({ text: 'hello' }, 'public-match', 'ludo'), /private rooms/);
assert.throws(() => validateRoomChat({ text: 'hello' }, 'private-room', 'spades'), /not available/);
assert.throws(() => validateRoomChat({ text: '   ' }, 'private-room', 'ludo'), /1 to 240/);
assert.throws(() => validateRoomChat({ text: 'x'.repeat(241) }, 'private-room', 'ludo'), /1 to 240/);
assert.throws(() => validateRoomChat({ text: 'hello\nworld' }, 'private-room', 'ludo'), /1 to 240/);
assert.throws(() => validateRoomChat({ text: 42 }, 'private-room', 'ludo'), /text message/);

const limitedSeat = {};
assert.strictEqual(consumeRoomChatLimit(limitedSeat, 1000), true);
assert.strictEqual(consumeRoomChatLimit(limitedSeat, 1500), false);
assert.strictEqual(consumeRoomChatLimit(limitedSeat, 2100), true);

function makeRoom(scope = 'private-room', configure = true, kind = 'ludo') {
  const room = {
    kind,
    seats: [],
    lastActive: Date.now(),
    view(seat) { return { t: 'state', game: 'ludo', you: seat }; },
    broadcast() {
      for (let i = 0; i < this.seats.length; i++) {
        const player = this.seats[i];
        if (player && player.ws && player.ws.open) player.ws.send(JSON.stringify(this.view(i)));
      }
    },
  };
  const makeSocket = (seat) => ({
    open: true,
    ctx: { room, seat },
    sent: [],
    send(raw) { this.sent.push(JSON.parse(raw)); },
  });
  const first = makeSocket(0), second = makeSocket(1);
  room.seats = [
    { name: 'Asha', bot: false, connected: true, ws: first },
    { name: 'Dev', bot: false, connected: true, ws: second },
  ];
  if (configure) configureRoomChatView(room, scope);
  return { room, first, second };
}

const { room, first, second } = makeRoom();
message(first, JSON.stringify({ t: 'room-chat', text: '  hello room  ' }));
assert.strictEqual(first.sent.at(-1).roomChat.messages.length, 1);
assert.strictEqual(second.sent.at(-1).roomChat.messages.length, 1);
assert.deepStrictEqual(second.sent.at(-1).roomChat.messages[0], {
  id: first.sent.at(-1).roomChat.messages[0].id,
  seat: 0,
  name: 'Asha',
  text: 'hello room',
  at: first.sent.at(-1).roomChat.messages[0].at,
});

message(first, JSON.stringify({ t: 'room-chat', text: 'too soon' }));
assert.strictEqual(first.sent.at(-1).t, 'room-chat-error');
assert.strictEqual(room.roomChatMessages.length, 1);

const publicRoom = makeRoom('public-match');
message(publicRoom.first, JSON.stringify({ t: 'room-chat', text: 'not allowed' }));
assert.strictEqual(publicRoom.first.sent.at(-1).t, 'room-chat-error');
assert.strictEqual(publicRoom.room.roomChatMessages.length, 0);

for (const game of ['chess', 'ludo', 'snakes', 'ekah']) {
  const olderRoom = makeRoom('private-room', false, game);
  message(olderRoom.first, JSON.stringify({ t: 'room-chat', text: 'chat from an older room view' }));
  assert.strictEqual(olderRoom.first.sent.at(-1).roomChat.enabled, true, `${game} legacy room gets chat enabled`);
  assert.strictEqual(olderRoom.first.sent.at(-1).roomChat.messages[0].text, 'chat from an older room view', `${game} legacy room broadcasts messages`);
}

console.log('room text chat: ok (private-room scope, four-game config, legacy rooms, validation, rate limits, room broadcast)');
