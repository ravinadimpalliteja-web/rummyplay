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
    'bg-indigo': ['#0B1030', '#18205A', '#2C3A8C'], 'bg-purple': ['#1C0A2E', '#33124F', '#5A2A86'], 'bg-peacock': ['#04222A', '#0A3F4C', '#157A8C']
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
    ekah: { screen: '#home', title: 'EKAH', meta: '2–7 players', back: '#home .club-back', info: ['#openGuide', 'help', 'How to play'],
      modes: [['#tabLocal', 'bot', 'works offline', 'vs Computer'], ['#tabFriends', 'friends', 'room code', 'Friends'], ['#tabOnline', 'friends', 'Coming soon']] },
    chess: { screen: '#setup', title: 'Chess', meta: '2 players · three computer levels', back: '#clubLink', info: ['#learnLink', 'learn', 'Learn Chess'],
      modes: [['[data-mode="ai"]', 'bot', ''], ['[data-mode="local"]', 'phone', ''], ['[data-mode="multiplayer"]', 'friends', '']] },
    sudoku: { screen: '#setup', title: 'Sudoku', meta: 'A new daily puzzle · 4 levels', back: '#clubLink', info: ['#learnLink', 'learn', 'Learn Sudoku'], modes: [] },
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
    if (cfg.frame) return;                              // Word Puzzle: one screen, restyled by app-skin.css only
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
    hero.querySelector('.as-meta').textContent = cfg.meta;
    hero.querySelector('[data-as="back"]').addEventListener('click', function () { go(cfg.back); });
    hero.querySelector('[data-as="info"]').addEventListener('click', function () { go(cfg.info[0]); });
    screen.insertBefore(hero, screen.firstChild);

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
      // More options: board, pieces and Learn chess in one sheet
      var lf = document.getElementById('lookField'), learn = document.getElementById('learnLink'), start = document.getElementById('startBtn');
      var sh = sheet('More options');
      var lr = lf && lf.querySelector('.look-row');
      if (lr) { sh.body.appendChild(kicker('Look')); sh.body.appendChild(lr); lf.hidden = true; lf.classList.add('as-gone');
        Array.prototype.forEach.call(lr.querySelectorAll('button'), function (x) { x.addEventListener('click', function () { sh.close(); }); }); }
      if (learn) {
        var done = 0; try { var lp = JSON.parse(localStorage.getItem('rc-learn-chess-progress') || 'null'); if (lp) done = Array.isArray(lp) ? lp.length : (lp.done ? (Array.isArray(lp.done) ? lp.done.length : Object.keys(lp.done).length) : Object.keys(lp).length); } catch (e) { /* none */ }
        learn.classList.add('as-learnrow');
        var lt = learn.querySelector('.learn-txt span'); if (lt) lt.textContent = done ? 'Lesson ' + Math.min(done + 1, 52) + ' of 52 · continue' : '52 classes · first 3 free';
        sh.body.appendChild(kicker('Learn')); sh.body.appendChild(learn);
      }
      var more = row('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>', 'More options', function () { sh.open(); });
      more.el.classList.add('as-more'); more.set('Board · pieces · Learn chess');
      setup.insertBefore(more.el, start);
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
    },
    /* Sudoku: Today's puzzle as one bright row, Race with friends and Learn as rows, levels as tiles. */
    sudoku: function () {
      var setup = document.getElementById('setup');
      if (!setup || setup.querySelector('.as-sudoku')) return;
      html.classList.add('as-kit');
      setup.classList.add('as-sudoku');
      var hero = setup.querySelector('.as-hero'), st = document.getElementById('stats');
      if (st && hero) hero.parentNode.insertBefore(st, hero.nextSibling);          // its own stats strip, at the top
      // a new player never sees zeros: the stats strip and a 0-day streak stay hidden until there is something to show
      var zeroes = function () {
        if (st) st.hidden = !Array.prototype.some.call(st.querySelectorAll('b'), function (b) { return parseInt(b.textContent, 10) > 0; });
        var ds = document.getElementById('dailyStreak'); if (ds) ds.hidden = !/[1-9]\d* day streak/.test(ds.textContent) && !/Best [1-9]/.test(ds.textContent);
      };
      zeroes();
      [st, document.getElementById('dailyStreak')].forEach(function (n) { if (n) new MutationObserver(zeroes).observe(n, { childList: true, subtree: true, characterData: true }); });
      // Race with friends: one row that opens the race panel in a sheet
      var race = document.getElementById('raceCard');
      if (race) {
        var sh = sheet('Race with friends');
        sh.body.appendChild(race);
        var r = row('<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M13.5 2.5L5 13.5h6l-1.5 8 8.5-11h-6z"/></svg>', 'Race with friends', function () { race.hidden = false; sh.open(); });
        r.set('Same puzzle for everyone · fastest wins');
        var lv = document.getElementById('levels');
        lv.parentNode.insertBefore(r.el, lv.nextSibling);
        if (document.getElementById('backToRace') && !document.getElementById('backToRace').hidden) r.set('You are in a race · tap to return');
      }
      var learn = document.getElementById('learnLink');
      if (learn) learn.classList.add('as-learnrow');
      var ey = setup.querySelectorAll('.eyebrow'); if (ey[1]) ey[1].textContent = 'Choose a level';
      // a short Play button leaves room for the date (the page's own script may change its text; keep it short)
      var go = document.getElementById('dailyGo');
      if (go) { var fix = function () { if (/today/i.test(go.textContent)) go.textContent = 'Play'; else if (/again|replay/i.test(go.textContent)) go.textContent = 'Replay'; }; fix(); new MutationObserver(fix).observe(go, { childList: true, characterData: true, subtree: true }); }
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
        var pr = segRow('Players', [1, 2, 3, 4, 5, 6].map(function (n) { return [n, String(n)]; }), function () { return bots.value; },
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
      // More options: house rules, the player's name, and the table and card looks
      var more = sheet('More options');
      var house = document.getElementById('houseLocal').closest('.opt');
      var profile = wrap.querySelector('.profile');
      more.body.appendChild(house);
      var pick = wrap.querySelector('.table-pick');
      if (pick) more.body.appendChild(pick);
      if (profile) { more.body.appendChild(kicker('Your name')); more.body.appendChild(profile); }
      var moreRow = row(svg('learn', 20), 'More options', more.open);
      moreRow.el.classList.add('as-more');
      moreRow.set('Rules · table and cards · your name');
      var errEl = document.getElementById('localErr');
      panel.insertBefore(moreRow.el, errEl);
      var learn = wrap.querySelector('.learn'); if (learn) learn.classList.add('as-gone');
      label();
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
