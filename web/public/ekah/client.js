/* EKAH browser client: home, lobby, table. Runs vs-computer games locally and online games over WebSocket. */
(function () {
  'use strict';
  const E = window.EkahEngine;
  /* Room server address: written by the site build into config.js. On localhost and Netlify previews,
     ?server=wss://... may override it for testing (never on the live site), as in the rest of Royal Club. */
  function serverUrl() {
    const host = location.hostname;
    const testing = host === 'localhost' || host === '127.0.0.1' || host.startsWith('deploy-preview-') || host.includes('--') || host.startsWith('test.');
    let q = testing ? new URLSearchParams(location.search).get('server') : null;
    try {   // remembered for the browser session, like the rest of Royal Club (?server=off goes back to normal)
      if (testing) { if (q === 'off') { sessionStorage.removeItem('rc-server'); q = null; } else if (q) sessionStorage.setItem('rc-server', q); else q = sessionStorage.getItem('rc-server'); }
    } catch (e) { /* storage off */ }
    const url = String(q || window.RC_ROOM_SERVER_URL || '').trim();
    return /^wss?:\/\//.test(url) ? url : '';
  }
  const OFFLINE_ONLY = !!window.EKAH_OFFLINE_ONLY || !serverUrl();
  const $ = (id) => document.getElementById(id);
  const SUIT_LABEL = { AGNI: 'Agni', JAL: 'Jal', PRITHVI: 'Prithvi', VAYU: 'Vayu' };
  const SUIT_COLOR = { AGNI: '#FF6B2C', JAL: '#2F6BFF', PRITHVI: '#22B35E', VAYU: '#A24DE0' };
  const AVATAR_COLORS = ['#2878C8', '#B4465A', '#3C8C5A', '#BE6E1E', '#7A4FC0', '#1F9AA0', '#C0428A', '#8A7A20', '#4A5CC8', '#A0522D'];
  const BOT_NAMES = ['Arjun', 'Meera', 'Kabir', 'Ananya', 'Vikram', 'Priya', 'Rohan', 'Isha'];
  const store = {
    get(k, s) { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set(k, v, s) { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) {} },
    del(k, s) { try { (s ? sessionStorage : localStorage).removeItem(k); } catch (e) {} }
  };
  // ---------- table colour (this device only) ----------
  function applyTable(name) {
    const t = name === 'kesari' || name === 'emerald' || name === 'maroon' ? name : 'royal';
    if (t === 'royal') delete document.documentElement.dataset.table; else document.documentElement.dataset.table = t;
    document.querySelectorAll('#tableThemes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.table === t)));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || meta.getAttribute('content'));
    return t;
  }
  (function initTable() {
    applyTable(store.get('ekahTable') || (document.documentElement.classList.contains('rc-ivory') ? 'maroon' : 'emerald'));   // Emerald matches the app (Royal Maroon in the Royal Ivory look); the others stay in Look
    const box = document.getElementById('tableThemes');
    if (box) box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-table]'); if (!b) return;
      store.set('ekahTable', applyTable(b.dataset.table));
    });
  })();
  /* Card styles: the same cards in six finishes (style.css, :root[data-cards]). */
  const CARD_STYLES = [['classic', 'Classic'], ['gold', 'Royal Gold'], ['mandala', 'Mandala'], ['neon', 'Neon Night'], ['pastel', 'Pastel Dream'], ['folk', 'Madhubani'], ['mayura', 'Mayura'], ['temple', 'Temple']];
  /* Coin looks that stay open while we test them (they still show in the shop with their price) */
  const OPEN_FOR_TESTING = [];   // testers see every look unlocked through the testers list (wallet mirror)
  function applyCards(name) {
    const k = CARD_STYLES.some((x) => x[0] === name) ? name : 'classic';
    if (k === 'classic') delete document.documentElement.dataset.cards; else document.documentElement.dataset.cards = k;
    document.querySelectorAll('#cardThemes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cards === k)));
    return k;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- card rendering ----------
  const ICON = {
    maya: '<svg class="icon" viewBox="0 0 100 100" aria-hidden="true"><path d="M8 50 Q50 12 92 50 Q50 88 8 50Z" fill="#fff"/><circle cx="50" cy="50" r="14" style="fill:var(--ink)"/><path d="M18 82 L82 18" style="stroke:var(--ink)" stroke-width="15" stroke-linecap="round"/><path d="M18 82 L82 18" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>',
    chakra: '<svg class="icon" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="#fff" stroke-linecap="round"><circle cx="50" cy="50" r="36" stroke-width="8"/><g stroke-width="5"><path d="M50 14V86M14 50H86M24.5 24.5L75.5 75.5M75.5 24.5L24.5 75.5"/></g><circle cx="50" cy="50" r="11" fill="#fff" stroke="none"/><circle cx="50" cy="50" r="5" style="fill:var(--ink)" stroke="none"/></svg>'
  };
  function cardHTML(c, tag, attrs) {
    tag = tag || 'div'; attrs = attrs || '';
    if (!c) return '';
    const name = E.cardName(c);
    let cls = 'card t-' + c.type, inner = '';
    if (c.type === 'num') {
      cls += ' s-' + c.suit;
      inner = '<span class="disc"></span><span class="corner">' + c.value + '</span><span class="big">' + c.value + '</span><span class="pill">' + c.suit + '</span>';
    } else if (c.type === 'maya' || c.type === 'chakra') {
      cls += ' s-' + c.suit;
      inner = '<span class="disc"></span><span class="corner ci">' + ICON[c.type] + '</span>' + ICON[c.type] + '<span class="pill">' + c.type.toUpperCase() + '</span>';
    } else if (c.type === 'rin') {
      cls += ' s-' + c.suit;
      inner = '<span class="disc"></span><span class="corner">+2</span><span class="big sm">+2</span><span class="pill">RIN</span>';
    } else if (c.type === 'brahma') {
      cls += ' wild';
      inner = '<span class="quad"></span><span class="corner">W</span><span class="big sm">W</span><span class="pill">BRAHMA</span>';
    } else {
      cls += ' wild';
      inner = '<span class="dia"><span style="background:var(--agni)"></span><span style="background:var(--jal)"></span><span style="background:var(--vayu)"></span><span style="background:var(--prithvi)"></span></span><span class="corner">+4</span><span class="big sm">+4</span><span class="pill">MAHAKAL</span>';
    }
    return '<' + tag + ' class="' + cls + '" ' + attrs + ' aria-label="' + esc(name) + '">' + inner + '</' + tag + '>';
  }
  function backHTML() {
    return '<div class="card back" aria-hidden="true"><div class="stripes"><span style="background:var(--agni)"></span><span style="background:var(--jal)"></span><span style="background:var(--prithvi)"></span><span style="background:var(--vayu)"></span></div><div class="word">EKAH</div></div>';
  }

  const CROWN = '<svg class="crown" viewBox="0 0 34 26" aria-hidden="true"><path d="M2 22 L4 6 L11 13 L17 2 L23 13 L30 6 L32 22 Z" fill="currentColor" stroke="#1A0B38" stroke-width="2" stroke-linejoin="round"/><circle cx="17" cy="16" r="2.5" fill="#1A0B38"/></svg>';
  const SUIT_ELEMENT = { AGNI: 'Fire', JAL: 'Water', PRITHVI: 'Earth', VAYU: 'Air' };
  const POWER_TEXT = {
    AGNI: 'The next player draws 1 card.',
    JAL: 'Choose an opponent and see one of their cards for a few seconds.',
    PRITHVI: 'Discard one extra number card from your hand.',
    VAYU: 'Give one card from your hand to the next player.'
  };
  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const avatarColor = (i) => AVATAR_COLORS[i % AVATAR_COLORS.length];

  // ---------- sound (made in the browser, no audio files) ----------
  const Sound = (function () {
    let ctx = null, muted = store.get('ekahMuted') === '1', noiseBuf = null;
    function ac() {
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { ctx = new C(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function tone(c, f, t, d, type, vol, f2) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + d + 0.03);
    }
    function noise(c, t, d, vol, freq) {
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
        const ch = noiseBuf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      }
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noiseBuf;
      f.type = 'bandpass'; f.Q.value = 0.8;
      f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.5, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f); f.connect(g); g.connect(c.destination);
      s.start(t); s.stop(t + d + 0.02);
    }
    const FX = {
      play(c, t) { noise(c, t, 0.16, 0.35, 2600); tone(c, 170, t + 0.11, 0.08, 'sine', 0.12); },
      draw(c, t) { noise(c, t, 0.12, 0.16, 1500); },
      maya(c, t) { tone(c, 660, t, 0.14, 'triangle', 0.14); tone(c, 440, t + 0.12, 0.22, 'triangle', 0.14); },
      chakra(c, t) { tone(c, 300, t, 0.35, 'sine', 0.14, 900); tone(c, 900, t + 0.3, 0.25, 'sine', 0.1, 300); },
      rin(c, t) { tone(c, 520, t, 0.09, 'square', 0.06); tone(c, 520, t + 0.13, 0.09, 'square', 0.06); },
      brahma(c, t) { [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.06, 0.3, 'sine', 0.1)); },
      mahakal(c, t) { tone(c, 90, t, 0.6, 'sine', 0.35, 45); noise(c, t, 0.4, 0.22, 320); tone(c, 220, t + 0.05, 0.4, 'sawtooth', 0.05, 110); },
      jodi(c, t) { [784, 988, 1175, 1568].forEach((f, i) => tone(c, f, t + i * 0.07, 0.25, 'triangle', 0.1)); },
      ekah(c, t) { [1047, 1319, 1568].forEach((f, i) => tone(c, f, t + i * 0.09, 0.5, 'sine', 0.13)); },
      caught(c, t) { tone(c, 150, t, 0.35, 'sawtooth', 0.12, 110); },
      turn(c, t) { tone(c, 880, t, 0.12, 'sine', 0.06); },
      win(c, t) {
        [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.12, 0.35, 'triangle', 0.14));
        [1047, 1319, 1568].forEach((f) => tone(c, f, t + 0.55, 0.9, 'sine', 0.08));
      }
    };
    /* The recorded card sounds (rc-sfx.js) the owner picked; the made-up ones below play while those load. */
    const REC = { play: 'card-play', draw: 'card-draw' };
    let dealN = 0;
    function rec(name, delay, vol) {
      try { return !!(window.rcSfx && window.rcSfx.play(name, { delay: delay || 0, vol: vol })); } catch (e) { return false; }
    }
    return {
      /* one dealt card: the five card-slide recordings in turn */
      deal(delay) { if (muted) return; if (!rec('deal' + (dealN++ % 5 + 1), delay, 0.8)) this.play('draw', delay); },
      shuffle(delay) { if (!muted) rec('shuffle', delay, 0.9); },
      play(name, delay) {
        if (muted) return;
        if (REC[name] && rec(REC[name], delay)) return;
        const c = ac();
        if (!c || !FX[name]) return;
        try { FX[name](c, c.currentTime + 0.01 + (delay || 0)); } catch (e) {}
      },
      unlock() { if (!muted) ac(); },
      get muted() { return muted; },
      toggle() { muted = !muted; store.set('ekahMuted', muted ? '1' : '0'); if (!muted) ac(); return muted; }
    };
  })();
  document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });
  const SPEAKER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/>';
  function paintMute() {
    const b = $('muteBtn');
    b.innerHTML = SPEAKER + (Sound.muted ? '<path d="M17 9l5 6M22 9l-5 6"/></svg>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>');
    b.setAttribute('aria-pressed', String(!Sound.muted));
    b.setAttribute('aria-label', Sound.muted ? 'Sound is off. Turn sound on' : 'Sound is on. Turn sound off');
  }
  $('muteBtn').addEventListener('click', () => { Sound.toggle(); paintMute(); });
  paintMute();

  // ---------- screens & toasts ----------
  function show(id) {
    ['home', 'lobby', 'game'].forEach((s) => $(s).classList.toggle('hidden', s !== id));
    if (id !== 'game') {
      ['resultOverlay', 'pickerOverlay', 'jodiOverlay', 'peekOverlay'].forEach((o) => $(o).classList.add('hidden'));
      $('fx').innerHTML = '';
    }
  }
  function toast(msg, bad) {
    const el = document.createElement('div');
    el.className = 'toast' + (bad ? ' bad' : '');
    el.textContent = msg;
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), 2600);
  }

  // ---------- game view ----------
  let ctrl = null, view = null, lastSeq = null, lastTop = null, prevHand = new Set(), armed = false, pickFor = null;
  let celebrated = null, celebrateTimers = [], winnerPi = null, scoresBefore = null, lastPeekSeq = 0, peekTimer = 0, feltCw = 70;
  let dealing = false, dealUntil = 0, dealTimers = [], lastDir = null;
  /* Milliseconds the table still needs before a computer may move (the deal, or tips on screen). */
  function holdMs() { return Math.max(0, dealUntil - Date.now()) + (window.rcCoach && window.rcCoach.active ? 800 : 0); }

  function nm(i, cap) {
    if (!view) return '';
    if (i === view.you) return cap === false ? 'you' : 'You';
    return view.players[i].name;
  }
  function sortHand(h) {
    const so = { AGNI: 0, JAL: 1, PRITHVI: 2, VAYU: 3 }, to = { num: 0, maya: 1, chakra: 2, rin: 3, brahma: 4, mahakal: 5 };
    return h.slice().sort((a, b) => (a.suit ? so[a.suit] : 9) - (b.suit ? so[b.suit] : 9) || to[a.type] - to[b.type] || (a.value || 0) - (b.value || 0));
  }
  function seatEl(pi) {
    if (!view) return null;
    return pi === view.you ? $('meSeat') : $('opps').querySelector('[data-seat="' + pi + '"]');
  }
  function playText(ev) {
    const c = ev.card;
    return nm(ev.pi) + ' played ' + (ev.jodi ? 'a Jodi of ' + E.cardName(c) + 's' : E.cardName(c)) + (c.suit ? '' : ' · ' + SUIT_LABEL[ev.color]);
  }

  function render(v) {
    const prev = view, first = !prev;
    view = v;
    show('game');
    if (chat && !online()) chat.setVisible(true);   // chat with the computer players too
    $('meta').textContent = 'Round ' + v.round + ' · to ' + v.target;
    const deal = v.phase === 'play' && isFreshDeal(v, first);
    renderSeats(v);
    renderMe(v);
    renderCenter(v);
    renderStatus(v);
    renderScores(v);
    renderHand(v, first);
    layout();
    if (deal) startDeal(v);
    handleEvents(v, first);
    handlePeek(v, first);
    handleRound(v, prev, first);
    if (!first && v.phase === 'play' && v.turn === v.you && prev.turn !== v.you) Sound.play('turn', 0.45);
    if (v.phase !== 'play') { $('pickerOverlay').classList.add('hidden'); $('jodiOverlay').classList.add('hidden'); }
  }

  /** A seat's avatar: a room player's own choice, otherwise an animal for computer players (letter if none load). */
  function seatAvatar(i, p) {
    const A = window.rcAvatars;
    if (!A) return esc(p.name.charAt(0).toUpperCase());
    let id = null;
    if (ctrl && ctrl.online && eyeRoom && eyeRoom.seats) { const s = eyeRoom.seats.find((x) => x && x.name === p.name); if (s && s.av) id = s.av; }
    if (!id && p.isBot && window.rcCharacters) { const c = window.rcCharacters.byName(p.name); if (c) id = c.av; }
    if (!id) id = p.isBot || !(ctrl && ctrl.online) ? 'a' + ((i % 5) + 1) : 'p' + (i % 6);
    return '<span class="seat-av">' + A.svg(id, 40, p.name) + '</span>';
  }
  /* An opponent's hand: a small fan of face-down cards under their seat, like at a real table (at most 10 shown),
     with a badge for the exact number. At one card the badge turns red and pulses. */
  /* Each player's own card deck: room players send theirs to the room, computer players each have a favourite. */
  const BOT_DECKS = ['mayura', 'gold', 'temple', 'mandala', 'folk'];
  function seatDeck(i, p) {
    if (ctrl && ctrl.online && eyeRoom && eyeRoom.seats) { const s = eyeRoom.seats.find((x) => x && x.name === p.name); if (s && s.deck) return s.deck; }
    if (p.isBot) { let h = 0; for (const ch of p.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return BOT_DECKS[h % BOT_DECKS.length]; }
    return 'classic';
  }
  function handFan(n, live, deck) {
    if (!n) return '';
    const show = Math.min(n, 10), spread = Math.min(64, 10 + show * 6);
    let h = '<div class="ohand" role="img" data-cards-prev="' + (deck || 'classic') + '" aria-label="' + n + (n === 1 ? ' card' : ' cards') + '">';
    for (let j = 0; j < show; j++) {
      const a = show === 1 ? 0 : -spread / 2 + spread * j / (show - 1);
      h += '<span class="ofan" style="transform:rotate(' + a.toFixed(1) + 'deg)">' + backHTML() + '</span>';
    }
    return h + '<b class="ocount' + (n === 1 && live ? ' last' : '') + '">' + n + '</b></div>';
  }
  function renderSeats(v) {
    const n = v.players.length;
    let html = '';
    for (let k = 1; k < n; k++) {
      const i = (v.you + k) % n, p = v.players[i];
      const active = v.phase === 'play' && v.turn === i;
      html += '<div class="seat' + (active ? ' active' : '') + (p.away ? ' away' : '') + (winnerPi === i ? ' winner' : '') + '" data-seat="' + i + '">' +
        (winnerPi === i ? CROWN : '') +
        (p.count === 1 && v.phase === 'play' ? '<span class="badge">EKAH</span>' : '') +
        '<div class="avatar" style="--c:' + avatarColor(i) + '">' + seatAvatar(i, p) + '</div>' +
        '<div class="sinfo"><div class="name">' + esc(p.name) + (p.away ? ' (away)' : '') + '</div>' +
        '<div class="count">' + p.score + ' pts</div></div>' + handFan(p.count, v.phase === 'play', seatDeck(i, p)) +
        (active ? '<span class="dots" aria-label="Thinking"><i></i><i></i><i></i></span>' : '') +
        (v.vulnerable === i && v.phase === 'play' ? '<button class="catch" data-catch="' + i + '">Catch!</button>' : '') +
        '</div>';
    }
    $('opps').innerHTML = html;
  }

  /* The bottom dock's middle card (rc-ui.css .rc-dmid): everyone's score, so you always see who is close to the target. */
  function renderScores(v) {
    const dock = $('chatDock'); if (!dock) return;
    let el = dock.querySelector('.rc-dmid');
    if (!el) { el = document.createElement('div'); el.className = 'rc-dmid ek-scores'; dock.appendChild(el); }
    el.setAttribute('aria-label', 'Scores');
    el.innerHTML = v.players.map((p, i) => '<span class="ek-sc' + (i === v.you ? ' mine' : '') + (v.phase === 'play' && v.turn === i ? ' turn' : '') + '"><em>' +
      esc(i === v.you ? 'You' : p.name) + '</em><b>' + p.score + '</b></span>').join('');
  }

  function renderMe(v) {
    const me = v.players[v.you];
    const el = $('meSeat');
    el.className = 'meseat' + (v.phase === 'play' && v.turn === v.you ? ' active' : '') + (winnerPi === v.you ? ' winner' : '');
    el.innerHTML = (winnerPi === v.you ? CROWN : '') +
      '<div class="avatar" style="--c:' + avatarColor(v.you) + '"' + (ctrl && ctrl.online ? ' data-rcc-quick title="Hold for quick stickers"' : '') + '>' + (window.rcAvatars ? '<span class="seat-av">' + window.rcAvatars.svg(window.rcAvatars.mine(), 40, me.name) + '</span>' : esc(me.name.charAt(0).toUpperCase())) + '</div>' +
      '<div class="count"><b>' + esc(me.name) + '</b><br>' + me.score + ' pts</div>';
  }

  function renderCenter(v) {
    const myTurn = v.phase === 'play' && v.turn === v.you;
    const canDraw = myTurn && v.pendingDrawn === null;
    $('deck').innerHTML = backHTML() + backHTML() + '<span class="deck-label">' + v.deckCount + ' left</span>';
    $('deck').disabled = !canDraw;
    $('deck').classList.toggle('can', canDraw && v.legal.length === 0);
    if (!v.top || v.top.id !== lastTop) {
      lastTop = v.top ? v.top.id : null;
      $('pile').innerHTML = cardHTML(v.top) + '<span class="colorchip"></span>';
    }
    const chip = $('pile').querySelector('.colorchip');
    if (chip) chip.innerHTML = v.color ? '<i style="--c:' + SUIT_COLOR[v.color] + '"></i>' + SUIT_LABEL[v.color] : '<i style="--c:#888"></i>Any suit';
    $('direction').classList.toggle('rev', v.direction === -1);
    if (lastDir !== v.direction) {
      const cw = v.direction !== -1;
      $('dirLabel').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        (cw ? '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/>' : '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>') + '</svg>' + (cw ? 'Clockwise' : 'Anticlockwise');
      if (lastDir !== null) { const l = $('dirLabel'); l.classList.remove('pop'); void l.offsetWidth; l.classList.add('pop'); }
      lastDir = v.direction;
      placeChevrons();
    }
    let badge = $('pile').querySelector('.stackbadge');
    if (!badge) { badge = document.createElement('span'); badge.className = 'stackbadge'; $('pile').appendChild(badge); }
    const pend = v.phase === 'play' ? (v.pending || 0) : 0;
    badge.classList.toggle('hidden', !pend);
    badge.setAttribute('aria-label', pend ? pend + ' cards waiting for ' + (v.turn === v.you ? 'you' : nm(v.turn, false)) : '');
    if (pend) {
      const who = v.turn === v.you ? 'for you' : 'for ' + nm(v.turn);
      const html = '+' + pend + '<small>' + esc(who) + '</small>';
      if (badge.innerHTML !== html) {
        const grew = !badge.firstChild || badge.firstChild.textContent !== '+' + pend;
        badge.innerHTML = html;
        if (grew) { badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop'); }
      }
    }
  }

  /* Room turn timer (30 s): a draining bar with the seconds left. When it runs out the server discards your lowest
     number card of the element, or draws for you (never Brahma, Mahakal or action cards; always draws on your last card). */
  let clockEnd = 0, clockMine = false, clockTick = null, clockBuzzed = false;
  let clockTotal = 0, clockBeat = 0;
  function setTurnClock(end, mine) {
    if (end !== clockEnd) { clockBuzzed = false; clockTotal = end ? Math.max(1000, end - Date.now()) : 0; }
    clockEnd = end; clockMine = mine;
    if (!clockTick) clockTick = setInterval(paintTurnClock, 250);
    paintTurnClock();
  }
  // The shared Royal Club turn timer (rc-ui.css): a ring that empties, saffron and pulsing in the last 5 seconds.
  function paintTurnClock() {
    const el = $('turnTimer'); if (!el) return;
    const left = clockEnd ? Math.max(0, clockEnd - Date.now()) : 0;
    el.classList.toggle('hidden', !left);
    if (!left) return;
    const secs = Math.ceil(left / 1000);
    el.querySelector('b').textContent = secs;
    el.style.setProperty('--p', String(Math.min(1, left / (clockTotal || 30000))));
    el.setAttribute('aria-label', secs + ' seconds left' + (clockMine ? '' : ' for this player'));
    el.classList.toggle('mine', clockMine);
    el.classList.toggle('low', secs <= 5);
    // your own turn: a heartbeat from 10 s, twice as fast with a tick in the last 5 (rc-sfx.js beat)
    if (clockMine && secs !== clockBeat) { clockBeat = secs; if (!Sound.muted) try { window.rcSfx && window.rcSfx.beat && window.rcSfx.beat(secs); } catch (e) { /* no sound */ } }
    if (clockMine && secs <= 5 && !clockBuzzed) { clockBuzzed = true; try { navigator.vibrate && navigator.vibrate(80); } catch (e) { /* not supported */ } }
  }

  function renderStatus(v) {
    const myTurn = v.phase === 'play' && v.turn === v.you;
    const msg = $('statusMsg');
    msg.classList.toggle('turn', myTurn);
    if (v.phase !== 'play') msg.textContent = '';
    else if (myTurn && v.pending) msg.textContent = v.legal.length ? '+' + v.pending + ' waiting! Answer it or take them' : '+' + v.pending + ' waiting! No answer, take them';
    else if (myTurn && v.pendingDrawn !== null) msg.textContent = 'It fits! Play it or keep it';
    else if (myTurn) msg.textContent = v.legal.length ? 'Your turn' : 'No match: tap the deck to draw';
    else msg.textContent = nm(v.turn) + ' is thinking…';
    const jodiSoon = (v.jodi || []).length && (v.hand.length === 3 || v.hand.length === 4);
    const needEkah = myTurn && (v.hand.length === 2 || jodiSoon);
    if (!needEkah) armed = false;
    $('ekahBtn').classList.toggle('hidden', !needEkah);
    $('ekahBtn').classList.toggle('armed', armed);
    $('ekahBtn').classList.toggle('nudge', needEkah && !armed);
    $('ekahBtn').textContent = armed ? 'EKAH! ✓' : 'EKAH!';
    $('passBtn').classList.toggle('hidden', !(myTurn && v.pendingDrawn !== null));
    $('takeBtn').classList.toggle('hidden', !(myTurn && v.pending));
    if (myTurn && v.pending) $('takeBtn').textContent = 'Take ' + v.pending + ' cards';
  }

  let handKey = '';
  function renderHand(v, first) {
    const myTurn = v.phase === 'play' && v.turn === v.you;
    const hand = sortHand(v.hand);
    const legal = new Set(v.legal), jodi = new Set(v.jodi || []);
    /* the server sends a fresh state every move; leave the cards alone unless something about them changed */
    const key = myTurn + '|' + hand.map((c) => c.id + (legal.has(c.id) ? 'p' : '') + (jodi.has(c.id) ? 'j' : '')).join(',');
    if (!first && key === handKey) return;
    handKey = key;
    const nowIds = new Set(hand.map((c) => c.id));
    $('hand').innerHTML = hand.map((c) => {
      const ok = legal.has(c.id);
      const cls = (ok ? ' playable' : (myTurn ? ' dim' : '')) + (!first && !prevHand.has(c.id) ? ' new' : '');
      return cardHTML(c, 'button', 'data-id="' + c.id + '"' + (ok ? '' : ' tabindex="-1"'))
        .replace('class="card', 'class="card' + cls)
        .replace(/<\/button>$/, (jodi.has(c.id) ? '<span class="jodi-tag">JODI</span>' : '') + '</button>');
    }).join('');
    prevHand = nowIds;
    $('hand').classList.toggle('undealt', dealing);
    $('hand').classList.toggle('myturn', myTurn && !dealing);
    if (myTurn && !dealing) cardTip(v, hand, legal, jodi);
    /* place new cards without the slide transition, then let later moves (resizing) animate */
    const els = Array.from($('hand').children);
    els.forEach((el) => { el.style.transition = 'none'; });
    arrangeHand();
    requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((el) => { el.style.transition = ''; })));
  }

  /* The first time you can play each special card (or a Jodi), a short tip says what it does. Once per phone. */
  const TIP_KEY = 'rc-ekah-tips';
  const CARD_TIPS = {
    rin: 'Rin: the next player takes 2 cards and misses a turn, unless they answer with their own Rin.',
    maya: 'Maya: the next player misses their turn.',
    chakra: 'Chakra: play turns the other way. With 2 players you play again.',
    brahma: 'Brahma is wild: play it on anything and choose the next colour.',
    mahakal: 'Mahakal is the strongest card: wild, and the next player takes 4.',
    jodi: 'Two matching cards glow with JODI: play them together to use that colour\u2019s power.'
  };
  function cardTip(v, hand, legal, jodi) {
    let seen = {}; try { seen = JSON.parse(store.get(TIP_KEY) || '{}') || {}; } catch (e) { seen = {}; }
    let k = null;
    if (jodi.size && !seen.jodi) k = 'jodi';
    else { const c = hand.find((x) => legal.has(x.id) && CARD_TIPS[x.type] && !seen[x.type]); if (c) k = c.type; }
    if (!k) return;
    seen[k] = 1; store.set(TIP_KEY, JSON.stringify(seen));
    setTimeout(() => toast('Tip · ' + CARD_TIPS[k]), 500);
  }

  /* Your cards sit on a gentle arc that flattens as your hand grows. From 12 cards they split into two rows,
     the back row raised, so every card shows its corner and stays big enough to tap. */
  const TWO_ROWS_AT = 12;
  function arrangeHand() {
    const h = $('hand');
    const cards = Array.from(h.children);
    const n = cards.length;
    if (!n) return;
    h.classList.toggle('two', n >= TWO_ROWS_AT);      // set first: two rows use slightly smaller cards
    const W = h.clientWidth, cw = cards[0].offsetWidth, ch = cards[0].offsetHeight;
    const rows = n >= TWO_ROWS_AT ? [cards.slice(0, Math.ceil(n / 2)), cards.slice(Math.ceil(n / 2))] : [cards];
    const rowGap = rows.length > 1 ? Math.round(ch * 0.46) : 0;
    let bottom = 0, z = 1;
    rows.forEach((row, r) => {
      const m = row.length;
      /* leave room at both ends for the tilt of the outer cards, so none hangs off the screen */
      let sp = m > 1 ? Math.min(cw * 0.62, (W - cw * 1.75 - 12) / (m - 1)) : 0;
      sp = Math.max(sp, Math.min(12, cw * 0.2));
      const R = Math.max(W * 1.15, 360) * (1 + Math.max(0, m - 8) * 0.1) * (rows.length > 1 ? 1.4 : 1);
      const y0 = 18 + r * rowGap;
      row.forEach((el, i) => {
        const x = (i - (m - 1) / 2) * sp;
        const sag = R - Math.sqrt(Math.max(0, R * R - x * x));
        const deg = Math.asin(Math.max(-1, Math.min(1, x / R))) * 180 / Math.PI;
        el.style.left = (W / 2 + x - cw / 2) + 'px';
        el.style.top = (y0 + sag) + 'px';
        el.style.setProperty('--rot', deg.toFixed(2) + 'deg');
        el.style.zIndex = String(z++);
        bottom = Math.max(bottom, y0 + sag + ch);
      });
    });
    h.style.height = Math.ceil(bottom + 6) + 'px';
  }

  /* Seats around the table like Royal Club Spades: you at the bottom, others from your left, over the top, to your right. */
  function seatAngles(k) {
    if (k === 1) return [90];
    if (k === 2) return [165, 15];
    if (k === 3) return [180, 90, 0];
    return Array.from({ length: k }, (_, j) => 200 - j * 220 / (k - 1));
  }
  function layout() {
    if (!view || $('game').classList.contains('hidden')) return;
    const arena = $('arena'), W = arena.clientWidth, H = arena.clientHeight;
    const seats = Array.from($('opps').children);
    const felt = $('felt');
    // One table for every number of players: its size and shape depend only on the screen, never on how many sit
    // round it. A band is always kept free at each side for the side seats; the seat at the top sits on the table's
    // rim, so the table can use the height that used to sit empty above it.
    const sw = seats.length ? seats[0].offsetWidth : 84;
    const sh = seats.length ? Math.max(...seats.map((el) => el.offsetHeight)) : 92;
    if (seats.length) {
      const ang = seatAngles(seats.length);
      const rx = Math.max(0, W / 2 - sw / 2 - 2), ry = Math.max(0, H / 2 - sh / 2 - 2);
      seats.forEach((el, j) => {
        const a = ang[j] * Math.PI / 180;
        el.style.left = (W / 2 + rx * Math.cos(a) - sw / 2) + 'px';
        el.style.top = (H / 2 - ry * Math.sin(a) - el.offsetHeight / 2) + 'px';
      });
    }
    const T = Math.round(sh * 0.55), fh = H - T - 8;
    const side = Math.round(sw * 0.72 + 4);
    const fw = Math.max(150, Math.min(W - 2 * side, Math.round(fh * 0.75)));   // a tall oval, at most 3:4; side seats just touch its rim
    const L = Math.round((W - fw) / 2);
    felt.style.left = felt.style.right = L + 'px';
    felt.style.top = T + 'px';
    felt.style.bottom = '8px';
    // what lies on the table's top edge (the top seat's lower half and its cards) and its bottom edge (your seat)
    felt.style.setProperty('--top-clear', Math.max(0, sh + 34 - T) + 'px');
    const handCw = $('hand').firstElementChild ? $('hand').firstElementChild.offsetWidth : 80;
    const room = fh - Math.max(0, sh + 34 - T) - 46 - 44;        // under the caption, above your seat
    feltCw = Math.round(Math.max(38, Math.min(handCw, (room - 22) / 1.5, (fw - 2 * Math.max(0, sw - side) - 40) / 2.5)));
    felt.style.setProperty('--cw', feltCw + 'px');
    placeChevrons();
  }
  /* Four glowing arrows ride round the table in the direction of play (clockwise on screen when direction is 1:
     you at the bottom, then the seats from your left, over the top, to your right). */
  function placeChevrons() {
    const d = $('direction'); if (!d || !view) return;
    const w = d.clientWidth, h = d.clientHeight; if (!w || !h) return;
    const rx = w / 2, ry = h / 2, cw = view.direction !== -1;
    const angles = [135, 45, -45, -135];            // top-left, top-right, bottom-right, bottom-left (clockwise order)
    d.querySelectorAll('.chev').forEach((el, k) => {
      const a = angles[k] * Math.PI / 180;
      const x = rx + rx * Math.cos(a), y = ry - ry * Math.sin(a);
      let deg = Math.atan2(ry * Math.cos(a), rx * Math.sin(a)) * 180 / Math.PI;   // clockwise tangent on screen
      if (!cw) deg += 180;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
      el.style.setProperty('--d', ((cw ? k : 3 - k) * 0.4) + 's');
    });
  }
  window.addEventListener('resize', () => { if (view) { arrangeHand(); layout(); placeChevrons(); } });
  // your bar can change height (a button appears, the message wraps): keep the table fitted to what is left
  if (window.ResizeObserver) { let rq = 0; new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { if (view) layout(); }); }).observe(document.querySelector('.mybar')); }

  // ---------- effects: flying cards, bubbles by the seats ----------
  function flyCard(html, from, to, cw, done, delay, endScale, spin) {
    if (REDUCED || !from || !to) { if (done) done(); return; }
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const w = cw, h = cw * 1.5;
    const x0 = a.left + a.width / 2 - w / 2, y0 = a.top + a.height / 2 - h / 2;
    const x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
    const el = document.createElement('div');
    el.className = 'fly';
    el.style.setProperty('--cw', cw + 'px');
    el.innerHTML = html;
    el.style.transform = 'translate(' + x0 + 'px,' + y0 + 'px) scale(.55) rotate(' + (spin ? -200 : -14) + 'deg)';
    $('fx').appendChild(el);
    let fin = false;
    const end = () => { if (fin) return; fin = true; el.remove(); if (done) done(); };
    setTimeout(() => {
      requestAnimationFrame(() => { el.style.transform = 'translate(' + x1 + 'px,' + y1 + 'px) scale(' + (endScale || 1) + ') rotate(0deg)'; });
    }, (delay || 0) + 16);
    el.addEventListener('transitionend', end);
    setTimeout(end, (delay || 0) + 800);
  }
  /* A new round: is this the moment the cards were dealt (no card played or drawn since)? */
  function isFreshDeal(v, first) {
    const evs = v.events || [];
    const r = evs.slice().reverse().find((e) => e.type === 'round');
    if (!r || r.round !== v.round) return false;
    if (!first && !(lastSeq !== null && r.seq > lastSeq)) return false;
    return !evs.some((e) => e.seq > r.seq && /^(play|draw|draws|pass|catch|caught)$/.test(e.type));
  }
  /* Deal: card backs fly from the deck to every seat in turn, one at a time; then your hand turns face up and the
     first card is turned over onto the pile. Your cards stay hidden until they have arrived. */
  function startDeal(v) {
    dealTimers.forEach(clearTimeout); dealTimers = [];
    if (REDUCED) return;
    const n = v.players.length, per = 7, total = n * per;
    const step = Math.max(28, Math.min(70, Math.round(1500 / total)));
    const dealer = ((v.turn - (v.direction || 1)) % n + n) % n;   // the player before the first to play
    dealing = true;
    $('hand').classList.add('undealt');
    $('pile').classList.add('undealt');
    /* the deck is shuffled first (sound), then the cards go out */
    const SHUF = 700;
    Sound.shuffle();
    const dealMs = SHUF + total * step + 450;
    dealUntil = Date.now() + dealMs + 900;
    for (let k = 0; k < total; k++) {
      const pi = (dealer + 1 + k) % n;
      dealTimers.push(setTimeout(() => {
        if (!view) return;
        // your cards spin off the deck and land with a tiny tick; the others slide to their seats
        flyCard(backHTML(), $('deck'), pi === view.you ? $('hand') : seatEl(pi), feltCw, null, 0, pi === view.you ? 1 : 0.5, pi === view.you);
        if (pi === view.you) { try { navigator.vibrate && navigator.vibrate(6); } catch (e) { /* none */ } }
        if (k % 2 === 0) Sound.deal();
      }, SHUF + k * step));
    }
    dealTimers.push(setTimeout(() => {
      dealing = false;
      const cards = Array.from($('hand').children);
      cards.forEach((el, i) => { el.style.setProperty('--fd', (i * 0.05) + 's'); el.classList.add('flipin'); });
      $('hand').classList.remove('undealt');
      Sound.play('play', 0.1);
      dealTimers.push(setTimeout(() => {
        $('pile').classList.remove('undealt');
        $('pile').classList.remove('reveal'); void $('pile').offsetWidth; $('pile').classList.add('reveal');
        Sound.play('play');
        cards.forEach((el) => el.classList.remove('flipin'));
      }, 420 + cards.length * 50));
    }, dealMs));
  }
  function stopDeal() {
    dealTimers.forEach(clearTimeout); dealTimers = [];
    dealing = false; dealUntil = 0;
    $('hand').classList.remove('undealt'); $('pile').classList.remove('undealt');
  }
  function bubble(pi, text, kind, color, delay) {
    setTimeout(() => {
      const el = seatEl(pi);
      if (!el || $('game').classList.contains('hidden')) return;
      const r = el.getBoundingClientRect();
      const b = document.createElement('div');
      const below = r.top < 90, right = r.left + r.width / 2 < window.innerWidth / 2;
      b.className = 'bubble ' + (kind || '') + (below ? ' side ' + (right ? 'right' : 'left') : '');
      if (color) b.style.setProperty('--c', color);
      b.textContent = text;
      b.style.left = (below ? (right ? r.right + 8 : r.left - 8) : r.left + r.width / 2) + 'px';
      b.style.top = (below ? r.top + r.height / 2 : r.top - 6) + 'px';
      $('fx').appendChild(b);
      setTimeout(() => b.remove(), 2300);
    }, delay || 0);
  }
  /* the computer characters react in their own way (rc-characters.js); games against the computer only */
  function charSay(v, pi, event, delay, force) {
    if (!window.rcCharacters || (ctrl && ctrl.online) || pi === v.you || !v.players[pi] || !v.players[pi].isBot) return;
    const line = window.rcCharacters.say(v.players[pi].name, event, force);
    if (!line) return;
    if (line.text) { bubble(pi, line.text, 'talk', null, delay); return; }
    setTimeout(() => {
      const el = seatEl(pi);
      if (!el || $('game').classList.contains('hidden')) return;
      const r = el.getBoundingClientRect(), below = r.top < 90, b = document.createElement('div');
      b.className = 'bubble stk' + (below ? ' below' : '');
      b.innerHTML = '<img src="/stickers/' + line.sticker + '.webp" alt="" width="64" height="64">';
      b.style.left = (r.left + r.width / 2) + 'px';
      b.style.top = (below ? r.bottom + 6 : r.top - 6) + 'px';
      $('fx').appendChild(b);
      setTimeout(() => b.remove(), 2600);
    }, delay || 0);
  }
  const SOUND_FOR = { maya: 'maya', chakra: 'chakra', rin: 'rin', brahma: 'brahma', mahakal: 'mahakal' };

  function handleEvents(v, first) {
    if (first || lastSeq === null) {
      lastSeq = v.seq;
      const lp = v.events.slice().reverse().find((e) => e.type === 'play');
      $('lastMove').textContent = lp && v.phase === 'play' ? playText(lp) : '';
      return;
    }
    const fresh = v.events.filter((e) => e.seq > lastSeq);
    lastSeq = v.seq;
    noteMoments(v, fresh);
    let cap = null, lastPlayPi = null;
    const AFTER = 420;
    for (const ev of fresh) {
      switch (ev.type) {
        case 'play': {
          lastPlayPi = ev.pi;
          cap = playText(ev);
          const pileCard = $('pile').querySelector('.card');
          const isTop = v.top && ev.card.id === v.top.id;
          if (isTop && pileCard && !REDUCED) pileCard.style.visibility = 'hidden';
          const from = ev.pi === v.you ? $('hand') : seatEl(ev.pi);
          const html = cardHTML(ev.card);
          if (ev.jodi) flyCard(html, from, $('pile'), feltCw, null, 0);
          flyCard(html, from, $('pile'), feltCw, () => { if (isTop && pileCard) pileCard.style.visibility = ''; }, ev.jodi ? 120 : 0);
          Sound.play('play');
          if (SOUND_FOR[ev.card.type]) Sound.play(SOUND_FOR[ev.card.type], 0.38);
          break;
        }
        case 'draw':
          flyCard(backHTML(), $('deck'), ev.pi === v.you ? $('hand') : seatEl(ev.pi), feltCw, null, 0, 0.6);
          Sound.play('draw');
          if (ev.pi !== v.you) bubble(ev.pi, 'Drew 1', '', null, 200);
          break;
        case 'draws':
          for (let j = 0; j < ev.n; j++) flyCard(backHTML(), $('deck'), ev.pi === v.you ? $('hand') : seatEl(ev.pi), feltCw, null, AFTER + j * 110, 0.6);
          for (let j = 0; j < Math.min(ev.n, 4); j++) Sound.play('draw', (AFTER + j * 110) / 1000);
          bubble(ev.pi, '+' + ev.n + (ev.n === 1 ? ' card' : ' cards'), 'bad', null, AFTER);
          if (ev.n >= 2 && lastPlayPi !== null && lastPlayPi !== ev.pi) {
            if (ev.pi === v.you) charSay(v, lastPlayPi, 'hitYou', AFTER + 900);
            else if (lastPlayPi === v.you) charSay(v, ev.pi, 'hitBy', AFTER + 900);
          }
          if (ev.n >= 2) cap = (ev.pi === v.you ? 'You took ' : nm(ev.pi) + ' took ') + ev.n + ' cards';
          break;
        case 'skip':
          bubble(ev.pi, 'Skipped', 'bad', null, AFTER);
          break;
        case 'stack':
          bubble(ev.to, '+' + ev.n + ' coming!', 'bad', null, AFTER);
          cap = (ev.pi === v.you ? 'You' : nm(ev.pi)) + ' made it +' + ev.n + ' for ' + (ev.to === v.you ? 'you' : nm(ev.to, false));
          if (ev.to === v.you) Sound.play('turn', 0.3);
          break;
        case 'dodge':
          bubble(ev.pi, 'Dodged!', 'gold', null, AFTER);
          bubble(ev.to, '+' + ev.n + ' coming!', 'bad', null, AFTER + 250);
          cap = (ev.pi === v.you ? 'You' : nm(ev.pi)) + ' dodged with Maya: +' + ev.n + ' moves to ' + (ev.to === v.you ? 'you' : nm(ev.to, false));
          break;
        case 'reverse':
          if (lastPlayPi !== null) bubble(lastPlayPi, 'Reversed', 'gold', null, AFTER);
          cap = 'Direction reversed';
          { const d = $('direction'); d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip'); }
          break;
        case 'pass-on': {   // a Maya or Chakra answered a waiting Rin / Mahakal: the cards still wait
          const who = ev.pi === v.you ? 'You' : nm(ev.pi);
          const to = ev.to === v.you ? 'you' : nm(ev.to, false);
          if (ev.to === ev.pi) {
            bubble(ev.pi, 'Play again!', 'gold', null, AFTER);
            cap = who + (ev.pi === v.you ? ' play' : ' plays') + ' again: +' + ev.n + ' still waiting';
          } else {
            bubble(ev.to, '+' + ev.n + ' to answer', 'bad', null, AFTER + 200);
            cap = who + ' used ' + (ev.card === 'chakra' ? 'Chakra' : 'Maya') + ': now ' + to + ' must answer +' + ev.n;
          }
          if (ev.to === v.you) Sound.play('turn', 0.3);
          break;
        }
        case 'ekah':
          bubble(ev.pi, 'EKAH!', 'gold', null, 150);
          Sound.play('ekah', 0.15);
          break;
        case 'caught':
          bubble(ev.pi, 'Caught! +2', 'bad', null, 0);
          bubble(ev.by, 'Caught ' + nm(ev.pi, false) + '!', 'gold', null, 150);
          Sound.play('caught');
          cap = nm(ev.by) + ' caught ' + nm(ev.pi, false) + ' without EKAH!';
          break;
        case 'jodi':
          bubble(ev.pi, 'JODI · ' + SUIT_LABEL[ev.suit], 'suit', SUIT_COLOR[ev.suit], 250);
          Sound.play('jodi', 0.3);
          break;
        case 'peek':
          bubble(ev.pi, 'Looked at a card', 'suit', SUIT_COLOR.JAL, AFTER);
          cap = nm(ev.pi) + ' looked at one of ' + (ev.target === v.you ? 'your' : nm(ev.target) + '\'s') + ' cards';
          break;
        case 'give':
          bubble(ev.to, '+1 card from ' + nm(ev.pi, false), 'suit', SUIT_COLOR.VAYU, AFTER);
          flyCard(backHTML(), seatEl(ev.pi) || $('hand'), ev.to === v.you ? $('hand') : seatEl(ev.to), feltCw, null, AFTER, 0.6);
          cap = nm(ev.pi) + ' gave a card to ' + nm(ev.to, false);
          break;
        case 'jodiDiscard':
          bubble(ev.pi, 'Discarded ' + E.cardName(ev.card), 'suit', SUIT_COLOR.PRITHVI, AFTER);
          break;
        case 'pass':
          if (ev.pi !== v.you) bubble(ev.pi, 'Kept it', '', null, 0);
          break;
        case 'reshuffle':
          cap = 'Pile shuffled back into the deck';
          Sound.shuffle(AFTER / 1000);
          break;
        case 'round':
          cap = 'Round ' + ev.round;
          break;
        default:
          break;
      }
    }
    if (cap !== null) $('lastMove').textContent = cap;
    if (v.phase !== 'play') $('lastMove').textContent = '';
  }

  /* Round moments for the result sheet: the biggest hit, EKAH calls and catches, Jodis, cards you played. */
  let moments = null;
  function noteMoments(v, fresh) {
    if (!moments || moments.round !== v.round) moments = { round: v.round, plays: 0, hit: null, ekah: 0, caught: [], jodi: 0, drew: 0 };
    for (const ev of fresh) {
      if (ev.type === 'play' && ev.pi === v.you) moments.plays++;
      else if (ev.type === 'draws' && ev.n >= 2 && (!moments.hit || ev.n > moments.hit.n)) moments.hit = { pi: ev.pi, n: ev.n };
      else if (ev.type === 'draw' && ev.pi === v.you) moments.drew++;
      else if (ev.type === 'ekah') moments.ekah++;
      else if (ev.type === 'caught') moments.caught.push(ev.pi);
      else if (ev.type === 'jodi') moments.jodi++;
    }
  }
  function momentsHTML(v) {
    const m = moments; if (!m || m.round !== v.round) return '';
    const out = [];
    if (m.hit) out.push((m.hit.pi === v.you ? 'You took' : esc(v.players[m.hit.pi].name) + ' took') + ' +' + m.hit.n + ' in one go');
    if (m.plays) out.push('You played ' + m.plays + (m.plays === 1 ? ' card' : ' cards'));
    if (m.drew) out.push('You drew ' + m.drew);
    if (m.jodi) out.push(m.jodi + (m.jodi === 1 ? ' Jodi' : ' Jodis'));
    if (m.ekah) out.push(m.ekah + ' EKAH ' + (m.ekah === 1 ? 'call' : 'calls'));
    m.caught.forEach((pi) => out.push((pi === v.you ? 'You were' : esc(v.players[pi].name) + ' was') + ' caught'));
    return out.length ? '<ul class="recap" aria-label="Round moments">' + out.slice(0, 5).map((t) => '<li>' + t + '</li>').join('') + '</ul>' : '';
  }

  function handlePeek(v, first) {
    if (!v.peek || !v.peek.seq) return;
    if (first) { lastPeekSeq = Math.max(lastPeekSeq, v.peek.seq); return; }
    if (v.peek.seq <= lastPeekSeq) return;
    lastPeekSeq = v.peek.seq;
    setTimeout(() => {
      $('peekTitle').textContent = nm(v.peek.target) + '\'s card';
      $('peekCard').innerHTML = cardHTML(v.peek.card);
      $('peekOverlay').classList.remove('hidden');
      clearTimeout(peekTimer);
      peekTimer = setTimeout(() => $('peekOverlay').classList.add('hidden'), 3500);
    }, 650);
  }
  $('peekClose').addEventListener('click', () => { clearTimeout(peekTimer); $('peekOverlay').classList.add('hidden'); });

  // ---------- end of a round: winner moment, then scores ----------
  function clearCelebration() {
    celebrateTimers.forEach(clearTimeout);
    celebrateTimers = [];
    $('fx').querySelectorAll('.banner, .confetti, .tally, .peacock, .fly').forEach((el) => el.remove());
  }
  function handleRound(v, prev, first) {
    const over = v.phase === 'roundOver' || v.phase === 'matchOver';
    if (!over) {
      if (celebrated !== null) { clearCelebration(); celebrated = null; winnerPi = null; renderSeats(v); renderMe(v); layout(); }
      $('resultOverlay').classList.add('hidden');
      if (v.phase === 'play') scoresBefore = v.players.map((p) => p.score);
      return;
    }
    const key = v.round + ':' + v.winner + ':' + v.phase;
    if (celebrated === key) {
      if (!$('resultOverlay').classList.contains('hidden')) showResults(v, false);
      return;
    }
    celebrated = key;
    winnerPi = v.winner;
    // the coins and XP card (rc-rewards.js) waits until the win banner and the scores have shown
    if (v.phase === 'matchOver' && !first) window.rcCelebrateAfter = Math.max(window.rcCelebrateAfter || 0, Date.now() + 7600);
    if (v.phase === 'matchOver' && !first && window.rcReport) window.rcReport('ekah', v.winner === v.you ? 'win' : 'lose', { online: !!(ctrl && ctrl.online), score: v.players[v.you] ? v.players[v.you].score : undefined });
    renderSeats(v); renderMe(v); layout();
    if (first || !prev || prev.phase !== 'play') { showResults(v, false); return; }
    celebrateTimers.push(setTimeout(() => celebrate(v), 500));
    if (v.winner === v.you) { const bots = v.players.map((p, i) => (p.isBot ? i : -1)).filter((i) => i >= 0); if (bots.length) charSay(v, bots[Math.floor(Math.random() * bots.length)], 'youWin', 1300, true); }
    else charSay(v, v.winner, 'theyWin', 1300, true);
    // celebrate() shows the scores when it is done
  }
  /* The winner's moment.
     Every round: the cards left in the other players' hands fly across the table to the winner (that is where the
     points come from) while the points count up beside them; then a short banner.
     Winning the match yourself: the "card peacock" - a fan of cards in the four suit colours opens behind your avatar,
     golden rays turn, the crown drops on. Then the scores. */
  function celebrate(v) {
    const w = v.winner, match = v.phase === 'matchOver', mine = w === v.you;
    Sound.play('win');
    const to = seatEl(w);
    let k = 0;
    if (!REDUCED && to) {
      v.players.forEach((p, i) => {
        if (i === w) return;
        const cards = (i === v.you ? v.hand : p.hand) || [];
        const from = i === v.you ? $('hand') : seatEl(i);
        cards.slice(0, 6).forEach((c) => { flyCard(cardHTML(c), from, to, Math.round(feltCw * .8), null, 120 + k * 75, .4, false); k++; });
      });
    }
    const flyMs = k ? 120 + k * 75 + 650 : 0;
    if (to && v.roundPoints > 0) {
      const r = to.getBoundingClientRect(), t = document.createElement('div');
      t.className = 'tally';
      t.style.left = (r.left + r.width / 2) + 'px';
      t.style.top = Math.max(8, r.top - 46) + 'px';
      $('fx').appendChild(t);
      countUp(t, 0, v.roundPoints, Math.max(500, flyMs - 200));
      const fmt = () => { t.textContent = '+' + t.textContent.replace(/^\+/, ''); };
      const iv = setInterval(fmt, 30); celebrateTimers.push(setTimeout(() => { clearInterval(iv); fmt(); }, flyMs + 50));
    }
    celebrateTimers.push(setTimeout(() => {
      if (match && mine) { peacock(v); celebrateTimers.push(setTimeout(() => showResults(v, true), 3800)); return; }
      const banner = document.createElement('div');
      banner.className = 'banner';
      banner.setAttribute('role', 'status');
      banner.innerHTML = CROWN.replace('class="crown"', '') +
        '<b>' + esc(mine ? (match ? 'You win the match!' : 'You win the round!') : v.players[w].name + (match ? ' wins the match!' : ' wins the round!')) + '</b>' +
        '<small>+' + v.roundPoints + ' points · tap to see scores</small>';
      banner.addEventListener('click', () => { clearCelebration(); showResults(view, true); });
      $('fx').appendChild(banner);
      celebrateTimers.push(setTimeout(() => showResults(v, true), 2200));
    }, flyMs));
  }
  /* the card peacock (winning the match): 13 cards fan out behind your avatar like a peacock's tail */
  function peacock(v) {
    const SUITS = ['AGNI', 'JAL', 'PRITHVI', 'VAYU'], fan = [];
    for (let i = 0; i < 13; i++) {
      const c = i === 6 ? { type: 'mahakal', suit: null } : i === 3 || i === 9 ? { type: 'maya', suit: SUITS[i % 4] } : { type: 'num', suit: SUITS[i % 4], value: (i * 7) % 9 + 1 };
      fan.push('<span class="pk-card" style="--i:' + i + ';--a:' + (-84 + i * 14) + 'deg">' + cardHTML(c) + '</span>');
    }
    const p = v.players[v.you], el = document.createElement('div');
    el.className = 'peacock';
    el.setAttribute('role', 'status');
    el.innerHTML = '<div class="pk-rays"></div><div class="pk-fan">' + fan.join('') + '</div>' +
      '<div class="pk-av">' + seatAvatar(v.you, p) + '</div>' + CROWN.replace('class="crown"', 'class="pk-crown"') +
      '<b class="pk-rib">MATCH WON!</b><small class="pk-sub">' + p.score + ' points · tap to see scores</small>';
    el.addEventListener('click', () => { clearCelebration(); showResults(view, true); });
    $('fx').appendChild(el);
    if (!REDUCED) {
      const colors = [SUIT_COLOR.AGNI, SUIT_COLOR.JAL, SUIT_COLOR.PRITHVI, SUIT_COLOR.VAYU, '#FFC93C'];
      for (let i = 0; i < 60; i++) {
        const c = document.createElement('i');
        c.className = 'confetti';
        c.style.left = (Math.random() * 100) + 'vw';
        c.style.background = colors[i % colors.length];
        c.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
        c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
        c.style.animationDuration = (1.8 + Math.random() * 1.6) + 's';
        c.style.animationDelay = (1 + Math.random() * 0.8) + 's';
        $('fx').appendChild(c);
      }
    }
  }
  function countUp(el, from, to, ms) {
    if (REDUCED || from === to) { el.textContent = to; return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = from;
    requestAnimationFrame(step);
  }
  function showResults(v, animate) {
    clearCelebration();
    const w = v.winner, match = v.phase === 'matchOver';
    $('resTitle').textContent = (w === v.you ? 'You win' : v.players[w].name + ' wins') + (match ? ' the match!' : ' the round!');
    $('resSub').innerHTML = esc('+' + v.roundPoints + ' points from the cards left in other hands' + (match ? '' : ' · first to ' + v.target + ' wins')) + momentsHTML(v);
    const rows = v.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score);
    $('resScores').innerHTML = '<tr><td><b>Player</b></td><td class="n">Cards left</td><td class="n">Score</td></tr>' +
      rows.map((r) => '<tr class="' + (r.i === w ? 'win' : '') + '"><td>' + esc(r.i === v.you ? r.p.name + ' (you)' : r.p.name) +
        (r.i === w ? '<span class="plus">+' + v.roundPoints + '</span>' : '') + '</td><td class="n">' + r.p.count + '</td><td class="n" data-score="' + r.i + '">' + r.p.score + '</td></tr>').join('');
    if (animate && scoresBefore && scoresBefore[w] !== undefined) {
      const cell = $('resScores').querySelector('[data-score="' + w + '"]');
      if (cell) countUp(cell, scoresBefore[w], v.players[w].score, 1000);
    }
    const hostOnly = match && ctrl && ctrl.online && !ctrl.isHost;
    $('nextRound').textContent = hostOnly ? 'Waiting for the host' : (match ? 'Rematch' : 'Next round');
    $('nextRound').disabled = !!hostOnly;
    $('resultOverlay').classList.remove('hidden');
  }

  // ---------- input ----------
  $('hand').addEventListener('click', (e) => {
    const b = e.target.closest('.card');
    if (!b || !view || dealing) return;
    if (!b.classList.contains('playable')) { const why = whyNot(view, Number(b.dataset.id)); if (why) toast(why); return; }
    const id = Number(b.dataset.id);
    const card = view.hand.find((c) => c.id === id);
    if (!card) return;
    if ((view.jodi || []).includes(id)) { openJodi(card); return; }
    if (!card.suit) { openPicker(id); return; }
    play(id);
  });
  /* a short, friendly reason when a dim card is tapped */
  function whyNot(v, id) {
    const card = (v.hand || []).find((c) => c.id === id);
    if (!card) return '';
    if (v.phase !== 'play') return '';
    if (v.turn !== v.you) return 'Wait for your turn';
    if (v.pendingDrawn !== null && v.pendingDrawn !== undefined) return 'Play the card you just drew, or tap Pass';
    if (v.pending > 0) {
      if (card.type === 'brahma') return 'Brahma can\'t answer waiting cards. Answer with a matching Rin, Maya or Chakra, a Mahakal, or take ' + v.pending;
      return v.pending + ' cards are waiting. Answer with a matching Rin, Maya or Chakra, a Mahakal, or take them';
    }
    const t = v.top, el = v.color ? SUIT_LABEL[v.color] : '';
    const an = (/^[AEIOU]/.test(el) ? 'an ' : 'a ') + el + ' card';
    if (t && t.type === 'num') return 'Play ' + an + ' or another ' + t.value + '. No match? Draw a card';
    if (t && t.suit) return 'Play ' + an + ' or another ' + E.cardName(t).replace(/^\w+ /, '') + '. No match? Draw a card';
    if (el) return 'Play ' + an + '. No match? Draw a card';
    return 'That card does not match. Draw a card';
  }
  function play(id, color) {
    const ekah = armed; armed = false;
    ctrl.act({ type: 'play', cardId: id, color: color, ekah: ekah });
  }
  function openPicker(id) {
    pickFor = id;
    $('picker').innerHTML = E.SUITS.map((s) => '<button style="background:' + SUIT_COLOR[s] + '" data-suit="' + s + '">' + SUIT_LABEL[s] + '</button>').join('');
    $('pickerOverlay').classList.remove('hidden');
    $('picker').querySelector('button').focus();
  }
  $('picker').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-suit]');
    if (!b || pickFor === null) return;
    $('pickerOverlay').classList.add('hidden');
    const id = pickFor; pickFor = null;
    play(id, b.dataset.suit);
  });
  $('pickCancel').addEventListener('click', () => { pickFor = null; $('pickerOverlay').classList.add('hidden'); });
  $('deck').addEventListener('click', () => !dealing && ctrl && ctrl.act({ type: 'draw' }));
  $('passBtn').addEventListener('click', () => ctrl && ctrl.act({ type: 'pass' }));
  $('takeBtn').addEventListener('click', () => ctrl && ctrl.act({ type: 'draw' }));
  $('ekahBtn').addEventListener('click', () => {
    armed = !armed;
    if (armed) { Sound.play('ekah'); toast('EKAH! called. Now play your card'); }
    if (view) renderStatus(view);
  });
  $('opps').addEventListener('click', (e) => {
    const b = e.target.closest('[data-catch]');
    if (b && ctrl) ctrl.act({ type: 'catch', target: Number(b.dataset.catch) });
  });
  $('nextRound').addEventListener('click', () => ctrl && ctrl.act({ type: 'nextRound' }));

  // ---------- Jodi: play both matching cards and use the suit's power ----------
  let jodiFor = null;
  function openJodi(card) {
    const partner = E.partnerOf(view.hand, card);
    if (!partner) { play(card.id); return; }
    jodiFor = card;
    $('jodiTitle').textContent = 'Jodi! ' + SUIT_LABEL[card.suit] + ' ' + card.value + 's';
    $('jodiCards').innerHTML = cardHTML(card) + cardHTML(partner);
    $('jodiPower').innerHTML = '<b>' + SUIT_LABEL[card.suit] + ' power:</b> ' + esc(POWER_TEXT[card.suit]);
    $('jodiStep').innerHTML = '<button class="btn primary" id="jodiGo">Play Jodi</button><button class="btn" id="jodiOne">Play one card</button>';
    $('jodiOverlay').classList.remove('hidden');
    $('jodiGo').focus();
  }
  function closeJodi() { jodiFor = null; $('jodiOverlay').classList.add('hidden'); }
  function sendJodi(power) {
    const card = jodiFor;
    closeJodi();
    if (!card || !ctrl) return;
    const ekah = armed; armed = false;
    ctrl.act({ type: 'play', cardId: card.id, jodi: true, power: power, ekah: ekah });
  }
  function jodiChoices() {
    const card = jodiFor;
    if (!card || !view) return;
    const partner = E.partnerOf(view.hand, card);
    const rest = view.hand.filter((c) => c.id !== card.id && c.id !== partner.id);
    const need = E.powerNeeds(card.suit, rest);
    const left = rest.length - (need === 'number' || need === 'card' ? 1 : 0);
    const ekahLine = left === 1
      ? '<button class="ekahbtn' + (armed ? ' armed' : ' nudge') + '" id="jodiEkah">' + (armed ? 'EKAH! ✓' : 'EKAH!') + '</button><p class="hint">This leaves you with one card. Call EKAH! first.</p>'
      : '';
    if (!need) {
      if (left === 1 && !armed) { $('jodiStep').innerHTML = ekahLine + '<button class="btn primary" id="jodiSend">Play Jodi</button>'; return; }
      sendJodi(undefined);
      return;
    }
    let html = ekahLine;
    if (need === 'player') {
      html += '<p class="hint">Choose whose card you want to see.</p><div class="choose-players">' +
        view.players.map((p, i) => i === view.you ? '' :
          '<button data-target="' + i + '"><span class="avatar" style="--c:' + avatarColor(i) + '">' + esc(p.name.charAt(0).toUpperCase()) + '</span>' + esc(p.name) + '<small>' + p.count + (p.count === 1 ? ' card' : ' cards') + '</small></button>').join('') + '</div>';
    } else {
      const n = view.players.length;
      const next = ((view.you + view.direction) % n + n) % n;
      const pool = sortHand(need === 'number' ? rest.filter((c) => c.type === 'num') : rest);
      html += '<p class="hint">' + (need === 'number' ? 'Choose a number card to discard.' : 'Choose a card to give to ' + esc(view.players[next].name) + '.') + '</p>' +
        '<div class="choose-cards">' + pool.map((c) => cardHTML(c, 'button', 'data-pick="' + c.id + '"')).join('') + '</div>';
    }
    $('jodiStep').innerHTML = html;
  }
  $('jodiStep').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'jodiGo') return jodiChoices();
    if (t.id === 'jodiOne') { const c = jodiFor; closeJodi(); if (c) play(c.id); return; }
    if (t.id === 'jodiEkah') { armed = !armed; if (armed) Sound.play('ekah'); if (view) renderStatus(view); return jodiChoices(); }
    if (t.id === 'jodiSend') return sendJodi(undefined);
    if (t.dataset.target !== undefined) return sendJodi({ target: Number(t.dataset.target) });
    if (t.dataset.pick !== undefined) return sendJodi({ cardId: Number(t.dataset.pick) });
  });
  $('jodiCancel').addEventListener('click', closeJodi);

  // ---------- how to play ----------
  function gcard(c, title, text, dia) {
    return '<div class="gcard' + (dia ? ' has-dia' : '') + '">' + cardHTML(c) + '<div><b>' + title + '</b><span>' + text + '</span></div>' + (dia ? '<div class="gdia" aria-hidden="true">' + dia + '</div>' : '') + '</div>';
  }
  /* small pictures of what happens at the table: seats (gp) joined by arrows */
  const gp = (name, cls, note) => '<span class="gp' + (cls ? ' ' + cls : '') + '"><i>' + name.charAt(0) + '</i>' + (note || name) + '</span>';
  const ga = (t) => '<em>' + (t || '→') + '</em>';
  function buildGuide() {
    const pairs = E.SUITS.map((s) => {
      const c = { type: 'num', suit: s, value: 7 };
      return '<div class="gcard"><div class="pair">' + cardHTML(c) + cardHTML(c) + '</div><div><b>' + SUIT_LABEL[s] + ' · ' + SUIT_ELEMENT[s] + '</b><span>' + POWER_TEXT[s] + '</span></div></div>';
    }).join('');
    $('guideBody').innerHTML =
      '<section><h3>The goal</h3><p>Be the first to play all your cards. The round winner scores points for the cards left in everyone else\'s hands. The first player to reach the winning score wins the match.</p></section>' +
      '<section><h3>Your turn</h3><ol>' +
        '<li>Play one card that matches the top card by <b>suit</b> (colour) or <b>number</b>. Glowing cards in your hand can be played.</li>' +
        '<li>Wild cards can go on anything.</li>' +
        '<li>Can\'t play? Tap the deck to draw one card. If it fits, you can play it straight away or keep it.</li>' +
        '<li>Before you play the card that leaves you with one card, tap <b>EKAH!</b></li></ol></section>' +
      '<section><h3>The four suits and their Jodi powers</h3><p>Hold both copies of the same number in the same suit, for example two Agni 7s, and they get a gold <b>JODI</b> tag. Tap one to play the pair together and use that suit\'s power. A Jodi is your whole turn.</p><div class="gcards">' + pairs + '</div></section>' +
      '<section><h3>Action cards</h3><div class="gcards">' +
        gcard({ type: 'chakra', suit: 'JAL' }, 'Chakra · the wheel', 'Play changes direction. With two players it works like Maya: you play again.',
          '<span class="gwheel">⟲</span>' + gp('You') + ga('←') + gp('Meera') + ga('←') + gp('Arjun') + '<small>the arrows turn round</small>') +
        gcard({ type: 'rin', suit: 'AGNI' }, 'Rin · draw two', 'The next player takes 2 cards and misses their turn, unless they answer with their own Rin, which passes the cards on (+4, +6…).',
          gp('You') + ga() + gp('Meera', 'hit', 'Meera +2') + '<small>or she plays a Rin</small>' + ga() + gp('Arjun', 'hit', 'Arjun +4')) +
        gcard({ type: 'maya', suit: 'VAYU' }, 'Maya · skip', 'The next player misses their turn.',
          gp('You') + ga() + gp('Meera', 'skip', 'Meera skipped') + ga() + gp('Arjun', 'go', 'Arjun plays')) +
      '</div></section>' +
      '<section><h3>Wild cards · play on anything</h3><div class="gcards">' +
        gcard({ type: 'brahma', suit: null }, 'Brahma · wild', 'Play it on anything and choose the suit that comes next.',
          '<span class="gsw"><b style="background:#E8641E"></b><b style="background:#2F63C4"></b><b style="background:#1F9A5C"></b><b style="background:#8a4fd0"></b></span><small>you choose the next colour</small>') +
        gcard({ type: 'mahakal', suit: null }, 'Mahakal · wild draw four', 'The strongest card. Play it on anything, choose the suit, and the next player takes 4 cards and misses their turn, unless they answer it.',
          gp('You') + ga() + gp('Meera', 'hit', 'Meera +4') + '<small>+ you choose the colour</small>') +
      '</div></section>' +
      '<section><h3>Stacking Rin and Mahakal</h3><p>When a Rin or Mahakal is played on you, a red <b>+2</b> or <b>+4</b> appears on the pile. Before you take the cards, you can answer with one of the glowing cards:</p><ul>' +
        '<li><b>Rin</b> adds 2 and passes it on. It must match the top card: any Rin on a Rin, or a Rin of the top card\'s suit (after a Mahakal, the chosen suit).</li>' +
        '<li><b>Mahakal</b> adds 4 and passes it on. Choose the next suit.</li>' +
        '<li><b>Maya or Chakra</b> of the same suit, or the same card in another suit (Prithvi Maya on Agni Maya), keeps its own power and the cards keep waiting. With 2 players both mean <b>play again</b>: you still have to answer the cards. With 3 or more, Chakra turns play round so the player who sent them must answer, and Maya skips the next player so the one after must answer.</li></ul>' +
        '<p>No answer? Tap <b>Take cards</b> (or the deck): you take them all and miss your turn. Brahma cannot answer, and no Jodi while cards are waiting.</p>' +
        '<p><b>Last card:</b> a Maya or Chakra does not answer waiting cards. If it is your last card, you still take the +2 / +4 and the round goes on. Only a Rin or Mahakal passes them on.</p>' +
        '<div class="gcards">' + gcard({ type: 'rin', suit: 'JAL' }, 'Rin on Rin', '+2 becomes +4 for the next player.') + gcard({ type: 'chakra', suit: 'JAL' }, 'Chakra on a Jal Rin', 'With 3 or more players the +2 goes back to the player who sent it.') + '</div>' +
        '<p style="margin-top:8px"><b>House rules:</b> before a game you can switch off stacking, or stop Maya and Chakra from answering.</p></section>' +
      '<section><h3>Calling EKAH!</h3><p>When you are down to one card, everyone must know. Tap <b>EKAH!</b> before you play. If you forget, any player can tap <b>Catch!</b> on your seat before the next move, and you take 2 cards.</p></section>' +
      '<section><h3>Scoring</h3><table class="gscore"><tr><td>Number cards</td><td>Face value (1 to 9)</td></tr><tr><td>Maya, Chakra, Rin</td><td>15 each</td></tr><tr><td>Brahma, Mahakal</td><td>40 each</td></tr></table>' +
        '<p style="margin-top:8px">Pick the winning score before you start: 100, 200, 250, 300, 500, or your own number from 50 to 2000.</p></section>';
  }
  /* Share EKAH: a short version of the rules for WhatsApp, with the link to play */
  function shareRules() {
    const text = 'EKAH, the Indian card game. Match the top card by colour or number. Rin = next player takes 2, Maya = skip, Chakra = turn round, Brahma = wild, Mahakal = wild +4. Two cards left? Call EKAH! First to empty their hand wins the round. Play with me: ' + siteUrl() + '/ekah/';
    if (navigator.share) { navigator.share({ title: 'EKAH rules', text: text }).catch(() => {}); return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }
  $('shareRules').addEventListener('click', shareRules);
  function openGuide() {
    if (!$('guideBody').innerHTML) buildGuide();
    $('guideOverlay').classList.remove('hidden');
    $('guideClose').focus();
  }
  $('openGuide').addEventListener('click', openGuide);
  $('helpBtn').addEventListener('click', openGuide);
  $('guideClose').addEventListener('click', () => $('guideOverlay').classList.add('hidden'));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    ['guideOverlay', 'peekOverlay', 'jodiOverlay', 'pickerOverlay'].forEach((o) => $(o).classList.add('hidden'));
    jodiFor = null; pickFor = null;
  });

  function goHome(skipLeave) {
    if (ctrl && skipLeave !== true) ctrl.leave();
    if (view) store.set('rc-played', '1');      // the main site's "Protect your account" reminder waits for a game
    clearCelebration();
    stopDeal();
    ctrl = null; view = null; lastSeq = null; lastTop = null; prevHand = new Set(); armed = false; lastDir = null;
    if (chat) chat.setVisible(false);
    celebrated = null; winnerPi = null; scoresBefore = null;
    show('home');
    showContinue();
  }
  $('resHome').addEventListener('click', () => goHome());
  $('leaveGame').addEventListener('click', () => {
    // the back arrow is small and easy to tap by mistake, so a game still in play asks first
    // (in the Android app with the app's own "Leave this game?" dialog, see app-mode.js)
    if (!(view && view.phase === 'play')) { goHome(); return; }
    if (typeof window.rcConfirm === 'function') {
      window.rcConfirm({ title: 'Leave this game?', text: 'Games against the computer are saved, so you can continue later.' }).then((ok) => { if (ok) goHome(); });
      return;
    }
    if (window.confirm('Leave this game?')) goHome();
  });
  $('leaveLobby').addEventListener('click', () => goHome());
  // Android app back button (app-mode.js): from the lobby back to EKAH's home; after "Leave this game?" back home
  window.rcAppBack = () => {
    if (!$('lobby').classList.contains('hidden')) { goHome(); return true; }
    if (!$('game').classList.contains('hidden') && !(view && view.phase === 'play')) { goHome(); return true; }
    return false;
  };
  window.rcLeaveGame = () => goHome();

  // ---------- winning score ----------
  function readTarget(sel, custom) {
    if (sel.value !== 'custom') return Number(sel.value);
    const v = Number(custom.value);
    if (!custom.value || !Number.isFinite(v) || v < E.TARGET_MIN || v > E.TARGET_MAX) return null;
    return Math.round(v / E.TARGET_STEP) * E.TARGET_STEP;
  }
  function targetPicker(sel, custom, initial, onPick, onBad) {
    const box = custom.closest('.wheel-custom') || custom;
    function apply(v) {
      if ([].some.call(sel.options, (o) => o.value === String(v))) { sel.value = String(v); box.hidden = true; }
      else { sel.value = 'custom'; box.hidden = false; custom.value = v; }
    }
    apply(initial);
    sel.addEventListener('change', () => {
      box.hidden = sel.value !== 'custom';
      if (sel.value === 'custom') { custom.focus(); return; }
      onPick(Number(sel.value));
    });
    custom.addEventListener('change', () => {
      const v = readTarget(sel, custom);
      if (v === null) { onBad(); return; }
      custom.value = v;
      onPick(v);
    });
    return { apply: apply, read: () => readTarget(sel, custom) };
  }
  const savedTarget = E.cleanTarget(store.get('ekahTarget') || E.TARGET);
  const localPick = targetPicker($('localTarget'), $('localCustom'), savedTarget,
    (v) => { $('localErr').textContent = ''; store.set('ekahTarget', String(v)); },
    () => { $('localErr').textContent = 'Enter a winning score from 50 to 2000.'; });
  const lobbyPick = targetPicker($('lobbyTarget'), $('lobbyCustom'), E.TARGET,
    (v) => { $('lobbyErr').textContent = ''; if (ctrl && ctrl.send) ctrl.send({ t: 'target', value: v }); },
    () => { $('lobbyErr').textContent = 'Enter a winning score from 50 to 2000.'; });

  // ---------- vs computer ----------
  /* The game is saved on this phone after every move, so closing the app mid-game loses nothing; the home screen
     then offers "Continue". Same format as the main site's saves (web/src/lib/localSave.ts): { v, at, data }. */
  const SAVE_KEY = 'rc-ekah-save', SAVE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
  function readSave() {
    try {
      const s = JSON.parse(store.get(SAVE_KEY) || 'null');
      const g = s && s.data && s.data.game;
      if (!s || s.v !== 1 || !(Date.now() - s.at <= SAVE_MAX_AGE) || !g || !Array.isArray(g.players) || !Array.isArray(g.deck)
        || g.phase === 'matchOver' || g.phase === 'idle') { store.del(SAVE_KEY); return null; }
      return g;
    } catch (e) { return null; }
  }
  function writeSave(g) {
    if (g.phase === 'matchOver') { store.del(SAVE_KEY); return; }
    store.set(SAVE_KEY, JSON.stringify({ v: 1, at: Date.now(), data: { game: g } }));   // g.rnd (a function) is left out
  }
  function showContinue() {
    const g = readSave();
    $('continueLocal').hidden = !g;
    if (g) $('continueInfo').textContent = 'You vs ' + (g.players.length - 1) + ' computer player' + (g.players.length > 2 ? 's' : '') +
      ', first to ' + g.target + ' points. Saved on this phone.';
  }
  function LocalGame(name, bots, target, restored, level, rules, rig) {
    const names = window.rcCharacters ? window.rcCharacters.pick(bots, level === 'easy' ? 'easy' : level === 'hard' ? 'hard' : 'normal') : BOT_NAMES.slice().sort(() => Math.random() - 0.5).slice(0, bots);
    const g = restored || E.createGame([{ name: name }].concat(names.map((n) => ({ name: n, isBot: true }))), { target: target, rules: rules });
    if (!restored) g.level = level;
    if (!restored && rig) rig(g);
    if (!E.LEVELS.includes(g.level)) g.level = 'normal';
    if (typeof g.rnd !== 'function') g.rnd = Math.random;
    let t1 = null, t2 = null, live = true;
    function push() { if (!live) return; writeSave(g); render(E.viewFor(g, 0)); schedule(); }
    function schedule() {
      clearTimeout(t1); clearTimeout(t2);
      if (g.phase !== 'play') return;
      if (g.turn !== 0) {
        const turn = g.turn, seq = g.seq;
        // the friendly computer (app-mode.js rcAssist): on Easy and Normal, after a run of lost matches, now and then an easy move
        const assist = g.level !== 'hard' && window.rcAssist ? window.rcAssist('ekah', g.players.length - 1) : 0;
        const a = E.botAction(g, turn, Math.random() < assist ? 'easy' : g.level);
        /* computer players take 1.8 to 2.8 seconds, a little longer when choosing a suit or using a Jodi;
           never while the cards are being dealt or tips are on screen */
        const wait = 1800 + Math.random() * 1000 + (a.color || a.jodi ? 500 : 0) + holdMs();
        const go = () => {
          if (g.turn !== turn || g.seq !== seq || g.phase !== 'play') return;
          if (holdMs() > 0) { t1 = setTimeout(go, holdMs()); return; }
          const r = E.applyAction(g, turn, a);
          if (!r.ok) E.applyAction(g, turn, E.botAction(g, turn, g.level));
          push();
        };
        t1 = setTimeout(go, wait);
      }
      if (g.vulnerable !== null) {
        const target = g.vulnerable;
        const chance = { easy: [0.3, 0.12], normal: [0.65, 0.3], hard: [0.95, 0.5] }[g.level][target === 0 ? 0 : 1];
        const easeOff = g.level !== 'hard' && window.rcAssist ? window.rcAssist('ekah', g.players.length - 1) : 0;
        if (Math.random() < chance * (target === 0 ? 1 - easeOff : 1)) {
          const catchers = g.players.map((p, i) => i).filter((i) => i !== 0 && i !== target);
          if (catchers.length) {
            const by = catchers[Math.floor(Math.random() * catchers.length)];
            t2 = setTimeout(() => {
              if (g.vulnerable === target) { E.applyAction(g, by, { type: 'catch', target: target }); push(); }
            }, 900 + Math.random() * 700);
          }
        }
      }
    }
    return {
      act(a) { const r = E.applyAction(g, 0, a); if (!r.ok) toast(r.error, true); push(); },
      leave() { live = false; clearTimeout(t1); clearTimeout(t2); },
      start: push
    };
  }

  // ---------- online (Royal Club room server) ----------
  const TOKEN_KEY = 'rc-token', ROOM_KEY = 'rc-room-ekah';
  function deviceToken() {
    let t = store.get(TOKEN_KEY);
    if (!t || !/^[A-Za-z0-9_-]{8,64}$/.test(t)) {
      const b = new Uint8Array(18); crypto.getRandomValues(b);
      t = Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 32);
      store.set(TOKEN_KEY, t);
    }
    return t;
  }
  function randomPasscode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 10000).padStart(4, '0'); }

  const RCR = window.RCRoom || null;   // shared helpers (rc-room.js): last room for auto-rejoin, the 👁 room details button
  let eyeRoom = null;
  const eye = RCR && RCR.mountEye ? RCR.mountEye(document.querySelector('#game .topbar .rc-bar-name'), () => (eyeRoom ? { code: eyeRoom.code, pass: eyeRoom.passcode, game: 'EKAH', path: '/ekah/' } : null)) : { refresh() {} };
  /* Chat and Stickers at the bottom of the table: in a room they go to the other players; against the computer they
     show at your seat, and one of the computer players answers in their own way (rc-characters.js reply). */
  const PHRASES = ['Nice move!', 'Hurry up!', 'Good game', 'EKAH is coming 😎', 'Take two! 😈', 'Oops!', 'Not again! 😩', 'Watch out!'];
  const online = () => !!(ctrl && ctrl.online);
  const mySeat = () => (eyeRoom ? eyeRoom.you : view ? view.you : -1);
  let replyTimer = 0;
  function localSay(m) {
    if (!view || !chat) return;
    const me = { t: 'say', seat: view.you, name: 'You', av: m.av };
    if (m.sticker) me.sticker = m.sticker; else me.text = m.text;
    chat.receive(me);
    const bots = view.players.map((p, i) => (p && p.isBot ? i : -1)).filter((i) => i >= 0);
    if (!bots.length || !window.rcCharacters) return;
    const pi = bots[Math.floor(Math.random() * bots.length)], p = view.players[pi];
    const said = m.text && window.rcFilter ? { text: window.rcFilter.clean(m.text) } : m;
    const line = window.rcCharacters.reply(p.name, said);
    if (!line) return;
    const c = window.rcCharacters.byName(p.name);
    clearTimeout(replyTimer);
    replyTimer = setTimeout(() => {
      if (!view || online() || !view.players[pi]) return;
      chat.receive(Object.assign({ t: 'say', seat: pi, name: p.name, av: c ? c.av : undefined }, line.sticker ? { sticker: line.sticker } : { text: line.text }));
    }, 900 + Math.random() * 900);
  }
  const chat = window.rcChat ? window.rcChat.mount({ dock: document.getElementById('chatDock'),
    get local() { return !online(); }, get phrases() { return online() ? undefined : PHRASES; },
    send: (m) => (online() ? ctrl.send(m) : localSay(m)), mySeat,
    // messages appear as a bubble beside the sender's seat at the table (yours: above your hand)
    anchor: (seat) => (seat === mySeat() ? document.getElementById('meSeat') : document.querySelector('#opps [data-seat="' + seat + '"]')) }) : null;
  if (chat) chat.setVisible(false);
  function OnlineGame(first) {
    let ws = null, live = true, tries = 0, timer = 0, rejoin = null;
    const api = { online: true, isHost: false, room: null };
    function connect() {
      if (window.rcUpdate && window.rcUpdate.must()) {   // this app is too old for online rooms (rc-chat.js)
        live = false; window.rcUpdate.showMust(); $('homeErr').textContent = 'Please update Ambaro to play in online rooms.'; goHome(true); return;
      }
      ws = new WebSocket(serverUrl());
      ws.onopen = () => {
        tries = 0;
        const code = store.get(ROOM_KEY);
        const av = window.rcAvatars ? window.rcAvatars.mine() : undefined;
        ws.send(JSON.stringify(Object.assign({}, code ? { t: 'hello', game: 'ekah', code: code, token: deviceToken() } : first, av ? { av: av } : {}, { deck: store.get('ekahCards') || 'classic' })));
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m && m.t === 'ping') { ws.send('{"t":"pong"}'); return; }   // the room server checking the connection
        if (m && m.t === 'hold') { if (window.rcHold) window.rcHold.update(m); return; }   // after a server update (rc-chat.js)
        if (chat) chat.receive(m);
        if (m.t === 'qm') { qmUntil = Date.now() + Number(m.left || 0); if (api.room && api.room.phase === 'lobby') lobby(api.room); return; }
        if (m.t === 'state') {
          if (m.phase !== 'lobby') qmUntil = 0;
          api.room = m; api.isHost = m.host;
          setTurnClock(m.deadline && m.now ? Date.now() + (m.deadline - m.now) : 0, m.view && m.view.phase === 'play' && m.view.turn === m.view.you);
          store.set(ROOM_KEY, m.code);
          rejoin = null; eyeRoom = m; eye.refresh(); if (chat) chat.setVisible(true);
          if (RCR) RCR.saveLast('ekah', m.code, m.passcode);
          $('joinCode').value = ''; $('joinPass').value = '';   // never keep an old room's code and passcode in the join boxes
          if (m.phase === 'lobby') lobby(m);
          else if (m.view) render(m.view);
        } else if (m.t === 'none') {                  // the saved room is gone
          store.del(ROOM_KEY);
          const last = RCR && RCR.lastRoom('ekah');
          if (first) ws.send(JSON.stringify(first));
          else if (last && rejoin === null) {          // our seat was lost: join the same room again with its code and passcode
            rejoin = last.code;
            toast('Reconnecting to room ' + last.code + '…', true);
            roomAuth().then((me) => {
              if (!me || !ws || ws.readyState !== 1) { live = false; try { ws.close(); } catch (x) { /* closed */ } goHome(true); return; }
              ws.send(JSON.stringify({ t: 'join', game: 'ekah', code: last.code, passcode: last.pass, token: deviceToken(), name: me.username, auth: me.token, av: window.rcAvatars ? window.rcAvatars.mine() : undefined, deck: store.get('ekahCards') || 'classic' }));
            });
          } else { live = false; ws.close(); goHome(true); }
        } else if (m.t === 'err') {
          if (rejoin !== null) {
            const code = rejoin; rejoin = null; if (RCR) RCR.clearLast('ekah'); live = false; ws.close(); eyeRoom = null; eye.refresh();
            $('homeErr').textContent = 'Room ' + code + ' has ended (everyone left, or the server restarted). Create a new room to play again.';
            goHome(true); return;
          }
          if (!api.room) { if (m.auth) needSignIn(); else $('homeErr').textContent = m.msg; live = false; ws.close(); goHome(true); }
          else if (!$('lobby').classList.contains('hidden')) $('lobbyErr').textContent = m.msg;
          else toast(m.msg, true);
        } else if (m.t === 'left') {
          store.del(ROOM_KEY); eyeRoom = null; eye.refresh(); if (chat) chat.setVisible(false);
          if (RCR) RCR.clearLast('ekah');
        }
      };
      ws.onclose = () => {
        if (!live) return;
        if (!store.get(ROOM_KEY)) { if (!api.room) { $('homeErr').textContent = 'Could not reach the room server. Try again in a moment.'; goHome(true); } return; }
        tries++;
        if (tries > 8) { toast('Connection lost', true); goHome(true); return; }
        toast('Reconnecting…', true);
        timer = setTimeout(() => live && connect(), Math.min(8000, 700 * Math.pow(2, tries)));
      };
    }
    connect();
    api.act = (a) => api.send({ t: 'act', action: a });
    api.send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
    api.leave = () => {
      live = false; clearTimeout(timer); if (window.rcHold) window.rcHold.clear();
      api.send({ t: 'leave' });
      store.del(ROOM_KEY); eyeRoom = null; eye.refresh(); if (chat) chat.setVisible(false);
      if (RCR) RCR.clearLast('ekah');
      $('joinCode').value = ''; $('joinPass').value = '';
      setTimeout(() => { try { ws.close(); } catch (e) {} }, 150);
    };
    return api;
  }

  let qmUntil = 0, qmTimer = 0;
  function lobby(room) {
    show('lobby');
    view = null;
    const quick = qmUntil > 0 && Date.now() < qmUntil + 5000;
    const host = room.host && !quick;
    $('qmCard').hidden = !quick; $('codeCard').hidden = quick;
    ['rulesBox'].forEach((id) => { $(id).hidden = quick; });
    clearTimeout(qmTimer);
    if (quick) {
      const left = Math.max(0, Math.ceil((qmUntil - Date.now()) / 1000));
      $('qmLeft').textContent = left;
      $('qmNote').textContent = left > 0 ? 'Computer players fill the empty seats in ' + left + ' second' + (left === 1 ? '' : 's') + '.' : 'Starting the game…';
      qmTimer = setTimeout(() => { if (!$('lobby').classList.contains('hidden')) lobby(room); }, 250);
    }
    $('roomCode').textContent = room.code;
    $('roomPass').textContent = room.passcode;
    const seats = room.seats.map((s, i) => ({ s: s, i: i })).filter((x) => x.s);
    $('seats').innerHTML = seats.map((x) =>
      '<li><div class="avatar" style="--c:' + AVATAR_COLORS[x.i % AVATAR_COLORS.length] + '">' + esc(x.s.name.charAt(0).toUpperCase()) + '</div><span>' + esc(x.s.name) + (x.i === room.you ? ' (you)' : '') + '</span><span class="tag">' +
      (x.s.bot ? 'Computer' : (x.i === seatOfHost(room) ? 'Host' : (x.s.connected ? 'Joined' : 'Offline'))) + '</span></li>').join('');
    $('hostTools').classList.toggle('hidden', !host);
    $('startGame').classList.toggle('hidden', !host);
    $('startGame').disabled = seats.length < 2;
    $('removeBot').disabled = !seats.some((x) => x.s.bot);
    $('addBot').disabled = seats.length >= room.seats.length;
    $('waitNote').classList.toggle('hidden', host || quick);
    $('targetHost').classList.toggle('hidden', !host);
    if (host && document.activeElement !== $('lobbyCustom')) lobbyPick.apply(room.target || E.TARGET);
    $('targetNote').innerHTML = host ? '' : 'Winning score: <b>' + (room.target || E.TARGET) + ' points</b>';
    houseLobby.paint(E.cleanRules(room.rules), host);
  }
  function seatOfHost(room) { return room.host ? room.you : room.seats.findIndex((s) => s && !s.bot); }
  $('addBot').addEventListener('click', () => { $('lobbyErr').textContent = ''; ctrl && ctrl.send({ t: 'addBot' }); });
  $('removeBot').addEventListener('click', () => { $('lobbyErr').textContent = ''; ctrl && ctrl.send({ t: 'removeBot' }); });
  $('startGame').addEventListener('click', () => { $('lobbyErr').textContent = ''; ctrl && ctrl.send({ t: 'start' }); });
  /* Invites: inside the Android app the page address is https://localhost (the games are bundled), useless to a
     friend, so the link always points at the public site. WhatsApp: the app can't open new windows, so it navigates
     to wa.me and Android hands that to WhatsApp; the website opens it in a new tab. Copy falls back to the old
     textarea copy where the clipboard API is refused (some WebViews). */
  const isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  function siteUrl() {
    const set = String(window.RC_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    if (set) return set;
    return isApp || /\/\/localhost(:\d+)?$/.test(location.origin) || !/^https?:/.test(location.origin) ? 'https://test.royalclubgames.com' : location.origin;
  }
  function inviteText() {
    const code = $('roomCode').textContent, pass = $('roomPass').textContent;
    return 'Join my Ambaro EKAH room!\nRoom code: ' + code + '\nPasscode: ' + pass + '\nTap to join: ' + siteUrl() + '/ekah/?room=' + encodeURIComponent(code) + '&pass=' + encodeURIComponent(pass);
  }
  function copyText(text) {
    const old = () => {
      try {
        const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); const ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => old());
    return Promise.resolve(old());
  }
  $('copyLink').addEventListener('click', () => { const t = inviteText(); copyText(t).then((ok) => toast(ok ? 'Invite copied' : t)); });
  $('shareWa').addEventListener('click', () => {
    const url = 'https://wa.me/?text=' + encodeURIComponent(inviteText());
    if (isApp) { (window.rcInLayer ? window.top : window).location.href = url; return; }
    const w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url;
  });

  // ---------- Ambaro account (signed in on the main site; rooms need a username) ----------
  const SB_URL = String(window.RC_SUPABASE_URL || ''), SB_KEY = String(window.RC_SUPABASE_KEY || '');
  const SB_STORE = SB_URL ? 'sb-' + SB_URL.replace(/^https:\/\//, '').split('.')[0] + '-auth-token' : '';
  const SIGNIN_URL = '/?signin=rooms';
  function readSession() {
    try { const s = JSON.parse(store.get(SB_STORE) || 'null'); return s && s.access_token ? s : null; } catch (e) { return null; }
  }
  function roomUser() {
    const s = readSession(), name = store.get('rc-username');
    return s && !(s.user && s.user.is_anonymous) && name && /^[A-Za-z0-9_]{3,16}$/.test(name) ? name : null;
  }
  /** A fresh sign-in token and the username, or null (not signed in, a guest, or no username yet). */
  async function roomAuth() {
    const username = roomUser();
    let s = readSession();
    if (!username || !s) return null;
    if (!s.expires_at || s.expires_at * 1000 < Date.now() + 60000) {
      try {
        const res = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        if (!res.ok) return null;
        const fresh = await res.json();
        if (!fresh.access_token) return null;
        if (!fresh.expires_at && fresh.expires_in) fresh.expires_at = Math.floor(Date.now() / 1000) + fresh.expires_in;
        s = fresh; store.set(SB_STORE, JSON.stringify(fresh));   // the main site keeps using the same session
      } catch (e) { return null; }
    }
    return { token: s.access_token, username: username };
  }
  function showRoomWho() {
    const who = $('roomWho'); if (!who) return;
    const name = roomUser();
    who.innerHTML = name ? 'Playing as <b>' + esc(name) + '</b>'
      : 'Sign in with your Ambaro username to play with friends. <a href="' + SIGNIN_URL + '">Sign in</a>';
  }
  function needSignIn() {
    $('homeErr').textContent = 'Please sign in first (link above).';
    showRoomWho();
  }

  // ---------- home ----------
  function playerName() {
    const n = $('name').value.trim().slice(0, 16);
    if (n && !roomUser()) { store.set('ekahName', n); store.set('rc-player-name', n); }
    return n || 'You';
  }
  /* One name everywhere: signed-in players play as their Ambaro username (the same name Ludo, Snakes & Ladders
     and the rooms use) and it is not edited here; guests type a name, kept on this device. */
  function savedName() {
    return roomUser() || store.get('rc-player-name') || store.get('ekahName') || '';
  }
  function paintAvatar() {
    const n = $('name').value.trim() || 'Player';
    $('meAvatar').textContent = n.charAt(0).toUpperCase();
  }
  function paintName() {
    const user = roomUser();
    if (user) $('name').value = user;
    else if ($('name').readOnly) $('name').value = savedName();
    $('name').readOnly = !!user;
    $('editName').hidden = !!user;
    $('name').title = user ? 'Your Ambaro username' : '';
    paintAvatar();
  }
  $('name').value = savedName();
  paintName();
  window.addEventListener('storage', (e) => { if (!e.key || e.key === 'rc-username' || /auth-token/.test(e.key)) paintName(); });
  $('name').addEventListener('input', paintAvatar);
  $('editName').addEventListener('click', () => { const i = $('name'); i.focus(); i.select(); });

  // tabs: Vs Computer / With Friends. Online (matchmaking with other players) joins them when it is ready:
  // add ['online', 'tabOnline', 'panelOnline'] here and remove `hidden` from #tabOnline.
  const TABS = [['local', 'tabLocal', 'panelLocal'], ['friends', 'tabFriends', 'panelFriends']];
  let revealWheels = () => {};   // set once the wheels below are built
  function pickTab(which) {
    const pick = TABS.some((t) => t[0] === which) ? which : 'local';
    for (const [id, tab, panel] of TABS) {
      const on = id === pick;
      $(tab).setAttribute('aria-selected', String(on)); $(tab).tabIndex = on ? 0 : -1; $(panel).hidden = !on;
    }
    if (pick !== 'online') store.set('ekahTab', pick);
    if (pick === 'local') revealWheels();
  }
  TABS.forEach(([id, tab]) => {
    $(tab).addEventListener('click', () => pickTab(id));
    $(tab).addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const i = TABS.findIndex((t) => t[0] === id), to = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
      pickTab(to[0]); $(to[1]).focus();
    });
  });
  pickTab(new URLSearchParams(location.search).get('room') ? 'friends' : store.get('ekahTab'));
  // /ekah/?guide=1 (the home page's Learn row) opens straight into How to play
  if (new URLSearchParams(location.search).get('guide') === '1') { try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ } openGuide(); }

  // tap-to-pick chips for computer players and the winning score (they drive the hidden selects)
  function chipGroup(box, items, current, onPick) {
    box.innerHTML = items.map((it) => '<button type="button" role="radio" data-v="' + it.v + '" aria-checked="' + (String(it.v) === String(current)) + '" aria-label="' + esc(it.label) + '">' + it.html + '</button>').join('');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      onPick(b.dataset.v);
    });
  }
  /* Number wheels (like an alarm clock): spin a column up or down, the number in the gold window is picked.
     They drive the hidden selects, so the rest of the page reads the choice the same way as before. */
  function wheel(box, items, current, onPick) {
    const W = 56;                                                    // width of one item in the sideways strip (style.css .wheel-it)
    box.innerHTML = items.map((it) => '<div class="wheel-it" role="option" data-v="' + it.v + '" aria-label="' + esc(it.label) + '">' + it.html + '</div>').join('');
    const its = Array.from(box.children);
    let at = Math.max(0, items.findIndex((it) => String(it.v) === String(current))), timer = 0;
    const mark = (i, quiet) => {
      i = Math.max(0, Math.min(items.length - 1, i));
      its.forEach((x, j) => { x.classList.toggle('on', j === i); x.setAttribute('aria-selected', String(j === i)); });
      if (i !== at || quiet === 'first') { if (i !== at && !quiet) try { window.rcSfx && window.rcSfx.ui('tick', { vol: 0.45 }); } catch (e) { /* no sound */ } at = i; onPick(String(items[i].v)); }
    };
    const go = (i, smooth) => box.scrollTo({ left: Math.max(0, Math.min(items.length - 1, i)) * W, behavior: smooth ? 'smooth' : 'auto' });
    requestAnimationFrame(() => { go(at); });
    mark(at, 'first');
    box.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => mark(Math.round(box.scrollLeft / W)), 70); }, { passive: true });
    its.forEach((x, j) => x.addEventListener('click', () => go(j, true)));
    box.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault(); go(at + d, true);
    });
    return { reveal: () => go(at) };
  }
  const botWheel = wheel($('botWheel'), [1, 2, 3, 4, 5, 6].map((k) => ({ v: k, label: k + ' computer ' + (k === 1 ? 'player' : 'players'), html: String(k) })),
    store.get('ekahBots') || '3', (v) => { $('bots').value = v; store.set('ekahBots', v); });
  $('bots').value = store.get('ekahBots') || '3';
  const scoreWheel = wheel($('scoreWheel'), [100, 150, 200, 250, 300, 500].map((v) => ({ v: v, label: 'Play to ' + v + ' points', html: String(v) })).concat([{ v: 'custom', label: 'Custom score', html: '<small>Custom</small>' }]),
    $('localTarget').value, (v) => { if ($('localTarget').value === v) return; $('localTarget').value = v; $('localTarget').dispatchEvent(new Event('change')); });
  revealWheels = () => { botWheel.reveal(); scoreWheel.reveal(); };
  /* House rules switches: two toggles, used on the vs-computer panel and (host only) in a room's lobby. */
  const HOUSE = [
    { k: 'stack', t: 'Stack Rin and Mahakal', on: 'Answer +2 / +4 with another one and pass it on.', off: 'Off: a Rin or Mahakal is always taken.' },
    { k: 'answerActions', t: 'Maya and Chakra can answer', on: 'A matching Maya or Chakra can answer a waiting +2 / +4.', off: 'Off: only Rin and Mahakal can answer.' }
  ];
  function House(box, initial, onChange) {
    let rules = E.cleanRules(initial), editable = true;
    function paint(r, canEdit) {
      if (r) rules = E.cleanRules(r);
      if (canEdit !== undefined) editable = canEdit;
      box.innerHTML = HOUSE.map((h) => {
        const on = rules[h.k], dis = !editable || (h.k === 'answerActions' && !rules.stack);
        return '<button type="button" class="switch" role="switch" data-k="' + h.k + '" aria-checked="' + (on && !(h.k === 'answerActions' && !rules.stack)) + '"' + (dis ? ' disabled' : '') + '>' +
          '<span class="sw" aria-hidden="true"></span><span class="st"><b>' + h.t + '</b><small>' + (on ? h.on : h.off) + '</small></span></button>';
      }).join('');
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return;
      rules[b.dataset.k] = !rules[b.dataset.k];
      paint();
      onChange(Object.assign({}, rules));
    });
    paint();
    return { paint: paint, read: () => Object.assign({}, rules) };
  }
  /* The rules are fixed for now (owner's call): no house-rule switches anywhere, every game plays the standard rules
     (engine.js RULES: stacking on, Maya and Chakra can answer). A choice saved on this phone earlier is ignored. */
  const houseLocal = House($('houseLocal'), null, () => {});
  { const o = $('houseLocal').closest('.opt'); if (o) o.hidden = true; if ($('rulesBox')) $('rulesBox').hidden = true; }
  const houseLobby = House($('houseLobby'), null, (r) => { if (ctrl && ctrl.send) ctrl.send({ t: 'rules', value: r }); });
  function houseRead(which) { return which === 'local' ? houseLocal.read() : houseLobby.read(); }
  chipGroup($('levelChips'), [
    { v: 'easy', label: 'Easy', html: 'Easy<small>Relaxed</small>' },
    { v: 'normal', label: 'Normal', html: 'Normal<small>Fair fight</small>' },
    { v: 'hard', label: 'Hard', html: 'Hard<small>No mercy</small>' }
  ], store.get('ekahLevel') || 'normal', (v) => store.set('ekahLevel', v));
  (function initCards() {
    const box = $('cardThemes'); if (!box) return;
    const sample = [{ type: 'num', suit: 'AGNI', value: 7 }, { type: 'rin', suit: 'JAL' }, { type: 'mahakal', suit: null }];
    // In the app some card styles are bought with coins (/rc-rewards.js rcLooks; prices in src/economy/rules.ts SHOP "ekah-…")
    const L = window.rcLooks, locked = (k) => OPEN_FOR_TESTING.indexOf(k) < 0 && !!(L && L.item('ekah-' + k) && !L.owned('ekah-' + k));
    const using = store.get('ekahCards');
    if (L && using && locked(using)) L.keep('ekah-' + using);       // a style already in use before it cost coins stays
    box.innerHTML = CARD_STYLES.map(([k, n]) => '<button type="button" data-cards="' + k + '" aria-pressed="false"' + (locked(k) ? ' class="locked"' : '') + '><span class="cs-prev" data-cards-prev="' + k + '">' + sample.map((c) => cardHTML(c)).join('') + backHTML() + '</span>' + n
      + (locked(k) ? '<small class="cs-lock">' + (window.rcIcon ? window.rcIcon('lock', 13) : '') + ' ' + L.item('ekah-' + k).price.toLocaleString('en-IN') + '</small>' : '') + '</button>').join('');
    applyCards(store.get('ekahCards'));
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cards]'); if (!b) return;
      if (locked(b.dataset.cards)) { L.ask('ekah-' + b.dataset.cards, (CARD_STYLES.find((x) => x[0] === b.dataset.cards) || [0, ''])[1] + ' cards'); return; }
      store.set('ekahCards', applyCards(b.dataset.cards));
    });
    const bought = L && L.takeBought('ekah-');                       // just unlocked on the home page: use it
    if (bought) {
      const k = bought.slice(5), btn = box.querySelector('[data-cards="' + k + '"]');
      if (btn) { btn.classList.remove('locked'); const lk = btn.querySelector('.cs-lock'); if (lk) lk.remove(); store.set('ekahCards', applyCards(k)); }
    }
  })();
  $('learnCards').innerHTML = [{ type: 'num', suit: 'JAL', value: 7 }, { type: 'maya', suit: 'VAYU' }, { type: 'mahakal', suit: null }].map((c) => cardHTML(c)).join('');
  $('homeFan').innerHTML = [{ type: 'num', suit: 'AGNI', value: 7 }, { type: 'maya', suit: 'JAL' }, { type: 'num', suit: 'PRITHVI', value: 9 }, { type: 'mahakal', suit: null }].map((c) => cardHTML(c)).join('');
  function playLocalGame() {
    const target = localPick.read();
    if (target === null) { $('localErr').textContent = 'Enter a winning score from 50 to 2000.'; return; }
    $('localErr').textContent = '';
    store.set('ekahTarget', String(target));
    ctrl = LocalGame(playerName(), Number($('bots').value), target, null, store.get('ekahLevel') || 'normal', houseRead('local'), null);
    ctrl.start();
    practiceTips();
  }
  /* first game against the computer: four short tips pointing at the real table, shown once on this phone
     (the computer waits while they are open; a dim card also says why it can't be played) */
  function practiceTips() {
    if (!window.rcCoach) return;
    const wait = Math.max(600, dealUntil - Date.now() + 200);
    setTimeout(() => window.rcCoach('ekah-practice', [
      { target: '#pile', text: 'This is the top card. Play a card of the same element (colour) or the same number or symbol.' },
      { target: '#hand', text: 'Bright cards can be played. Tap a dim card and we tell you why it can\u2019t go.' },
      { target: '#deck', text: 'Nothing matches? Tap the deck to draw a card.' },
      { text: 'Two cards left? Tap EKAH!, then play your card. Forget, and others can catch you.' }
    ]), wait);
  }
  /* Home's "Play again" opens /ekah/?play=1: start a game against the computer with the saved settings */
  if (/[?&]play=1/.test(location.search)) { history.replaceState(null, '', location.pathname); setTimeout(() => playLocalGame(), 120); }
  $('playLocal').addEventListener('click', () => playLocalGame());
  $('continueBtn').addEventListener('click', () => {
    const g = readSave();
    if (!g) { showContinue(); return; }
    ctrl = LocalGame(null, 0, 0, g);
    ctrl.start();
  });
  showContinue();
  if (OFFLINE_ONLY) {
    $('onlinePanel').hidden = true;
    $('offlineNote').hidden = false;
  } else {
    showRoomWho();
    window.addEventListener('storage', showRoomWho);
    $('quickMatch').addEventListener('click', async () => {
      $('homeErr').textContent = '';
      const me = await roomAuth();
      if (!me) { needSignIn(); return; }
      ctrl = OnlineGame({ t: 'quick', game: 'ekah', token: deviceToken(), name: me.username, auth: me.token });
    });
    $('createRoom').addEventListener('click', async () => {
      $('homeErr').textContent = '';
      const me = await roomAuth();
      if (!me) { needSignIn(); return; }
      ctrl = OnlineGame({ t: 'create', game: 'ekah', token: deviceToken(), name: me.username, passcode: randomPasscode(), auth: me.token });
    });
    const joinNow = async () => {
      const code = $('joinCode').value.trim().toUpperCase(), pass = $('joinPass').value.trim();
      if (!/^[A-Z]{4}$/.test(code)) { $('homeErr').textContent = 'Enter the 4-letter room code.'; return; }
      if (!/^\d{4}$/.test(pass)) { $('homeErr').textContent = 'Enter the 4-digit passcode.'; return; }
      $('homeErr').textContent = '';
      const me = await roomAuth();
      if (!me) { needSignIn(); return; }
      store.del(ROOM_KEY);
      ctrl = OnlineGame({ t: 'join', game: 'ekah', code: code, passcode: pass, token: deviceToken(), name: me.username, auth: me.token });
    };
    $('joinRoom').addEventListener('click', joinNow);
    $('joinPass').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinNow(); });
    const qs = new URLSearchParams(location.search), q = qs.get('room'), qp = (qs.get('pass') || '').replace(/\D/g, '').slice(0, 4);
    if (q) $('joinCode').value = q.toUpperCase().slice(0, 4);
    if (q && qp) $('joinPass').value = qp;
    if (store.get(ROOM_KEY)) ctrl = OnlineGame(null);   // a refresh or dropped connection resumes the same seat
  }
})();
