/* App skin for the plain-HTML games (EKAH, Chess, Sudoku, Word Puzzle), Android app only.
   Loaded by app-mode.js together with app-skin.css; the website never loads it.
   It gives each game's start screen the same look as the app lobby of Ludo and Snakes (src/app/AppLobby.tsx):
   - the chosen app background colour (Settings › Look, localStorage rc-app-bg) as CSS variables;
   - an artwork header (web/public/art/<game>.svg, the same art as the app home) with a round back button,
     a rules / learn button, the game's name and a players line;
   - icons and a short line on the mode buttons, so they read like the lobby's mode cards.
   Every control the page already has stays where its own script expects it; this only adds and restyles. */
(function () {
  'use strict';
  var html = document.documentElement;
  var BGS = {
    // same colours as src/app/theme.ts (Festive Cream: the game menus use its maroon band)
    'bg-emerald': ['#072A20', '#0B3B2D', '#1B6B50'], 'bg-ruby': ['#2C0207', '#4A0510', '#7A1426'], 'bg-cream': ['#3E030B', '#5A0612', '#8A1E30'],
    'bg-indigo': ['#0B1030', '#18205A', '#2C3A8C'], 'bg-purple': ['#1C0A2E', '#33124F', '#5A2A86'], 'bg-peacock': ['#04241D', '#0A3C30', '#14634E']
  };
  var bg = BGS['bg-emerald'];
  try { bg = BGS[window.localStorage.getItem('rc-app-bg')] || bg; } catch (e) { /* storage off */ }
  html.style.setProperty('--rx-dark', bg[0]);
  html.style.setProperty('--rx-mid', bg[1]);
  html.style.setProperty('--rx-light', bg[2]);

  var ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    learn: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 9v5c0 1.5 2.2 3 5 3s5-1.5 5-3V9"/><path d="M21 7v6"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4"/><circle cx="9" cy="13" r="1.3" fill="currentColor"/><circle cx="15" cy="13" r="1.3" fill="currentColor"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.3.2 4 1.8 4.5 4.5"/>'
  };
  var svg = function (k, s) { return '<svg width="' + (s || 24) + '" height="' + (s || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>'; };

  /* Per game: where the start screen is, what the header says, which existing controls the round buttons use,
     and the mode buttons to decorate ([selector, icon, short line]). */
  var GAMES = {
    ekah: { screen: '#home', title: 'EKAH', meta: 'You + 1 to 6 computers', back: '#home .club-back', info: ['#openGuide', 'help', 'How to play'],
      modes: [['#tabLocal', 'bot', 'works offline', 'vs Computer'], ['#tabFriends', 'friends', 'room code', 'Friends'], ['#tabOnline', 'friends', 'Coming soon']] },
    chess: { screen: '#setup', title: 'Chess', meta: '2 players · three computer levels', back: '#clubLink', info: ['#learnLink', 'learn', 'Learn Chess'],
      modes: [['[data-mode="ai"]', 'bot', ''], ['[data-mode="local"]', 'phone', ''], ['[data-mode="multiplayer"]', 'friends', '']] },
    sudoku: { screen: '#setup', title: 'Sudoku', meta: 'A new daily puzzle · 4 levels', back: '#clubLink', info: ['#rcHowto', 'help', 'How to play'], modes: [] },
    words: { frame: true, back: '#backBtn' }
  };
  var id = (location.pathname.match(/^\/(ekah|chess|sudoku|words)\/(?:index\.html)?$/) || [])[1];
  var cfg = id && GAMES[id];
  if (!cfg) return;
  html.classList.add('rc-skin', 'rc-skin-' + id);

  var go = function (sel) {
    var el = document.querySelector(sel);
    var nav = window.rcNavigate || function (u) { window.location.href = u; };
    if (!el) { nav('/'); return; }
    if (el.tagName === 'A' && el.getAttribute('href')) nav(el.getAttribute('href')); else el.click();
  };

  var build = function () {
    if (cfg.frame) {                                    // Word Puzzle: one screen, restyled by app-skin.css; only its Play button is docked
      var map = document.getElementById('map'), wplay = document.getElementById('whPlay'), wh = document.getElementById('wHome');
      if (map && wplay && wh && !document.querySelector('.as-dockbg')) {
        html.classList.add('as-docked');
        document.body.appendChild(wplay); wplay.classList.add('as-dockbtn');     // out of the scrolling column so it stays put
        var wbg = el('div', 'as-dockbg'); document.body.appendChild(wbg); wh.appendChild(el('div', 'as-dockpad'));
        var wsync = function () { var on = map.classList.contains('home') && !map.hidden; wplay.hidden = !on; wbg.hidden = !on; };
        new MutationObserver(wsync).observe(map, { attributes: true, attributeFilter: ['class', 'hidden'] }); wsync();
        fill(wh, wh.querySelector('.wh-hero'), ['whPlay'], '.wh-journey,.wh-two>*');
      }
      return;
    }
    var screen = document.querySelector(cfg.screen);
    if (!screen || screen.querySelector('.as-hero')) return;
    var hero = document.createElement('header');
    hero.className = 'as-hero';
    hero.innerHTML =
      '<img class="as-art-bg" src="/art/' + id + '.svg" alt="" decoding="async" aria-hidden="true">' +
      '<img class="as-art" src="/art/' + id + '.svg" alt="" decoding="async">' +
      '<span class="as-shade" aria-hidden="true"></span>' +
      '<span class="as-top">' +
        '<button type="button" class="as-round" data-as="back" aria-label="Back to Ambaro">' + svg('back') + '</button>' +
        '<button type="button" class="as-round" data-as="info" aria-label="' + cfg.info[2] + '">' + svg(cfg.info[1], 22) + '</button>' +
      '</span>' +
      '<span class="as-title"><span class="as-name"></span><span class="as-meta"></span></span>';
    hero.querySelector('.as-name').textContent = cfg.title;
    /* the player's lotus coins, next to the ? button (the app's wallet keeps a read-only copy: rc-wallet-mirror) */
    var coinEl = el('span', 'as-coins'); coinEl.setAttribute('role', 'img');
    var paintCoins = function () {
      var n = 0; try { n = (JSON.parse(localStorage.getItem('rc-wallet-mirror') || 'null') || {}).coins || 0; } catch (e) { /* none */ }
      coinEl.innerHTML = '<img src="/brand/coin.webp" alt="" width="30" height="30" draggable="false">' + Number(n).toLocaleString('en-IN');
      coinEl.setAttribute('aria-label', n + ' lotus coins');
    };
    paintCoins();
    window.addEventListener('storage', function (e) { if (e.key === 'rc-wallet-mirror') paintCoins(); });
    document.addEventListener('visibilitychange', paintCoins);
    var topRow = hero.querySelector('.as-top'); topRow.insertBefore(coinEl, topRow.lastElementChild);
    hero.querySelector('.as-meta').textContent = cfg.meta;
    hero.querySelector('[data-as="back"]').addEventListener('click', function () { go(cfg.back); });
    hero.querySelector('[data-as="info"]').addEventListener('click', function () { go(cfg.info[0]); });
    screen.insertBefore(hero, screen.firstChild);

    /* A slim bar in the game's colour slides down once the banner scrolls away: back, the name, the ? button. */
    var bar = el('div', 'as-bar', '<button type="button" class="as-round small" data-as="back" aria-label="Back to Ambaro">' + svg('back', 20) + '</button>' +
      '<b></b><button type="button" class="as-round small" data-as="info" aria-label="' + cfg.info[2] + '">' + svg(cfg.info[1], 20) + '</button>');
    bar.querySelector('b').textContent = cfg.title;
    bar.setAttribute('aria-hidden', 'true');
    bar.querySelector('[data-as="back"]').addEventListener('click', function () { go(cfg.back); });
    bar.querySelector('[data-as="info"]').addEventListener('click', function () { go(cfg.info[0]); });
    Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) { b.tabIndex = -1; });
    screen.appendChild(bar);
    if (window.IntersectionObserver) new IntersectionObserver(function (es) {
      var away = !es[es.length - 1].isIntersecting;
      bar.classList.toggle('show', away); bar.setAttribute('aria-hidden', String(!away));
      Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) { b.tabIndex = away ? 0 : -1; });
    }, { rootMargin: '-60px 0px 0px 0px' }).observe(hero);

    /* Mode buttons become lobby cards: icon | name over a short line | tick. The button's own contents move into
       the text column (EKAH: plain text; Chess: <b> name and <span> line, its own .ico is hidden by the CSS). */
    cfg.modes.forEach(function (m) {
      var b = screen.querySelector(m[0]);
      if (!b || b.querySelector('.as-ico')) return;
      b.classList.add('as-mode');
      var txt = document.createElement('span');
      txt.className = 'as-txt';
      Array.prototype.slice.call(b.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && n.classList.contains('ico')) return;
        if (n.nodeType === 3) { if (!n.textContent.trim()) return; var s = document.createElement('strong'); s.textContent = n.textContent.trim(); txt.appendChild(s); n.remove(); return; }
        txt.appendChild(n);
      });
      if (m[3]) { var nm = txt.querySelector('strong'); if (nm) nm.textContent = m[3]; }   // the same names as every game's lobby
      if (m[2]) { var sub = document.createElement('small'); sub.className = 'as-sub'; sub.textContent = m[2]; txt.appendChild(sub); }
      b.insertAdjacentHTML('afterbegin', '<span class="as-ico" aria-hidden="true">' + svg(m[1]) + '</span>');
      b.appendChild(txt);
      b.insertAdjacentHTML('beforeend', '<span class="as-check" aria-hidden="true"></span>');
    });
  };
  /* ---------- lobby kit (round 2): the same one-screen layout as the app lobby of Ludo and Snakes ---------- */
  var el = function (tag, cls, htmlText) { var e = document.createElement(tag); if (cls) e.className = cls; if (htmlText != null) e.innerHTML = htmlText; return e; };
  var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  /** A bottom sheet that holds existing page nodes (they keep their ids and listeners). */
  var sheet = function (title) {
    var scrim = el('div', 'as-scrim'); scrim.hidden = true; scrim.setAttribute('role', 'presentation');
    var box = el('div', 'as-sheet'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.appendChild(el('div', 'as-sheet-head', '<b>' + esc(title) + '</b><button type="button" class="as-round small" aria-label="Done">' + svg('back', 20).replace('M15 5l-7 7 7 7', 'M6 6l12 12M18 6L6 18') + '</button>'));
    var body = el('div', 'as-sheet-body'); box.appendChild(body); scrim.appendChild(box); document.body.appendChild(scrim);
    var api = { body: body, onClose: null,
      open: function () { scrim.hidden = false; var b = box.querySelector('button'); if (b) b.focus(); },
      close: function () { scrim.hidden = true; if (api.onClose) api.onClose(); } };
    scrim.addEventListener('click', function (e) { if (e.target === scrim) api.close(); });
    box.querySelector('.as-sheet-head button').addEventListener('click', api.close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !scrim.hidden) api.close(); });
    window.rcAppBackSheets = window.rcAppBackSheets || [];
    window.rcAppBackSheets.push(function () { if (scrim.hidden) return false; api.close(); return true; });
    return api;
  };
  /** A one-line row: icon | label over a summary | chevron. */
  var row = function (icon, label, onClick) {
    var b = el('button', 'as-row', '<span class="as-row-ico" aria-hidden="true">' + icon + '</span><span class="as-row-txt"><strong>' + esc(label) + '</strong><small></small></span><span class="as-row-go" aria-hidden="true">›</span>');
    b.type = 'button'; b.addEventListener('click', onClick);
    return { el: b, set: function (t) { b.querySelector('small').textContent = t; } };
  };
  /** The stats strip: games · wins · day streak, from this device's totals (app-mode.js rcStats). */
  var stats = function (game) {
    var st = window.rcStats ? window.rcStats(game) : { played: 0, wins: 0, streak: 0 };
    var box = el('div', 'as-stats', '<div><b>' + st.played + '</b><small>games</small></div><div><b>' + st.wins + '</b><small>wins</small></div><div><b>' + (st.streak ? (window.rcIcon ? window.rcIcon('flame', 16) : '') + st.streak : '0') + '</b><small>day streak</small></div>');
    if (!st.played) box.hidden = true;                 // a new player never sees a row of zeros
    return box;
  };
  /** A label with a row of buttons (EKAH players, Chess level…): values [[v, text]], get() → v, set(v). */
  var segRow = function (label, values, get, set) {
    var r = el('div', 'as-line', '<span class="as-line-l">' + esc(label) + '</span><div class="as-seg' + (values.length > 4 ? ' many' : '') + '" role="radiogroup" aria-label="' + esc(label) + '"></div>');
    var seg = r.querySelector('.as-seg');
    var paint = function () { var cur = String(get()); Array.prototype.forEach.call(seg.children, function (b) { var on = b.dataset.v === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); };
    values.forEach(function (v) {
      var b = el('button', '', esc(v[1])); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = String(v[0]);
      b.addEventListener('click', function () { set(String(v[0])); paint(); try { window.rcSfx && window.rcSfx.ui('tick', { vol: 0.45 }); } catch (e) { /* no sound */ } });
      seg.appendChild(b);
    });
    paint();
    return { el: r, paint: paint };
  };
  /** A label with a drop-down (EKAH Play to, Chess You play and Timer): options [{ v, t, sub }], get() → v, set(v).
      The list opens below the button, or above it when there is no room below, and never leaves the screen. */
  var dropRow = function (label, options, get, set) {
    var r = el('div', 'as-line', '<span class="as-line-l">' + esc(label) + '</span><div class="as-dd-wrap"><button type="button" class="as-dd" aria-haspopup="listbox" aria-expanded="false"><span class="as-dd-v"></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>');
    var btn = r.querySelector('.as-dd'), wrapEl = r.querySelector('.as-dd-wrap');
    btn.setAttribute('aria-label', label);
    var list = el('div', 'as-ddl'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', label); list.hidden = true;
    wrapEl.appendChild(list);
    var paint = function () {
      var cur = String(get()), o = options.filter(function (x) { return String(x.v) === cur; })[0] || options[0];
      btn.querySelector('.as-dd-v').innerHTML = o.html || esc(o.t);
      list.innerHTML = '';
      options.forEach(function (x) {
        var it = el('button', 'as-ddo' + (String(x.v) === cur ? ' on' : ''), '<b>' + (x.html || esc(x.t)) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : ''));
        it.type = 'button'; it.setAttribute('role', 'option'); it.setAttribute('aria-selected', String(String(x.v) === cur));
        it.addEventListener('click', function () { close(); set(String(x.v)); paint(); });
        list.appendChild(it);
      });
    };
    var outside = function (e) { if (!wrapEl.contains(e.target)) close(); };
    var close = function () { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); r.classList.remove('open'); document.removeEventListener('pointerdown', outside, true); };
    var open = function () {
      paint(); list.hidden = false; r.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
      list.classList.remove('up');
      var b = btn.getBoundingClientRect(), h = list.offsetHeight;
      if (b.bottom + h + 8 > window.innerHeight && b.top - h - 8 > 0) list.classList.add('up');
      var on = list.querySelector('.on'); if (on) on.focus();
      document.addEventListener('pointerdown', outside, true);
    };
    btn.addEventListener('click', function () { if (list.hidden) open(); else close(); });
    r.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); close(); btn.focus(); } });
    paint();
    return { el: r, paint: paint, close: close };
  };
  /** Look previews; each opens the sheet. items: [{ label, value(), thumb() }] */
  var looks = function (items, onOpen) {
    var wrap = el('div', 'as-looks');
    var paint = function () {
      wrap.innerHTML = '';
      items.forEach(function (it) {
        var b = el('button', 'as-look', '<span class="as-look-th" aria-hidden="true">' + it.thumb() + '</span><span class="as-look-txt"><strong>' + esc(it.label) + '</strong><small>' + esc(it.value()) + '</small></span>');
        b.type = 'button'; b.addEventListener('click', onOpen); wrap.appendChild(b);
      });
    };
    paint();
    return { el: wrap, paint: paint };
  };
  /** The main button(s) sit in a bar fixed to the bottom of the screen, so they never cover the rows above them.
      The buttons stay where they are in the page (the game still shows and hides them); only their place on screen
      changes. The screen gets room at the end so its last row scrolls clear of the bar. */
  var dock = function (screen, ids) {
    if (!screen || screen.querySelector('.as-dockbg')) return;
    html.classList.add('as-docked');
    ids.forEach(function (i) { var b = document.getElementById(i); if (b) b.classList.add('as-dockbtn'); });
    screen.appendChild(el('div', 'as-dockpad'));
    screen.appendChild(el('div', 'as-dockbg'));
    fill(screen.querySelector('.as-sdk, .home-wrap') || screen, screen.querySelector('.as-hero'), ids);
  };
  /* On a tall phone the rows grow to fill the screen down to the Play button (app-mode.js rcFill) */
  var fill = function (col, hero, ids, grow) {
    if (!window.rcFill || !col) return;
    window.rcFill({ col: col, hero: hero, grow: grow || '.as-mode',
      dock: function () { for (var i = 0; i < ids.length; i++) { var b = document.getElementById(ids[i]); if (b && b.getClientRects().length && !b.hidden) return b; } return null; } });
  };
  var kicker = function (t, note) { return el('p', 'as-kicker', esc(t) + (note ? ' <span>· ' + esc(note) + '</span>' : '')); };

  var KIT = {
    /* Chess: stats, three mode tiles, Level with what each step means, compact colour and clock switches, a Learn row
       that says where you are, and a Start button that names the game. */
    chess: function () {
      var setup = document.getElementById('setup');
      if (!setup || setup.querySelector('.as-stats')) return;
      html.classList.add('as-kit');
      var modes = setup.querySelector('.modes');
      setup.insertBefore(stats('chess'), modes);
      setup.insertBefore(kicker('How do you want to play?'), modes);
      var short = { ai: ['vs Computer', 'easy to hard'], local: ['Pass & Play', 'one phone'], multiplayer: ['Friends', 'room code'] };
      Array.prototype.forEach.call(modes.querySelectorAll('.mode'), function (b) {
        var t = short[b.dataset.mode]; if (!t) return;
        var st = b.querySelector('.as-txt strong, b'), sm = b.querySelector('.as-txt span:not(.as-sub), .as-txt small, b + span');
        if (st) st.textContent = t[0];
        if (sm) sm.textContent = t[1];
      });
      // Level, You play and Timer: each new row lives inside its old field (the game still hides the field per mode)
      var pressed = function (segId) { var x = document.querySelector('#' + segId + ' [aria-pressed="true"]'); return x ? x.dataset.v : ''; };
      var press = function (segId, v) { var x = document.querySelector('#' + segId + ' button[data-v="' + v + '"]'); if (x) x.click(); };
      var inField = function (fid, r) { var f = document.getElementById(fid); if (!f) return; f.classList.add('as-fld'); f.appendChild(r.el); };
      var K = function (c) { return window.rcIcon ? window.rcIcon(c, 18) + ' ' : ''; };
      var lvl = segRow('Level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], function () { return pressed('levelSeg') || 'medium'; }, function (v) { press('levelSeg', v); });
      var col = dropRow('You play', [
        { v: 'w', t: 'White', html: K('kingw') + 'White', sub: 'you move first' },
        { v: 'b', t: 'Black', html: K('kingb') + 'Black', sub: 'the computer moves first' },
        { v: 'r', t: 'Random', sub: 'a coin toss decides' }], function () { return pressed('colorSeg') || 'w'; }, function (v) { press('colorSeg', v); });
      var tim = dropRow('Timer', [
        { v: 'none', t: 'None', sub: 'take your time' },
        { v: '2+1', t: '2+1', sub: '+1 second a move' },
        { v: '5+0', t: '5 min', sub: '5 minutes each' },
        { v: '10+0', t: '10 min', sub: '10 minutes each' }], function () { return pressed('timeSeg') || 'none'; }, function (v) { press('timeSeg', v); });
      inField('levelField', lvl); inField('colorField', col); inField('timeField', tim);
      // You play and Timer side by side; all three rows have a small label on top (round 11)
      [lvl, col, tim].forEach(function (r) { r.el.classList.add('as-col'); });
      var cfEl = document.getElementById('colorField'), tfEl = document.getElementById('timeField');
      if (cfEl && tfEl) { var pair = el('div', 'as-pair'); cfEl.parentNode.insertBefore(pair, cfEl); pair.appendChild(cfEl); pair.appendChild(tfEl); }
      // Lessons to master chess: the paid course, a normal row right under the ways to play (KARO round)
      var lf = document.getElementById('lookField'), learn = document.getElementById('learnLink'), start = document.getElementById('startBtn');
      if (learn) {
        var done = 0; try { var lp = JSON.parse(localStorage.getItem('rc-learn-chess-progress') || 'null'); if (lp) done = Array.isArray(lp) ? lp.length : (lp.done ? (Array.isArray(lp.done) ? lp.done.length : Object.keys(lp.done).length) : Object.keys(lp).length); } catch (e) { /* none */ }
        learn.classList.add('as-learnrow', 'as-lessons');
        var lb = learn.querySelector('.learn-txt b'); if (lb) lb.textContent = 'Lessons to master chess';
        var lt = learn.querySelector('.learn-txt span');
        if (lt) lt.innerHTML = '<i class="as-tag">PREMIUM</i>' + esc(done ? 'Lesson ' + Math.min(done + 1, 52) + ' of 52 · continue' : '52 classes · first 3 free');
        modes.parentNode.insertBefore(learn, modes.nextSibling);
      }
      // LOOK · tap to change: picture tiles for the board and the pieces, like Ludo and Snakes (each opens its picker)
      var lr = lf && lf.querySelector('.look-row');
      if (lr) {
        lf.hidden = true; lf.classList.add('as-gone');
        var looks = el('div', 'as-two as-looks');
        var tile = function (label, prevId, nameId, btnId) {
          var t = el('button', 'as-tile2', '<span class="as-tl">' + esc(label) + '</span><span class="as-tv"><span class="as-pv" aria-hidden="true"></span><span class="as-tn"></span></span>');
          t.type = 'button'; t.setAttribute('aria-haspopup', 'dialog');
          t.addEventListener('click', function () { go('#' + btnId); });
          var paint = function () {
            var src = document.getElementById(prevId), nm = document.getElementById(nameId), pv = t.querySelector('.as-pv');
            pv.innerHTML = ''; if (src) { var c = src.cloneNode(true); c.removeAttribute('id'); pv.appendChild(c); }
            var n = nm ? nm.textContent.trim() : '';
            t.querySelector('.as-tn').textContent = n; t.setAttribute('aria-label', label + ': ' + n + '. Change');
          };
          paint();
          [prevId, nameId].forEach(function (i) { var n = document.getElementById(i); if (n && window.MutationObserver) new MutationObserver(paint).observe(n, { childList: true, characterData: true, subtree: true, attributes: true }); });
          return t;
        };
        looks.appendChild(tile('Board', 'lookBoardSw', 'lookBoardName', 'lookBoard'));
        looks.appendChild(tile('Pieces', 'lookPiecesPc', 'lookPiecesName', 'lookPieces'));
        setup.insertBefore(kicker('Look', 'tap to change'), start);
        setup.insertBefore(looks, start);
      }
      // the Play button names the game
      var TL = { none: '', '2+1': ' · 2+1', '5+0': ' · 5 MIN', '10+0': ' · 10 MIN' };
      var label = function () {
        lvl.paint(); col.paint(); tim.paint();
        var mode = (setup.querySelector('.mode[aria-pressed="true"]') || {}).dataset || {};
        var t = TL[pressed('timeSeg')] || '';
        if (mode.mode !== 'ai') { start.textContent = mode.mode === 'local' ? 'START · PASS & PLAY' + t : 'START GAME'; return; }
        var c = pressed('colorSeg') || 'w';
        start.textContent = 'PLAY ' + (c === 'b' ? 'BLACK' : c === 'r' ? 'RANDOM' : 'WHITE') + ' · ' + (pressed('levelSeg') || 'medium').toUpperCase() + t;
      };
      label(); setup.addEventListener('click', function () { setTimeout(label, 0); });
      dock(setup, ['startBtn']);
    },
    /* Sudoku (round 11): Continue card when a puzzle is unfinished, the daily card with the week and the streak,
       Solo / Race friends tiles, one Level row, Lessons, and one Play button at the bottom that says what it will do.
       Everything drives the page's own buttons (#dailyBtn, #levels, #resumeBtn), so the game itself is unchanged. */
    sudoku: function () {
      var setup = document.getElementById('setup');
      if (!setup || setup.querySelector('.as-sdk')) return;
      html.classList.add('as-kit');
      setup.classList.add('as-sudoku');
      var hero = setup.querySelector('.as-hero'), st = document.getElementById('stats');
      var get = function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
      var LV = ['easy', 'medium', 'hard', 'expert'], LVN = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
      var NOTE = { easy: '40 clues', medium: '33 clues', hard: '28 clues', expert: 'about 25 clues' };
      var box = el('div', 'as-sdk');
      // continue card
      var cont = el('button', 'as-sdk-cont', '<span class="as-mini" aria-hidden="true"></span><span class="as-sdk-ct"><b>Continue your puzzle</b><small></small><span class="as-sdk-bar"><i></i></span></span>');
      cont.type = 'button';
      // daily card
      var daily = el('button', 'as-sdk-daily', '<span class="as-sdk-tag">DAILY PUZZLE</span><span class="as-sdk-tick" aria-hidden="true">✓</span><b></b><small></small><span class="as-week"></span>');
      daily.type = 'button';
      // ways to play
      var modesK = kicker('How do you want to play?');
      var tiles = el('div', 'as-sdk-tiles', '<button type="button" class="as-sdk-tile on" data-m="solo" aria-pressed="true"><span class="as-sdk-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/></svg></span><b>Solo</b><small>works offline</small></button>' +
        '<button type="button" class="as-sdk-tile" data-m="race" aria-pressed="false"><span class="as-sdk-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5L5 13.5h6l-1.5 8 8.5-11h-6z"/></svg></span><b>Race friends</b><small>room code</small></button>');
      // level row
      var sel = null;                                    // 'resume' | 'daily' | a level
      var lvlRow = el('div', 'as-sdk-lvl', '<div class="as-sdk-hd"><span>Level</span><small></small></div>');
      var seg = segRow('Level', LV.map(function (k) { return [k, LVN[k]]; }), function () { return LV.indexOf(sel) >= 0 ? sel : ''; }, function (v) { sel = v; paint(); });
      lvlRow.appendChild(seg.el.querySelector('.as-seg'));
      // lessons
      var learn = document.getElementById('learnLink');
      if (learn) {
        learn.classList.add('as-learnrow', 'as-lessons');
        var lb = learn.querySelector('.learn-txt b'); if (lb) lb.textContent = 'Lessons to master Sudoku';
        var lt = learn.querySelector('.learn-txt span'); if (lt) lt.innerHTML = '<i class="as-tag">FREE</i>25 classes · free for now';
      }
      // race: the page's race panel in a sheet
      var race = document.getElementById('raceCard'), rsh = null;
      if (race) { rsh = sheet('Race with friends'); rsh.body.appendChild(race); rsh.onClose = function () { paintTiles(false); }; }
      var paintTiles = function (r) { Array.prototype.forEach.call(tiles.children, function (t) { var on = (t.dataset.m === 'race') === r; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); }); };
      tiles.addEventListener('click', function (e) {
        var t = e.target.closest('[data-m]'); if (!t) return;
        if (t.dataset.m === 'race' && rsh) { race.hidden = false; paintTiles(true); rsh.open(); } else paintTiles(false);
      });
      // the Play button, fixed to the bottom
      var play = el('button', 'btn primary big as-sdk-play'); play.type = 'button'; play.id = 'sdkPlay';
      // how to play: the ? button opens the rules in a sheet
      var howto = setup.querySelector('details.howto');
      var hsh = sheet('How to play');
      if (howto) { var ul = howto.querySelector('ul'); if (ul) hsh.body.appendChild(ul); howto.classList.add('as-gone'); }
      var hbtn = el('button', 'as-gone'); hbtn.type = 'button'; hbtn.id = 'rcHowto'; hbtn.addEventListener('click', function () { hsh.open(); }); setup.appendChild(hbtn);

      box.appendChild(cont); box.appendChild(daily);
      box.appendChild(modesK); box.appendChild(tiles);
      box.appendChild(lvlRow);
      if (learn) box.appendChild(learn);
      if (hero) hero.parentNode.insertBefore(box, hero.nextSibling); else setup.insertBefore(box, setup.firstChild);
      if (st) { st.classList.add('as-gone'); }
      setup.appendChild(play);
      ['dailyBtn', 'levels', 'resumeBtn'].forEach(function (i) { var x = document.getElementById(i); if (x) x.classList.add('as-gone'); });
      Array.prototype.forEach.call(setup.querySelectorAll(':scope > .eyebrow, :scope > .as-row'), function (x) { x.classList.add('as-gone'); });

      var fmt = function (ms) { var t = Math.round(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
      var dkey = function (d) { var p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
      var state = function () {
        var g = get('rc-sudoku-game', null), stx = get('rc-sudoku-stats', {}) || {}, today = dkey(new Date());
        var saved = !document.getElementById('resumeBtn').hidden && g && !g.daily ? g : null;
        var dailyGame = g && g.daily === today && !g.done && !g.lost ? g : null;
        return { g: g, saved: saved, dailyGame: dailyGame, stats: stx, today: today, done: (stx.dailyDone || {})[today] != null };
      };
      var paint = function () {
        var s = state();
        // Race friends only when race rooms are on (the page hides its race panel otherwise)
        modesK.hidden = tiles.hidden = !race || (race.hidden && !(rsh && race.parentNode && race.closest('.as-scrim') && !race.closest('.as-scrim').hidden));
        // continue
        cont.hidden = !s.saved;
        if (s.saved) {
          var g = s.saved, filled = g.grid.filter(function (v) { return v; }).length;
          cont.querySelector('small').textContent = (LVN[g.level] || '') + ' · ' + fmt(g.elapsed || 0) + ' · ' + filled + ' of 81 filled';
          cont.querySelector('.as-sdk-bar i').style.width = Math.round(filled / 81 * 100) + '%';
          cont.querySelector('.as-mini').innerHTML = g.grid.map(function (v, i) { return '<i class="' + (g.puzzle[i] ? 'f' : v ? 'u' : '') + '">' + (v || '') + '</i>'; }).join('');
        }
        if (!sel || (sel === 'resume' && !s.saved) || (sel === 'daily' && s.done)) sel = s.saved ? 'resume' : !s.done ? 'daily' : ((s.g && s.g.level) || 'easy');
        // daily
        var dt = document.getElementById('dailyTitle'), dm = document.getElementById('dailyMeta');
        daily.querySelector('b').textContent = dt ? dt.textContent : 'Today';
        daily.querySelector('small').textContent = s.done ? 'Solved today · a new puzzle arrives tomorrow' : (dm ? dm.textContent : '');
        daily.classList.toggle('on', sel === 'daily'); daily.classList.toggle('solved', s.done);
        daily.setAttribute('aria-pressed', String(sel === 'daily'));
        var now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
        var dd = s.stats.dailyDone || {}, w = '';
        for (var i = 0; i < 7; i++) {
          var d = new Date(mon); d.setDate(mon.getDate() + i);
          var k = dkey(d), cls = (dd[k] != null ? ' d' : '') + (k === s.today ? ' t' : '');
          w += '<span class="' + cls + '"><i>' + (dd[k] != null ? '✓' : '') + '</i>' + 'MTWTFSS'[i] + '</span>';
        }
        var streak = (document.getElementById('dailyStreak') || {}).textContent || '';
        var sn = (streak.match(/(\d+)\s*day/) || [])[1] || '0';
        w += '<em class="as-sdk-streak" aria-label="' + sn + ' day streak">' + (window.rcIcon ? window.rcIcon('flame', 15) : '') + sn + '</em>';
        daily.querySelector('.as-week').innerHTML = w;
        // level row
        var isL = LV.indexOf(sel) >= 0;
        lvlRow.classList.toggle('dim', !isL);
        var bestEl = document.querySelector('#levels [data-level="' + (isL ? sel : '') + '"] em');
        lvlRow.querySelector('.as-sdk-hd small').textContent = isL ? NOTE[sel] + (bestEl && /Best/.test(bestEl.textContent) ? ' · ' + bestEl.textContent.replace('Best', 'best') : '') : 'or pick a level';
        seg.paint();
        cont.classList.toggle('on', sel === 'resume');
        // the Play button
        play.textContent = sel === 'resume' && s.saved ? 'CONTINUE · ' + fmt(s.saved.elapsed || 0)
          : sel === 'daily' ? (s.dailyGame ? "CONTINUE TODAY'S PUZZLE" : "PLAY TODAY'S PUZZLE")
          : 'PLAY ' + (LVN[sel] || 'Easy').toUpperCase();
      };
      cont.addEventListener('click', function () { sel = 'resume'; paint(); });
      daily.addEventListener('click', function () { if (state().done) { sel = sel || 'easy'; return; } sel = 'daily'; paint(); });
      play.addEventListener('click', function () {
        if (sel === 'resume') document.getElementById('resumeBtn').click();
        else if (sel === 'daily') document.getElementById('dailyBtn').click();
        else { var lb2 = document.querySelector('#levels [data-level="' + sel + '"]'); if (lb2) lb2.click(); }
      });
      paint();
      // the page redraws its menu each time it is shown: follow it
      ['levels', 'dailyStreak', 'resumeBtn', 'dailyTitle'].forEach(function (i) { var n = document.getElementById(i); if (n) new MutationObserver(function () { paint(); }).observe(n, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] }); });
      new MutationObserver(function () { if (!setup.hidden) paint(); }).observe(setup, { attributes: true, attributeFilter: ['hidden'] });
      dock(setup, ['sdkPlay']);
    },
    /* EKAH: stats, mode tiles, Computers / Score / Level on screen, More options (house rules, name),
       Table and Cards previews, Start at the bottom. */
    ekah: function () {
      var home = document.getElementById('home'), wrap = home && home.querySelector('.home-wrap');
      var panel = document.getElementById('panelLocal');
      if (!wrap || !panel || wrap.querySelector('.as-stats')) return;
      html.classList.add('as-kit');
      var modes = wrap.querySelector('.modes'), tabs = wrap.querySelector('.tabs');
      wrap.insertBefore(stats('ekah'), modes);
      // How to play stays on the ? button at the top, like every other game. A new player gets a short welcome
      // that opens it (EKAH is our own game; nobody knows its cards yet).
      var stEl = wrap.querySelector('.as-stats');
      if (stEl && stEl.hidden) {
        var wel = el('div', 'as-welcome', '<span class="as-welcome-t"><b>New to EKAH?</b><small>Learn the cards in 2 minutes</small></span><button type="button">How to play</button>');
        wel.querySelector('button').addEventListener('click', function () { go('#openGuide'); });
        wrap.insertBefore(wel, modes);
      }
      // Players (1 to 6 computer players) as buttons and Play to as a drop-down, on the main screen. They drive the
      // page's own hidden controls (#bots, #localTarget, #localCustom), which the game reads when it starts.
      var bots = document.getElementById('bots'), tgt = document.getElementById('localTarget');
      var wheels = panel.querySelector('.wheels'), wheelOpt = wheels && wheels.closest('.opt');
      var playBtn = document.getElementById('playLocal');
      var label = function () {
        var cv = document.getElementById('localCustom'), t = tgt && tgt.value === 'custom' ? ((cv && cv.value) || '') : (tgt ? tgt.value : '250');
        playBtn.textContent = 'START · VS ' + (bots ? bots.value : 3) + (t ? ' · TO ' + t : '');
      };
      var opts = el('div', 'as-lines');
      if (bots) {
        var pr = segRow('Opponents', [1, 2, 3, 4, 5, 6].map(function (n) { return [n, String(n)]; }), function () { return bots.value; },
          function (v) { bots.value = v; try { localStorage.setItem('ekahBots', v); } catch (e) { /* storage off */ } label(); });
        opts.appendChild(pr.el);
      }
      if (tgt) {
        var TG = [{ v: '100', t: '100 points', sub: 'quick game' }, { v: '150', t: '150 points', sub: 'short' }, { v: '200', t: '200 points', sub: 'short' },
          { v: '250', t: '250 points', sub: 'standard' }, { v: '300', t: '300 points', sub: 'longer' }, { v: '500', t: '500 points', sub: 'long game' },
          { v: 'custom', t: 'Custom…', sub: 'any score' }];
        var tr = dropRow('Play to', TG, function () { return tgt.value; },
          function (v) { if (tgt.value !== v) { tgt.value = v; tgt.dispatchEvent(new Event('change')); } label(); });
        opts.appendChild(tr.el);
        var cbox = document.getElementById('localCustomBox');
        var cin = document.getElementById('localCustom');
        if (cbox) { cbox.classList.add('as-custom'); opts.appendChild(cbox); }
        if (cin) cin.addEventListener('input', label);
      }
      if (wheelOpt) { wheels.hidden = true; wheelOpt.insertBefore(opts, wheelOpt.firstChild); }
      var lvl = document.getElementById('levelLabel'); if (lvl) { lvl.textContent = 'Level'; var lo = lvl.closest('.opt'); if (lo) lo.classList.add('as-lvl'); }
      // KARO round: fixed rules (client.js hides the switches), Table and Card themes side by side, then Your name
      var house = document.getElementById('houseLocal').closest('.opt'); if (house) house.classList.add('as-gone');
      var errEl = document.getElementById('localErr');
      var pick = wrap.querySelector('.table-pick'), tt = document.getElementById('tableThemes'), ct = document.getElementById('cardThemes');
      if (pick && tt && ct) {
        pick.classList.add('as-gone');
        var two = el('div', 'as-two');
        var chev = '<svg class="as-ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
        // Table: a small swatch and the name; the list drops down under it
        var tw = el('div', 'as-tile-wrap');
        var tb = el('button', 'as-tile2', '<span class="as-tl">Table</span><span class="as-tv"><i class="as-sq" aria-hidden="true"></i><span class="as-tn"></span>' + chev + '</span>');
        tb.type = 'button'; tb.setAttribute('aria-haspopup', 'listbox'); tb.setAttribute('aria-expanded', 'false');
        var tl = el('div', 'as-ddl as-tlist'); tl.setAttribute('role', 'listbox'); tl.setAttribute('aria-label', 'Table colour'); tl.hidden = true;
        tw.appendChild(tb); tw.appendChild(tl);
        var swatch = function (btn) { var sp = btn.querySelector('span'); return sp ? getComputedStyle(sp).backgroundImage !== 'none' ? getComputedStyle(sp).backgroundImage : getComputedStyle(sp).backgroundColor : ''; };
        var tname = function (btn) { return btn.textContent.trim(); };
        var tpaint = function () {
          var cur = tt.querySelector('[aria-pressed="true"]') || tt.querySelector('button');
          if (!cur) return;
          tb.querySelector('.as-sq').style.background = swatch(cur);
          tb.querySelector('.as-tn').textContent = tname(cur);
          tl.innerHTML = '';
          Array.prototype.forEach.call(tt.querySelectorAll('button'), function (x) {
            var on = x === cur, o = el('button', 'as-ddo' + (on ? ' on' : ''), '<b><i class="as-sq" aria-hidden="true"></i>' + esc(tname(x)) + '</b>');
            o.type = 'button'; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(on));
            o.querySelector('.as-sq').style.background = swatch(x);
            o.addEventListener('click', function () { tclose(); x.click(); setTimeout(tpaint, 0); });
            tl.appendChild(o);
          });
        };
        var toutside = function (e) { if (!tw.contains(e.target)) tclose(); };
        var tclose = function () { tl.hidden = true; tb.setAttribute('aria-expanded', 'false'); tw.classList.remove('open'); document.removeEventListener('pointerdown', toutside, true); };
        tb.addEventListener('click', function () {
          if (!tl.hidden) { tclose(); return; }
          tpaint(); tl.hidden = false; tw.classList.add('open'); tb.setAttribute('aria-expanded', 'true');
          tl.classList.remove('up'); var r = tb.getBoundingClientRect();
          if (r.bottom + tl.offsetHeight + 8 > window.innerHeight && r.top - tl.offsetHeight - 8 > 0) tl.classList.add('up');
          document.addEventListener('pointerdown', toutside, true);
        });
        tw.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !tl.hidden) { e.stopPropagation(); tclose(); tb.focus(); } });
        window.rcAppBackSheets = window.rcAppBackSheets || [];
        window.rcAppBackSheets.push(function () { if (tl.hidden) return false; tclose(); return true; });
        // Card themes: a tiny preview of the cards in use; the sheet shows every theme
        var cs = sheet('Card themes');
        cs.body.appendChild(kicker('Tap a theme to use it'));
        cs.body.appendChild(ct);
        var cb = el('button', 'as-tile2', '<span class="as-tl">Cards</span><span class="as-tv"><span class="as-fan" aria-hidden="true"></span><span class="as-tn"></span><b class="as-go" aria-hidden="true">›</b></span>');
        cb.type = 'button'; cb.setAttribute('aria-haspopup', 'dialog');
        var cpaint = function () {
          var cur = ct.querySelector('[aria-pressed="true"]') || ct.querySelector('button');
          if (!cur) return;
          var nm = cur.cloneNode(true); var pv = nm.querySelector('.cs-prev'); if (pv) pv.remove();
          cb.querySelector('.as-tn').textContent = nm.textContent.trim();
          cb.setAttribute('aria-label', 'Card themes: ' + nm.textContent.trim() + '. Change');
          var fan = cb.querySelector('.as-fan'), src = cur.querySelector('.cs-prev');
          fan.innerHTML = src ? src.outerHTML : '';
          var fp = fan.firstChild;
          if (fp) requestAnimationFrame(function () {
            fp.style.transform = 'none';
            var w = Math.max(fp.scrollWidth, fp.getBoundingClientRect().width), h = Math.max(fp.scrollHeight, fp.getBoundingClientRect().height);
            if (!w || !h) return;
            var FW = fan.clientWidth || 58, FH = fan.clientHeight || 42, k = Math.min(FW / w, FH / h);
            fp.style.transform = 'scale(' + k + ')'; fp.style.left = ((FW - w * k) / 2) + 'px'; fp.style.top = ((FH - h * k) / 2) + 'px';
          });
        };
        cb.addEventListener('click', function () { cs.open(); });
        ct.addEventListener('click', function (e) { if (e.target.closest('button')) setTimeout(function () { cpaint(); cs.close(); }, 0); });
        two.appendChild(tw); two.appendChild(cb);
        two.classList.add('as-looks');
        panel.insertBefore(kicker('Look', 'tap to change'), errEl);
        panel.insertBefore(two, errEl);
        tpaint(); cpaint();
        if (window.MutationObserver) new MutationObserver(function () { cpaint(); }).observe(ct, { childList: true });
      }
      // Your name: its own row (shown to other players)
      var profile = wrap.querySelector('.profile');
      if (profile) {
        profile.classList.add('as-you');
        var pl = profile.querySelector('label'); if (pl) pl.textContent = 'Your name';
        panel.insertBefore(profile, errEl);
      }
      var learn = wrap.querySelector('.learn'); if (learn) learn.classList.add('as-gone');
      label();
      dock(home, ['playLocal', 'createRoom']);
    },
  };

  /* One top bar for every game: icon-only round tools (like Ludo, Snakes and EKAH), the name in words for screen readers. */
  var ICONS = {
    palette: '<svg viewBox="0 0 24 24" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1-.8-1.4-.8-2.4 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>',
    fresh: '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  };
  var iconOnly = function (btn, icon, label) {
    if (!btn || btn.classList.contains('as-icon-only')) return;
    var name = label || btn.textContent.trim();
    btn.innerHTML = ICONS[icon]; btn.classList.add('as-icon-only');
    btn.setAttribute('aria-label', name); btn.setAttribute('title', name);
  };
  var bars = function () {
    if (id === 'chess') { iconOnly(document.getElementById('themeOpen'), 'palette', 'Themes'); }
    var fresh = document.getElementById(id === 'chess' ? 'topAction' : id === 'sudoku' ? 'newBtn' : '');
    if (fresh) {
      // the page sets this button's words when it changes what it does: keep them as the label, show the icon
      var sync = function () { var t = fresh.textContent.trim(); if (t) { fresh.dataset.name = t; fresh.classList.remove('as-icon-only'); iconOnly(fresh, 'fresh', t); } };
      sync(); new MutationObserver(sync).observe(fresh, { childList: true, characterData: true, subtree: true });
    }
  };

  var run = function () { build(); try { bars(); } catch (e) { /* keep the bar as it was */ } if (KIT[id]) { try { KIT[id](); } catch (e) { try { console.warn('app-skin', e); } catch (x) { /* no console */ } } } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
