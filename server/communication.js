'use strict';

const ROOM_CHAT_CONFIG = require('../web/public/communication/room-chat-config.json');
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

function validateRoomChat(message, scope, game) {
  if (scope !== 'private-room') throw new Error('Free-text chat is only available in private rooms');
  if (!ROOM_CHAT_CONFIG.enabledGames.includes(game)) throw new Error('Room chat is not available in this game');
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.text !== 'string') {
    throw new Error('Enter a text message');
  }
  const text = message.text.normalize('NFC').trim();
  if (!text || CONTROL_CHARACTERS.test(text) || [...text].length > ROOM_CHAT_CONFIG.maxMessageLength) {
    throw new Error('Messages must be 1 to ' + ROOM_CHAT_CONFIG.maxMessageLength + ' characters');
  }
  return { text };
}

function consumeRoomChatLimit(seat, now = Date.now()) {
  const limits = ROOM_CHAT_CONFIG.rateLimit;
  const recent = Array.isArray(seat.roomChatTimes)
    ? seat.roomChatTimes.filter((at) => now - at < limits.windowMs)
    : [];
  const last = recent[recent.length - 1];
  if (recent.length >= limits.maxMessages || (last !== undefined && now - last < limits.minimumIntervalMs)) {
    seat.roomChatTimes = recent;
    return false;
  }
  recent.push(now);
  seat.roomChatTimes = recent;
  return true;
}

function configureRoomChatView(room, scope = 'private-room') {
  room.roomChatScope = scope;
  room.roomChatMessages = [];
  if (scope !== 'private-room' || !ROOM_CHAT_CONFIG.enabledGames.includes(room.kind)) return;

  const baseView = room.view.bind(room);
  room.view = (seat) => ({
    ...baseView(seat),
    roomChat: {
      enabled: true,
      scope,
      maxLength: ROOM_CHAT_CONFIG.maxMessageLength,
      messages: room.roomChatMessages,
    },
  });
}

module.exports = {
  ROOM_CHAT_CONFIG,
  validateRoomChat,
  consumeRoomChatLimit,
  configureRoomChatView,
};
