/* Route a Cloudflare branch preview of rummyplay to the matching room-server preview. */
(function () {
  'use strict';
  const match = location.hostname.match(/^(preview-[^.]+)-rummyplay(\..+\.workers\.dev)$/);
  if (!match) return;
  window.RC_ROOM_SERVER_URL = 'wss://' + match[1] + '-royal-club-rooms' + match[2];
})();
