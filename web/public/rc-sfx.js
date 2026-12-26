/* Ambaro's recorded game sounds (public/sounds/sfx/*.mp3): real dice, game pieces, cards, coins and clicks from
   Kenney's free sound packs (CC0: free for any use, no credit needed), mixed and picked by the owner on the listening
   pages. Loaded by app-mode.js on every page; games in the game layer use Home's player.

   rcSfx.play(name, { vol, delay, rate }) → true when it played. false when the sound isn't loaded yet (the first
   moments after opening) or audio isn't available: the game then plays its own older sound instead, so nothing
   goes quiet. Each game still decides whether its sound is on (its speaker button) before calling.
   rcSfx.ui(name, opts): the same for app-wide sounds (button tap, coins, daily gift, chat), which follow
   Settings › Sound (localStorage rc-sound). */
(function () {
  if (window.rcSfx) return;
  try { if (window.parent !== window && window.parent.rcSfx) { window.rcSfx = window.parent.rcSfx; return; } } catch (e) { /* other site */ }
  var NAMES = ['dice', 'step1', 'step2', 'step3', 'six', 'turn', 'home', 'snake',
    'slide', 'deal1', 'deal2', 'deal3', 'deal4', 'deal5', 'card-play', 'card-draw', 'shuffle',
    'chess-move', 'chess-capture', 'chess-check', 'chess-castle', 'chess-mate', 'chess-start',
    'letter', 'word', 'coins', 'gift', 'tap', 'chat', 'tick', 'nope', 'sticker', 'heart'];
  var VER = 'n2';   // bump when a sound file changes, so browsers fetch the new one
  var ctx = null, bufs = {}, asked = false;
  function ac() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (x) { return null; } }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* not yet */ } }
    return ctx;
  }
  /* Loading in steps, so a budget phone isn't asked to fetch and decode all 33 sounds at the first tap (they used to
     compete with the game that was opening): the small app-wide sounds first, then the rest two at a time a moment
     later, Ludo and Snakes first. A sound a game asks for before its turn comes jumps the queue (that one call plays
     the game's own older sound, as before). */
  var FIRST = ['tap', 'coins', 'gift', 'chat', 'tick', 'nope', 'sticker', 'heart'];
  var queue = [], busy = 0, started = {};
  function fetchOne(n, done) {
    var c = ac(); if (!c) return done && done();
    started[n] = 1;
    fetch('/sounds/sfx/' + n + '.mp3?v=' + VER).then(function (r) { return r.ok ? r.arrayBuffer() : Promise.reject(); })
      .then(function (b) { return new Promise(function (ok, no) { c.decodeAudioData(b, ok, no); }); })
      .then(function (buf) { bufs[n] = buf; })
      .catch(function () { /* the game's own sound plays instead */ })
      .then(function () { if (done) done(); });
  }
  function pump() {
    while (busy < 2 && queue.length) {
      var n = queue.shift();
      if (started[n]) continue;
      busy++; fetchOne(n, function () { busy--; pump(); });
    }
  }
  function need(n) { if (!started[n] && NAMES.indexOf(n) >= 0 && ac()) fetchOne(n); }
  function load() {
    var c = ac(); if (!c || asked) return;
    asked = true;
    FIRST.forEach(need);
    queue = NAMES.filter(function (n) { return FIRST.indexOf(n) < 0; });
    setTimeout(pump, 1500);
  }
  /* Browsers start sound only after a tap: the first tap wakes the player and starts loading the sounds (about 250 KB). */
  var wake = function () { ac(); load(); };
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { document.addEventListener(ev, wake, { capture: true, passive: true }); });
  function play(name, o) {
    o = o || {};
    var c = ctx, buf = bufs[name];
    if (!c || !buf) { wake(); need(name); return false; }
    if (c.state !== 'running') { try { c.resume(); } catch (e) { /* none */ } }
    try {
      var src = c.createBufferSource(), g = c.createGain();
      src.buffer = buf;
      src.playbackRate.value = (o.rate || 1) * (o.vary === false ? 1 : 1 + (Math.random() - .5) * .05);   // never quite the same twice
      g.gain.value = o.vol == null ? 1 : o.vol;
      src.connect(g); g.connect(c.destination);
      src.start(c.currentTime + (o.delay || 0));
      return true;
    } catch (e) { return false; }
  }
  function uiOn() { try { return window.localStorage.getItem('rc-sound') !== 'off'; } catch (e) { return true; } }
  window.rcSfx = {
    play: play,
    ui: function (name, o) { return uiOn() && play(name, o); },
    has: function (name) { return !!bufs[name]; },
    wake: wake,
    /* a game about to start: fetch its sounds now, ahead of the queue */
    want: function (names) { wake(); (names || []).forEach(need); },
    /* Your own turn running out in a room: call once each time the seconds left change. A heartbeat each second from
       10 seconds; in the last 5 it beats twice a second with a soft tick. Follows Settings › Sound. */
    beat: function (secs) {
      if (!uiOn() || !(secs >= 1 && secs <= 10)) return;
      if (secs > 5) { play('heart', { vol: .6, vary: false }); return; }
      play('heart', { vol: 1, vary: false }); play('heart', { vol: .85, delay: .5, vary: false }); play('tick', { vol: .35 });
    },
  };
})();
