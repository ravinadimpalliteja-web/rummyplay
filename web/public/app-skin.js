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
  var bg = BGS[window.rcBg ? window.rcBg() : 'bg-emerald'] || BGS['bg-emerald'];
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
    ekah: { screen: '#home', title: 'EKAH', meta: '2–6 players', back: '#home .club-back', info: ['#openGuide', 'help', 'How to play'],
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
    return el('div', 'as-stats', '<div><b>' + st.played + '</b><small>games</small></div><div><b>' + st.wins + '</b><small>wins</small></div><div><b>' + (st.streak ? (window.rcIcon ? window.rcIcon('flame', 16) : '') + st.streak : '0') + '</b><small>day streak</small></div>');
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
      var DESC = { easy: 'beginner', medium: 'club player', hard: 'strong' };
      Array.prototype.forEach.call(document.querySelectorAll('#levelSeg button'), function (b) {
        if (!b.querySelector('small')) b.insertAdjacentHTML('beforeend', '<small>' + DESC[b.dataset.v] + '</small>');
      });
      var K = function (c) { return window.rcIcon ? window.rcIcon(c, 17) + ' ' : ''; };
      var SHORT = { w: K('kingw') + 'White', b: K('kingb') + 'Black', r: 'Random', none: 'None', '2+1': '2+1', '5+0': '5 min', '10+0': '10 min' };
      Array.prototype.forEach.call(document.querySelectorAll('#colorSeg button, #timeSeg button'), function (b) { if (SHORT[b.dataset.v]) b.innerHTML = SHORT[b.dataset.v]; });
      var cl = document.querySelector('#timeField > span'); if (cl) cl.textContent = 'Clock';
      // Look: board and pieces, like every game's lobby; both open the Themes dialog
      var dlg = document.getElementById('themeDialog'), topen = document.getElementById('themeOpen');
      // (skipped when the page has its own Look row, #lookField, which opens Board or Pieces on their own)
      if (dlg && topen && !document.getElementById('lookField')) {
        var cs = function () { var b = getComputedStyle(document.body); return [b.getPropertyValue('--light-sq').trim() || '#e1eee2', b.getPropertyValue('--dark-sq').trim() || '#327b5a']; };
        var lk = looks([
          { label: 'Board', value: function () { var b = document.querySelector('#themeDialog .theme-card[data-theme][aria-pressed="true"] b'); return b ? b.textContent : 'Emerald Classic'; },
            thumb: function () { var c = cs(); return '<span style="display:block;width:100%;height:100%;background:conic-gradient(' + c[1] + ' 0 25%,' + c[0] + ' 0 50%,' + c[1] + ' 0 75%,' + c[0] + ' 0) 0 0/50% 50%"></span>'; } },
          { label: 'Pieces', value: function () { var b = document.querySelector('#pieceCards [aria-pressed="true"] b'); return b ? b.textContent : 'Ambaro Royal'; },
            thumb: function () { var sv = document.querySelectorAll('#pieceCards [aria-pressed="true"] .piece-preview svg'); return sv.length ? '<span class="as-pc-th">' + sv[0].outerHTML + sv[3].outerHTML + '</span>' : '♞'; } },
        ], function () { topen.click(); });
        new MutationObserver(function () { if (dlg.hidden) lk.paint(); }).observe(dlg, { attributes: true, attributeFilter: ['hidden'] });
        setup.insertBefore(kicker('Look', 'tap to change'), document.getElementById('startBtn'));
        setup.insertBefore(lk.el, document.getElementById('startBtn'));
      }
      // Learn Chess: one row, continuing where the player is
      var learn = document.getElementById('learnLink');
      if (learn) {
        var done = 0; try { var lp = JSON.parse(localStorage.getItem('rc-learn-chess-progress') || 'null'); if (lp) done = Array.isArray(lp) ? lp.length : (lp.done ? (Array.isArray(lp.done) ? lp.done.length : Object.keys(lp.done).length) : Object.keys(lp).length); } catch (e) { /* none */ }
        learn.classList.add('as-learnrow');
        var lt = learn.querySelector('.learn-txt span'); if (lt) lt.textContent = done ? 'Lesson ' + Math.min(done + 1, 52) + ' of 52 · continue' : '52 classes · first 3 free';
        setup.insertBefore(learn, document.getElementById('startBtn'));
      }
      // the Start button names the game
      var start = document.getElementById('startBtn');
      var label = function () {
        var mode = (setup.querySelector('.mode[aria-pressed="true"]') || {}).dataset || {};
        if (mode.mode !== 'ai') { start.textContent = mode.mode === 'local' ? 'START · PASS & PLAY' : 'START GAME'; return; }
        var lv = setup.querySelector('#levelSeg [aria-pressed="true"]'), co = setup.querySelector('#colorSeg [aria-pressed="true"]');
        var c = co ? co.dataset.v : 'w';
        start.textContent = 'PLAY ' + (c === 'b' ? 'BLACK' : c === 'r' ? 'RANDOM' : 'WHITE') + ' · ' + (lv ? lv.dataset.v.toUpperCase() : 'MEDIUM');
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
      // How to play stays on the ? button at the top, like every other game
      // More options: house rules and the player's name
      var more = sheet('More options');
      var house = document.getElementById('houseLocal').closest('.opt');
      var profile = wrap.querySelector('.profile');
      more.body.appendChild(house);
      if (profile) { more.body.appendChild(kicker('Your name')); more.body.appendChild(profile); }
      var moreRow = row(svg('learn', 20), 'More options', more.open);
      var summary = function () {
        var on = Array.prototype.slice.call(document.querySelectorAll('#houseLocal .switch')).map(function (b) { return (b.getAttribute('aria-checked') === 'true' ? '✓ ' : '✗ ') + (b.querySelector('b') || b).textContent; });
        var nm = document.getElementById('name');
        moreRow.set(on.join(' · ') + (nm && nm.value ? ' · ' + nm.value : ''));
      };
      more.onClose = summary;
      var errEl = document.getElementById('localErr');
      panel.insertBefore(moreRow.el, errEl);
      // Look: Table and Cards
      var look = sheet('Look');
      var pick = wrap.querySelector('.table-pick');
      if (pick) look.body.appendChild(pick);
      var TABLE = { royal: ['Royal Purple', 'radial-gradient(circle at 50% 35%,#4B2A8A,#2A1A55 60%,#1C103A)'], kesari: ['Kesari', 'radial-gradient(circle at 50% 35%,#C2621F,#8A3410 60%,#3A1206)'], emerald: ['Emerald', 'radial-gradient(circle at 50% 35%,#1D7A59,#0F4D3A 60%,#062A1E)'], maroon: ['Royal Maroon', 'radial-gradient(circle at 50% 35%,#A8323F,#7A1426 60%,#3E030B)'] };
      var CARDS = { classic: 'Classic', gold: 'Royal Gold', mandala: 'Mandala', neon: 'Neon Night', pastel: 'Pastel Dream', folk: 'Madhubani' };
      var tbl = function () { return TABLE[html.dataset.table] || TABLE.royal; };
      var lk = looks([
        { label: 'Table', value: function () { return tbl()[0]; }, thumb: function () { return '<span style="display:block;width:100%;height:100%;background:' + tbl()[1] + '"></span>'; } },
        { label: 'Cards', value: function () { return CARDS[html.dataset.cards || 'classic']; }, thumb: function () { var p = document.querySelector('#cardThemes button[aria-pressed="true"] .cs-prev'); return p ? '<span class="as-cards-th">' + p.innerHTML + '</span>' : '🂠'; } },
      ], look.open);
      look.onClose = lk.paint;
      var playBtn = document.getElementById('playLocal');
      panel.insertBefore(kicker('Look', 'tap to change'), playBtn);
      panel.insertBefore(lk.el, playBtn);
      var learn = wrap.querySelector('.learn'); if (learn) learn.classList.add('as-gone');
      summary();
      // the Start button says what it will do
      var label = function () { var n = document.getElementById('bots'); playBtn.textContent = 'START · VS ' + (n ? n.value : 3); };
      label(); document.getElementById('botChips').addEventListener('click', function () { setTimeout(label, 0); });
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

  var run = function () { build(); try { bars(); } catch (e) { /* keep the bar as it was */ } if (KIT[id]) { try { KIT[id](); } catch (e) { /* keep the page as it was */ } } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
