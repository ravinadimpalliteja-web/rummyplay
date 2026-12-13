'use strict';
/**
 * Who is the host of a room. The host is whoever created the room (room.ownerToken). If the host drops out (closed
 * the app, lost signal, phone locked between games), a player who is still connected stands in, so someone can always
 * start, change settings and see the room code and passcode. As soon as the creator is connected again they are the
 * host again, so a short drop never hands the room to someone else for good.
 */
function pickHost(room) {
  const live = (k) => k >= 0 && !!room.seats[k] && !room.seats[k].bot && room.seats[k].connected;
  if (room.ownerToken === undefined) room.ownerToken = room.hostToken;   // rooms made (or saved) before this was kept
  const owner = room.seatOf(room.ownerToken);
  if (live(owner)) { room.hostToken = room.ownerToken; return owner; }
  let i = room.seatOf(room.hostToken);
  if (!live(i)) {
    const j = room.seats.findIndex((_s, k) => live(k));
    if (j >= 0) i = j;
    else if (owner >= 0) i = owner;                                      // nobody connected: the creator keeps it
    else if (i < 0) i = room.seats.findIndex((s) => s && !s.bot);
    room.hostToken = i >= 0 ? room.seats[i].token : null;
  }
  return i;
}

/** A player's seat got a new token (the same account on another device): keep them the creator if they were. */
function retoken(room, seat, token) {
  const s = room.seats[seat];
  if (room.ownerToken === undefined) room.ownerToken = room.hostToken;
  if (s.token === room.ownerToken) room.ownerToken = token;
  if (s.token === room.hostToken) room.hostToken = token;
  s.token = token;
}

module.exports = { pickHost, retoken };
