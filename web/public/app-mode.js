/* Games inside the app: in the Android app, EKAH, Chess, Sudoku and Word Puzzle open in the game layer (a full-screen
   frame that slides in over Home, see rcLayer below) instead of replacing Home. A page inside the layer uses the app's
   own Capacitor bridge, so sound, vibration, the back button and the system bars work as on a page of its own. */
(function () {
  if (window.parent === window) return;
  try {
    var P = window.parent;
    if (P.rcLayer && P.Capacitor) { window.Capacitor = P.Capacitor; window.rcInLayer = true; }
    else if (P.rcLayer && P.rcAppView) window.rcInLayer = true;   // iPhone / iPad: the same layer, without Capacitor
  } catch (e) { /* not our frame */ }
})();
/* iPhone and iPad (in Safari, Chrome or added to the Home Screen) get the app view too: the same app layout, lobbies
   and pages as the Android app (Apple has no Capacitor app of ours, so it runs as a website). iPads that report
   themselves as a Mac are known by their touch screen. Android browsers and computers keep the website.
   window.rcIOS: an iPhone or iPad. window.rcAppView: the app layout is on (the Android app, or iOS).
   window.rcStandalone: opened from the Home Screen icon (full screen, no browser bars).
   For testing on a computer: localStorage rc-app-view = "ios" pretends to be an iPhone. */
(function () {
  var ua = navigator.userAgent || '', forced = false;
  try { forced = window.localStorage.getItem('rc-app-view') === 'ios'; } catch (e) { /* storage off */ }
  var ios = forced || /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  var C = window.Capacitor, native = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()) || !!window.androidBridge;   // the Android app's bridge, as @capacitor/core detects it
  var standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  window.rcIOS = ios && !native;
  window.rcAppView = native || window.rcIOS;
  window.rcStandalone = !!standalone;
  var root = document.documentElement;
  if (window.rcIOS) root.classList.add('rc-ios');
  if (window.rcStandalone) root.classList.add('rc-standalone');
})();
/* Royal Club inside the Android app (Capacitor): make the pages feel like an app, not a website.
   Loaded by every page; does nothing in a normal browser.
   - html.rc-app class for app-only styles (no website footer or top-bar links, no text selection or long-press
     menus, no tap flash, no overscroll bounce)
   - navigator.vibrate goes through the Haptics plugin, so the games' existing buzzes work on Android phones */
/* Finished games, for coins and XP: every game calls rcReport(game, result, info) once when a game ends
   (result: "win", "lose", "draw" or "done" for pass & play). The app's Rewards (src/economy) collects the list
   when the home screen opens. Kept on this device in localStorage rc-game-events, newest 50.
   Stats: a finished practice game (against the computer, or a solo puzzle) also goes to the player's account as
   running totals (Supabase record_my_practice) when they're signed in. Room games pass info.online and are
   left to the room server, which records them itself. info: { online, place, players, score, timeMs }. */
/* Larger text (Settings → Text size): grows the small print (labels, notes, chat, hints) on every page by about 15%,
   without changing game boards, cards or buttons' layout. Stored on this device: localStorage rc-text = "large". */
(function () {
  var st = document.createElement('style');
  st.textContent = 'html.rc-big-text :is(p,small,label,li,figcaption,.rx-note,.rx-small,.al-note,.al-tile-sub,.rcc-msg,.rcc-text,.hint,.sub,.meta){zoom:1.15}'
    + 'html.rc-big-text :is(p,small,label,li) :is(p,small,label,li){zoom:1}'
    + 'html.rc-big-text :is(svg,canvas,.board,.card,.cell) :is(p,small,label,li){zoom:1}';
  (document.head || document.documentElement).appendChild(st);
  window.rcSetBigText = function (on) {
    document.documentElement.classList.toggle('rc-big-text', !!on);
    try { if (on) window.localStorage.setItem('rc-text', 'large'); else window.localStorage.removeItem('rc-text'); } catch (e) { /* storage off */ }
  };
  var big = false;
  try { big = window.localStorage.getItem('rc-text') === 'large'; } catch (e) { /* storage off */ }
  if (big) document.documentElement.classList.add('rc-big-text');
})();
/* Royal Ivory, a special theme (Settings › Look, id "bg-cream"): every page gets html.rc-ivory and /rc-ivory.css,
   which turn the app, lobbies, rooms and every game's frame ivory with a maroon top band. The app's theme.ts sends
   "rc:theme" when the player changes it; game pages in the layer follow at once through "storage" too. */
(function () {
  /* Peacock Majesty (id "bg-peacock") works the same way: html.rc-peacock and /rc-peacock.css, which add the painted
     palace background, feathers and gold arch to the app, the peacock cover on Profile, a soft peacock watermark on
     every game lobby and gold PLAY buttons. Both stylesheets load only for the player who picked that theme. */
  var sheet = function (id, href, on) {
    if (on && !document.getElementById(id)) {
      var l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = href;
      (document.head || document.documentElement).appendChild(l);
    }
  };
  var apply = function () {
    var t = '';
    try { t = window.localStorage.getItem('rc-app-bg') || ''; } catch (e) { /* storage off */ }
    var on = t === 'bg-cream', pea = t === 'bg-peacock';
    var root = document.documentElement;
    root.classList.toggle('rc-ivory', on);
    root.classList.toggle('rc-peacock', pea);
    sheet('rc-ivory-css', '/rc-ivory.css', on);
    sheet('rc-peacock-css', '/rc-peacock.css', pea);
    /* iPhone / iPad: the browser bars and the status bar strip take the theme's top colour (maroon in Royal Ivory) */
    if (window.rcIOS) {
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', on ? '#5A0C1A' : pea ? '#04241D' : '#0B3B2D');
    }
  };
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('rc:theme', apply);
  window.addEventListener('storage', function (e) { if (!e.key || e.key === 'rc-app-bg') apply(); });
})();
window.rcReport = function (game, result, info) {
  try {
    var k = 'rc-game-events', list = JSON.parse(window.localStorage.getItem(k) || '[]');
    if (!Array.isArray(list)) list = [];
    var e = { g: String(game), r: String(result), at: Date.now() }, inf = info || {};
    var n = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v) : 0; };
    if (n(inf.place) && n(inf.players)) { e.p = n(inf.place); e.n = n(inf.players); }   // stats only (place / players / time)
    if (n(inf.timeMs) && (result === 'win' || result === 'daily')) e.t = n(inf.timeMs);
    list.push(e);
    window.localStorage.setItem(k, JSON.stringify(list.slice(-50)));
  } catch (e) { /* storage off */ }
  window.rcTally(game, result, info && info.online);
  if (window.rcCelebrate) window.rcCelebrate(game, result, info);   // rc-rewards.js
  window.rcPractice(game, result, info);
};
/** Running totals per game for the lobbies' stats strip: games, wins, and a streak of days played (India time).
    Called by rcReport here and by reportGame (src/lib/report.ts) for Ludo and Snakes. */
window.rcTally = function (game, result, online) {
  try {
    if (result === 'spend' || result === 'earn') return;
    // the last game against the computer, for Home's "Play again" (one tap starts it again with the same settings)
    if (!online) window.localStorage.setItem('rc-last-game', JSON.stringify({ g: String(game), at: Date.now() }));
    var sk = 'rc-stats:' + String(game), st = JSON.parse(window.localStorage.getItem(sk) || 'null') || { played: 0, wins: 0, streak: 0, day: 0 };
    var today = Math.floor((Date.now() + 19800000) / 86400000);
    st.played++; if (result === 'win' || result === 'daily') st.wins++;
    // losses in a row against the computer (for the friendly computer, rcAssist); a win starts it again
    if (!online) { if (result === 'win' || result === 'daily') st.ls = 0; else if (result === 'lose') st.ls = (st.ls || 0) + 1; }
    if (st.day !== today) { st.streak = st.day === today - 1 ? st.streak + 1 : 1; st.day = today; }
    window.localStorage.setItem(sk, JSON.stringify(st));
  } catch (e) { /* storage off */ }
};
/** The friendly computer (Settings: Friendly computer, on unless rc-friendly = "off"): after more losses in a row against
    the computer than is normal for the table (opponents + 1, at least 2), the computer sometimes picks a weaker move:
    the chance it returns, 15% more with each further loss, at most 50%. A win brings it back to full strength. The games
    never use it on Hard. Ludo, EKAH and Chess call it before each computer move. */
window.rcAssist = function (game, opponents) {
  try {
    if (window.localStorage.getItem('rc-friendly') === 'off') return 0;
    var st = JSON.parse(window.localStorage.getItem('rc-stats:' + game) || 'null'), ls = (st && st.ls) || 0;
    var need = Math.max(2, (opponents || 1) + 1);
    return ls < need ? 0 : Math.min(0.5, 0.15 * (ls - need + 1));
  } catch (e) { return 0; }
};
/** This device's totals for one game: { played, wins, streak } (streak = days in a row with a game). */
window.rcStats = function (game) {
  try {
    var st = JSON.parse(window.localStorage.getItem('rc-stats:' + game) || 'null') || { played: 0, wins: 0, streak: 0, day: 0 };
    var today = Math.floor((Date.now() + 19800000) / 86400000);
    return { played: st.played, wins: st.wins, streak: st.day >= today - 1 ? st.streak : 0 };
  } catch (e) { return { played: 0, wins: 0, streak: 0 }; }
};
/* Daily puzzles: keep this player's time for today's puzzle (record) and read today's times from them and their friends
   (friends). Signed-in accounts only; never throws. friends() resolves to [{ name, av, ms|null, me }] or null. */
window.rcDaily = (function () {
  var url = '', key = '', store = '';
  function setup() {   // read when first used: the page sets RC_SUPABASE_URL / KEY after this script
    url = String(window.RC_SUPABASE_URL || ''); key = String(window.RC_SUPABASE_KEY || '');
    store = url ? 'sb-' + url.replace(/^https:\/\//, '').split('.')[0] + '-auth-token' : '';
  }
  function token() {
    var x; try { x = JSON.parse(window.localStorage.getItem(store) || 'null'); } catch (e) { x = null; }
    if (!x || !x.access_token || (x.user && x.user.is_anonymous)) return Promise.resolve(null);
    if (x.expires_at && x.expires_at * 1000 > Date.now() + 60000) return Promise.resolve(x.access_token);
    return fetch(url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: x.refresh_token }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (n) {
        if (!n || !n.access_token) return null;
        if (!n.expires_at && n.expires_in) n.expires_at = Math.floor(Date.now() / 1000) + n.expires_in;
        try { window.localStorage.setItem(store, JSON.stringify(n)); } catch (e) { /* storage off */ }
        return n.access_token;
      }).catch(function () { return null; });
  }
  function rpc(name, args) {
    setup();
    if (!url || !key) return Promise.resolve(null);
    return token().then(function (t) {
      if (!t) return null;
      return fetch(url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(args) })
        .then(function (r) { return r.ok ? r.json().catch(function () { return true; }) : null; });
    }).catch(function () { return null; });
  }
  return {
    record: function (game, day, ms) { return rpc('record_daily_time', { p_game: game, p_day: day, p_time_ms: Math.round(ms) }); },
    friends: function (game, day) { return rpc('friends_daily_times', { p_game: game, p_day: day }).then(function (l) { return Array.isArray(l) ? l : null; }); },
    fmt: function (ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  };
})();
/* Practice stats (same rules as src/lib/report.ts for the React games). Never throws; quietly skips when signed out. */
window.rcPractice = function (game, result, info) {
  info = info || {};
  var outcome = { win: 'win', daily: 'win', lose: 'loss', draw: 'draw' }[result];
  var url = String(window.RC_SUPABASE_URL || ''), key = String(window.RC_SUPABASE_KEY || '');
  if (!outcome || info.online || !url || !key || !/^[a-z][a-z0-9]{1,19}$/.test(String(game))) return;
  var store = 'sb-' + url.replace(/^https:\/\//, '').split('.')[0] + '-auth-token';
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v) : null; };
  var body = JSON.stringify({ p_game: String(game), p_outcome: outcome,
    p_place: (info.players || 0) >= 3 ? num(info.place) : null, p_score: num(info.score), p_time_ms: outcome === 'win' ? num(info.timeMs) : null });
  function session() { try { var x = JSON.parse(window.localStorage.getItem(store) || 'null'); return x && x.access_token && !(x.user && x.user.is_anonymous) ? x : null; } catch (e) { return null; } }
  function fresh() {
    var x = session();
    if (!x) return Promise.resolve(null);
    if (x.expires_at && x.expires_at * 1000 > Date.now() + 60000) return Promise.resolve(x.access_token);
    return fetch(url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: x.refresh_token }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (n) {
        if (!n || !n.access_token) return null;
        if (!n.expires_at && n.expires_in) n.expires_at = Math.floor(Date.now() / 1000) + n.expires_in;
        try { window.localStorage.setItem(store, JSON.stringify(n)); } catch (e) { /* storage off */ }
        return n.access_token;
      });
  }
  function send(tries) {
    fresh().then(function (tok) {
      if (!tok) return;
      return fetch(url + '/rest/v1/rpc/record_my_practice', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body })
        .then(function (r) { if (r.status >= 500 && tries > 0) setTimeout(function () { send(tries - 1); }, 4000); });
    }).catch(function () { if (tries > 0) setTimeout(function () { send(tries - 1); }, 4000); });
  }
  send(1);
};
(function () {
  if (!window.rcAppView) return;
  var C = window.Capacitor || {};   // on iPhone / iPad there are no app plugins: everything below checks before using one
  var root = document.documentElement;
  root.classList.add('rc-app');
  /* safety net for the launch splash (main.tsx hides it once Home has drawn): never longer than 4 s */
  if (!window.rcInLayer) setTimeout(function () { try { var S = C.Plugins && C.Plugins.SplashScreen; if (S && S.hide) { var p = S.hide(); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* none */ } }, 4000);
  var inLayer = !!window.rcInLayer;
  if (inLayer) root.classList.add('rc-in-layer');
  /* listeners on the app's plugins, removed when a page in the layer goes away (its frame closes or moves on) */
  var handles = [];
  var listen = function (plugin, ev, fn) {
    try { var h = plugin.addListener(ev, fn); handles.push(h); return h; } catch (e) { return null; }
  };
  window.rcLayerCleanup = function () {
    handles.splice(0).forEach(function (h) { Promise.resolve(h).then(function (x) { if (x && x.remove) x.remove(); }).catch(function () {}); });
  };
  window.addEventListener('pagehide', window.rcLayerCleanup);

  var css = [
    'html.rc-app{-webkit-tap-highlight-color:transparent;overscroll-behavior:none}',
    'html.rc-app body{overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
    'html.rc-app input,html.rc-app textarea,html.rc-app select,html.rc-app [contenteditable]{-webkit-user-select:text;user-select:text}',
    'html.rc-app img,html.rc-app svg,html.rc-app a{-webkit-user-drag:none}',
    'html.rc-app body{touch-action:manipulation}',
    /* buttons press down a touch when tapped; no scrollbars (fixed bars, only the middle scrolls) */
    'html.rc-app :is(button,[role="button"],a.btn,.btn):not(:disabled):active{filter:brightness(.9);scale:.97;transition:scale .06s,filter .06s}',
    'html.rc-app ::-webkit-scrollbar{display:none}html.rc-app *{scrollbar-width:none}',
    /* website-only parts of the main site */
    'html.rc-app .app-shell>footer{display:none!important}',
    'html.rc-app .topbar nav{display:none!important}',
    /* Edge to edge (viewport-fit=cover): the app draws behind the status and navigation bars. Screens without their
       own safe-area padding (lobbies, rooms) keep their content clear of the bars and the camera cut-out. */
    'html.rc-app .app-shell:not(:has(.rx, .sl-screen, .ld-screen)){padding-top:var(--safe-area-inset-top,env(safe-area-inset-top,0px));padding-bottom:var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px));box-sizing:border-box}'
  ].join('\n');
  /* no pinch or double-tap zoom, no long-press menu (except in text boxes), nothing to drag: an app, not a page */
  var vp = document.querySelector('meta[name="viewport"]');
  if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; (document.head || root).appendChild(vp); }
  vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no' + (/viewport-fit=cover/.test(vp.getAttribute('content') || '') ? ', viewport-fit=cover' : ''));
  document.addEventListener('contextmenu', function (e) { if (!(e.target.closest && e.target.closest('input,textarea,[contenteditable]'))) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { if (!(e.target.closest && e.target.closest('input,textarea'))) e.preventDefault(); });
  var style = document.createElement('style');
  style.id = 'rc-app-style';
  style.textContent = css;
  (document.head || root).appendChild(style);

  var H = C.Plugins && C.Plugins.Haptics;
  if (H && typeof H.vibrate === 'function') {
    var vibrate = function (p) {
      var ms = 0;
      if (Array.isArray(p)) { for (var i = 0; i < p.length; i += 2) ms += Number(p[i]) || 0; }   // on-times only
      else ms = Number(p) || 0;
      var off = false;
      try { off = window.localStorage.getItem('rc-vibrate') === 'off'; } catch (e) { /* storage off */ }   // Settings › Vibration
      if (ms > 0 && !off) { try { H.vibrate({ duration: Math.min(ms, 1000) }); } catch (e) { /* no vibrator */ } }
      return true;
    };
    try { Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true }); } catch (e) { /* read-only: keep the WebView's own */ }
  }

  /* A light tick under your finger when you press a button (Settings › Vibration turns it off with the rest). */
  document.addEventListener('pointerdown', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button,[role="button"],a.btn,.btn') : null;
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    try { navigator.vibrate(8); } catch (x) { /* none */ }
  }, { passive: true, capture: true });

  /* From the home screen, the other games' pages are fetched ahead while the phone is idle, so opening EKAH, Chess,
     Sudoku or Word Puzzle shows at once instead of loading. */
  if (location.pathname === '/') {
    window.addEventListener('load', function () {
      var go = function () {
        ['/ekah/', '/ekah/client.js', '/ekah/engine.js', '/ekah/style.css', '/chess/', '/sudoku/', '/words/', '/app-skin.css', '/app-skin.js'].forEach(function (u) {
          var l = document.createElement('link'); l.rel = 'prefetch'; l.href = u; document.head.appendChild(l);
        });
      };
      if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 2500);
    });
  }

  /* Background music (rc-music.js): off unless switched on in Settings › Music. */
  if (inLayer) { try { if (window.parent.rcMusic) window.rcMusic = window.parent.rcMusic; } catch (e) { /* none */ } }
  else { var music = document.createElement('script'); music.src = '/rc-music.js'; music.async = true; document.head.appendChild(music); }

  /* App skin (app-skin.css + app-skin.js): the app lobby look for EKAH, Chess, Sudoku and Word Puzzle. */
  if (/^\/(ekah|chess|sudoku|words)\/(index\.html)?$/.test(location.pathname)) {
    var skinCss = document.createElement('link');
    skinCss.rel = 'stylesheet';
    skinCss.href = '/app-skin.css';
    document.head.appendChild(skinCss);
    var skinJs = document.createElement('script');
    skinJs.src = '/app-skin.js';
    document.head.appendChild(skinJs);
  }

  /* Smooth page changes: a short fade before moving to another page of the app (home <-> EKAH, Chess, Sudoku, Word
     Puzzle), instead of a sudden blank flash. window.rcNavigate(url) does the same for script-driven moves. */
  var fadeCss = document.createElement('style');
  /* pages slide in from the right and slide out to the left, like screens in a phone app */
  fadeCss.textContent = 'html.rc-app body{transition:opacity .14s ease,transform .14s ease;animation:rc-page-in .24s cubic-bezier(.2,.8,.2,1)}' +
    'html.rc-app.rc-leaving body{opacity:0;transform:translateX(-18px)}' +
    'html.rc-app.rc-back body{animation-name:rc-page-back}' +
    '@keyframes rc-page-in{from{opacity:0;transform:translateX(22px)}}@keyframes rc-page-back{from{opacity:0;transform:translateX(-22px)}}' +
    'html.rc-in-layer body{animation:none}' +
    '@media (prefers-reduced-motion:reduce){html.rc-app body{transition:none;animation:none}}';
  try { if (sessionStorage.getItem('rc-nav-back') === '1') { root.classList.add('rc-back'); sessionStorage.removeItem('rc-nav-back'); } } catch (e) { /* storage off */ }
  (document.head || root).appendChild(fadeCss);
  var GAME_PAGE = /^\/(ekah|chess|sudoku|words)\//, isHome = function (p) { return p === '/' || p === '/index.html'; };
  window.rcNavigate = function (url) {
    var u = null;
    try { u = new URL(url, location.href); } catch (e) { /* old WebView */ }
    /* The app's built-in file server can't open a folder (words/daily/): it would show Home there instead. Every link
       to a folder opens that folder's page. */
    if (u && u.origin === location.origin && u.pathname !== '/' && /\/$/.test(u.pathname)) { u.pathname += 'index.html'; url = u.href; }
    if (u && u.origin === location.origin) {
      if (inLayer) {                                   // inside the layer: Home closes the layer; other pages open in it
        if (isHome(u.pathname)) { window.parent.rcLayer.close(u.search); return; }
        location.href = u.href; return;
      }
      if (isHome(location.pathname) && GAME_PAGE.test(u.pathname)) { openLayer(u.href); return; }
    }
    if (root.classList.contains('rc-leaving')) return;
    try { if (new URL(url, location.href).pathname === '/') sessionStorage.setItem('rc-nav-back', '1'); } catch (e) { /* old WebView */ }
    root.classList.add('rc-leaving');
    setTimeout(function () { window.location.href = url; }, 120);
    setTimeout(function () { root.classList.remove('rc-leaving'); }, 1500);   // if the move was cancelled
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || e.defaultPrevented || a.target || a.hasAttribute('download')) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(mailto|tel|sms|intent|https?:\/\/(?!localhost))/i.test(href)) return;
    e.preventDefault();
    window.rcNavigate(a.href);
  });
  window.addEventListener('pageshow', function () { root.classList.remove('rc-leaving'); });

  var A = C.Plugins && C.Plugins.App;
  var goBack = function () {
    if (inLayer) { window.parent.rcLayer.close(''); return; }
    if (window.history.length > 1) window.history.back(); else window.location.href = '/';
  };

  /* Full screen during games: while a game board is on screen the status bar (time, network, battery) and the
     navigation bar are hidden; a swipe from the edge shows them for a moment. Menus and lobbies keep it, on the dark bar behind it
     (capacitor.config.ts). Game boards: Ludo .ld-screen, Snakes .sl-screen, Spades .game-screen, and the
     #game screen of EKAH, Chess and Sudoku. */
  var SB = C.Plugins && C.Plugins.SystemBars;
  var GAME_SEL = '.ld-screen, .sl-screen, .game-screen, #game:not(.hidden):not([hidden])';
  var full = null, queued = false, gameEl = null;
  /* This runs on every class change, which in a game is many times a second (dice, hopping tokens). While the game that
     was found is still on the page and still matches, it is still on screen: no need to measure again (measuring makes
     the phone redo its styles each time, which cost a budget phone frames in Snakes). */
  var inGame = function () {
    if (full && gameEl && gameEl.isConnected && gameEl.matches(GAME_SEL)) return true;
    var el = document.querySelector(GAME_SEL); gameEl = el;
    return !!el && el.getClientRects().length > 0;
  };
  var syncBars = function (force) {
    if (root.classList.contains('rc-layer-open')) return;   // the page in the game layer looks after the bars
    var want = inGame();
    if (!SB || (!force && want === full)) return;
    full = want; root.classList.toggle('rc-full', want);
    /* games are fully immersive: both the status bar and the navigation bar hide (a swipe from an edge shows them) */
    ['StatusBar', 'NavigationBar'].forEach(function (bar) {
      try { var p = want ? SB.hide({ bar: bar }) : SB.show({ bar: bar }); if (p && p.catch) p.catch(function () {}); } catch (e) { /* older app */ }
    });
    if (!want) barStyle();
  };
  /* The status bar always has light icons: every screen has a dark (or, in Royal Ivory, maroon) strip under it.
     (It used to probe the colour under the bar, which picked dark icons when an ivory card reached the top.) */
  var lastStyle = '';
  var barStyle = function () {
    if (!SB || !SB.setStyle || lastStyle === 'DARK') return;
    lastStyle = 'DARK';
    try { var p = SB.setStyle({ style: 'DARK' }); if (p && p.catch) p.catch(function () {}); } catch (e) { /* older app */ }
  };
  /* its colour: the theme's darkest shade (maroon in Royal Ivory, whose screens are cream right up to the top) */
  var STRIP = { 'bg-emerald': '#072A20', 'bg-ruby': '#2C0207', 'bg-cream': '#4A0510', 'bg-indigo': '#0B1030', 'bg-purple': '#1C0A2E', 'bg-peacock': '#04241D' };
  var stripCss = document.createElement('style');
  stripCss.textContent = '.rc-sbar{position:fixed;left:0;right:0;top:0;height:var(--safe-area-inset-top,env(safe-area-inset-top,0px));z-index:2147483000;pointer-events:none;background:#072A20}' +
    'html.rc-full .rc-sbar{display:none}';
  (document.head || root).appendChild(stripCss);
  var paintStrip = function () {
    if (full) return;                                  // hidden during games (html.rc-full)
    var st = document.querySelector('.rc-sbar'); if (!st) return;
    var t = ''; try { t = localStorage.getItem('rc-app-bg') || ''; } catch (e) { /* storage off */ }
    var c = STRIP[t] || STRIP['bg-emerald'];   // no choice saved yet: Emerald is the default look
    if (st.getAttribute('data-c') !== c) { st.setAttribute('data-c', c); st.style.background = c; }
  };
  var queueSync = function () {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () { queued = false; syncBars(false); if (!full) barStyle(); paintStrip(); });
  };
  document.addEventListener('DOMContentLoaded', function () {
    syncBars(true);
    if (!inLayer) {                                    // the dark strip behind the status bar, so its light icons always show
      var strip = document.createElement('div'); strip.className = 'rc-sbar'; strip.setAttribute('aria-hidden', 'true');
      document.body.appendChild(strip); paintStrip();
    }
    new MutationObserver(queueSync).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  });
  if (A) listen(A, 'resume', function () { syncBars(true); });   // Android can bring the bar back after the app was away

  /* The game layer (Home only): a full-screen frame that slides in from the right over Home and slides away on Back.
     Home stays open underneath, exactly as it was; when the layer closes, Home counts the games just played. */
  var layer = null;
  var layerCss = document.createElement('style');
  layerCss.textContent = '.rc-layer{position:fixed;inset:0;z-index:2147480000;background:#06140F;' +
    'padding:var(--safe-area-inset-top,env(safe-area-inset-top,0px)) var(--safe-area-inset-right,env(safe-area-inset-right,0px)) var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)) var(--safe-area-inset-left,env(safe-area-inset-left,0px));' +
    'transform:translateX(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1);box-shadow:-14px 0 34px rgba(0,0,0,.5)}' +
    '.rc-layer.in{transform:none}.rc-layer iframe{display:block;width:100%;height:100%;border:0;background:transparent}' +
    '.rc-layer-shade{position:fixed;inset:0;z-index:2147479999;background:#000;opacity:0;transition:opacity .28s;pointer-events:none}' +
    '.rc-layer-shade.in{opacity:.45}' +
    '.rc-splash{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;transition:opacity .25s;pointer-events:none}' +
    '.rc-splash img{width:min(52vw,220px);height:auto;border-radius:28px;filter:drop-shadow(0 12px 24px rgba(0,0,0,.45));animation:rcSplash 1.1s ease-in-out infinite alternate}' +
    '.rc-splash b{font:700 clamp(28px,9vw,40px)/1 Cinzel,Georgia,serif;color:#FFE29A;letter-spacing:.04em;text-shadow:0 3px 0 rgba(0,0,0,.35)}' +
    '.rc-splash.out{opacity:0}@keyframes rcSplash{to{transform:translateY(-6px) scale(1.03)}}' +
    '@media (prefers-reduced-motion:reduce){.rc-layer,.rc-layer-shade{transition:none}.rc-splash img{animation:none}}';
  /* a game opens on its own colour, art and name (like an app's splash), until its page is drawn */
  var SPLASH = { ekah: ['EKAH', '#8A1426', '#560A16'], chess: ['Chess', '#24307E', '#141B4E'], sudoku: ['Sudoku', '#5A2596', '#35115E'], words: ['Word Puzzle', '#9A5214', '#5E300A'] };
  var splashFor = function (href) {
    var g = (String(href).match(/\/(ekah|chess|sudoku|words)\//) || [])[1], c = g && SPLASH[g];
    if (!c) return null;
    var d = document.createElement('div'); d.className = 'rc-splash'; d.setAttribute('aria-hidden', 'true');
    d.style.background = 'radial-gradient(120% 80% at 50% 35%,' + c[1] + ',' + c[2] + ')';
    d.innerHTML = '<img src="/art/' + g + '.svg" alt="" decoding="async"><b></b>';
    d.querySelector('b').textContent = c[0];
    return d;
  };
  (document.head || root).appendChild(layerCss);
  function openLayer(href) {
    if (layer) { layer.frame.src = href; return; }
    var shade = document.createElement('div'); shade.className = 'rc-layer-shade';
    var wrap = document.createElement('div'); wrap.className = 'rc-layer';
    var f = document.createElement('iframe'); f.title = 'Game'; f.setAttribute('allow', 'autoplay; clipboard-write; web-share; fullscreen');
    f.src = href;
    var sp = splashFor(href);
    wrap.appendChild(f); if (sp) wrap.appendChild(sp); document.body.appendChild(shade); document.body.appendChild(wrap);
    var unsplash = function () { if (!sp) return; var x = sp; sp = null; setTimeout(function () { x.classList.add('out'); setTimeout(function () { x.remove(); }, 260); }, 120); };
    setTimeout(unsplash, 6000);                        // never stays on screen, even if the page is slow
    root.classList.add('rc-layer-open');
    layer = { wrap: wrap, shade: shade, frame: f };
    f.addEventListener('load', function () {
      try {                                            // the strips behind the system bars take the game page's colour
        var d = f.contentDocument, c = d && getComputedStyle(d.body).backgroundColor;
        if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) wrap.style.backgroundColor = c;
        f.contentWindow.focus();
      } catch (e) { /* not ready */ }
      unsplash();
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('in'); shade.classList.add('in'); }); });
    // fully slid in: Home underneath stops drawing (app-shell.css html.rc-under-l), so the game gets the whole phone
    layer.under = setTimeout(function () { if (layer && layer.wrap === wrap) root.classList.add('rc-under-l'); }, 320);
  }
  function closeLayer(next) {
    if (!layer) return;
    var l = layer; layer = null;
    clearTimeout(l.under); root.classList.remove('rc-under-l');   // Home draws again before the slide away
    try { if (l.frame.contentWindow && l.frame.contentWindow.rcLayerCleanup) l.frame.contentWindow.rcLayerCleanup(); } catch (e) { /* gone */ }
    if (next) { window.location.href = '/index.html' + next; return; }   // Home with a request (for example ?buy=)
    l.wrap.classList.remove('in'); l.shade.classList.remove('in');
    setTimeout(function () {
      l.wrap.remove(); l.shade.remove();
      root.classList.remove('rc-layer-open');
      full = null; syncBars(true); lastStyle = ''; barStyle();
      window.dispatchEvent(new CustomEvent('rc:layer-closed'));
    }, 290);
  }
  if (!inLayer && isHome(location.pathname)) window.rcLayer = { open: openLayer, close: closeLayer, isOpen: function () { return !!layer; } };

  /* rcConfirm({title, text, stay, leave}) → Promise<boolean>: the same ivory "Leave this game?" dialog as the main
     app (big gold STAY, smaller red leave button) for EKAH, Chess and Sudoku. true = leave. */
  var openDialog = null;
  window.rcConfirm = function (o) {
    o = o || {};
    return new Promise(function (resolve) {
      if (openDialog) openDialog(false);
      var scrim = document.createElement('div');
      scrim.setAttribute('role', 'presentation');
      scrim.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(5,12,9,.74);font-family:"Baloo 2",system-ui,sans-serif';
      scrim.innerHTML =
        '<div role="alertdialog" aria-modal="true" aria-labelledby="rc-dlg-t" aria-describedby="rc-dlg-p" style="position:relative;width:min(100%,350px);margin-top:28px;padding:44px 20px 20px;border-radius:28px;text-align:center;color:#3A1F0A;background:linear-gradient(180deg,#FFFBF2,#F6E9CF);border:4px solid #E9C46A;box-shadow:0 10px 0 #6E4E12,0 30px 60px rgba(0,0,0,.6)">' +
          '<span aria-hidden="true" style="position:absolute;left:50%;top:-34px;transform:translateX(-50%);display:flex;width:64px;height:64px;border-radius:32px;align-items:center;justify-content:center;color:#fff;background:radial-gradient(circle at 35% 30%,#FF8A7A,#B3261E 60%,#6E120D);border:4px solid #FFFBF2;box-shadow:0 6px 0 #6E120D"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/></svg></span>' +
          '<h2 id="rc-dlg-t" style="margin:0;font:700 25px/1.2 Cinzel,Georgia,serif;color:#5A1A0E"></h2>' +
          '<p id="rc-dlg-p" style="margin:8px 0 0;font-size:16px;font-weight:600;line-height:1.38;color:#5B4632"></p>' +
          '<div style="display:flex;flex-direction:column;gap:12px;margin-top:18px">' +
            '<button type="button" data-v="0" style="height:58px;border:0;border-radius:24px;font:800 21px/1 &quot;Baloo 2&quot;,system-ui,sans-serif;letter-spacing:.06em;color:#2A1605;background:linear-gradient(180deg,#FFE29A,#F5C542 55%,#D9A72C);box-shadow:0 5px 0 #B8862B,inset 0 3px 0 rgba(255,255,255,.3)"></button>' +
            '<button type="button" data-v="1" style="height:48px;border:0;border-radius:20px;font:800 17px/1 &quot;Baloo 2&quot;,system-ui,sans-serif;color:#fff;background:linear-gradient(180deg,#E25A4C,#C0392B 60%,#A12A1E);box-shadow:0 5px 0 #7A1A10,inset 0 3px 0 rgba(255,255,255,.25)"></button>' +
          '</div></div>';
      scrim.querySelector('h2').textContent = o.title || 'Leave this game?';
      scrim.querySelector('p').textContent = o.text || '';
      var stay = scrim.querySelector('[data-v="0"]'), leave = scrim.querySelector('[data-v="1"]');
      stay.textContent = o.stay || 'STAY & PLAY';
      leave.textContent = o.leave || 'Leave game';
      var done = function (v) {
        if (openDialog !== done) return;
        openDialog = null;
        scrim.remove();
        resolve(v);
      };
      openDialog = done;
      stay.addEventListener('click', function () { done(false); });
      leave.addEventListener('click', function () { done(true); });
      scrim.addEventListener('click', function (e) { if (e.target === scrim) done(false); });
      document.body.appendChild(scrim);
      stay.focus();
    });
  };

  /* The Android back button.
     - Simple pages (Privacy, Terms, account deletion) mark <body data-app-back="page">: back a page, or home.
     - EKAH, Chess and Sudoku (pages with a #game screen): an open dialog closes first; a page may handle back itself
       with window.rcAppBack() (return true when handled); during a game it asks "Leave this game?" and then calls
       window.rcLeaveGame() if the page has one, otherwise goes back. Elsewhere it goes back a page or home.
     - The main app (Home, Ludo, Snakes, Spades) handles the back button in React (src/lib/native.ts). */
  document.addEventListener('DOMContentLoaded', function () {
    if (!A || !document.body) return;
    if (document.body.getAttribute('data-app-back') === 'page') { listen(A, 'backButton', goBack); return; }
    if (!document.getElementById('game')) { if (inLayer) listen(A, 'backButton', function () { if (openDialog) openDialog(false); else if (typeof window.rcAppBack === 'function' && window.rcAppBack()) return; else goBack(); }); return; }
    listen(A, 'backButton', function () {
      if (openDialog) { openDialog(false); return; }
      var sheets = window.rcAppBackSheets || [];                    // an open lobby sheet closes first (app-skin.js)
      for (var i = 0; i < sheets.length; i++) if (sheets[i]()) return;
      if (typeof window.rcAppBack === 'function' && window.rcAppBack()) return;
      if (inGame()) {
        window.rcConfirm({ title: 'Leave this game?', text: 'Games against the computer are saved, so you can continue later.' }).then(function (ok) {
          if (!ok) return;
          if (typeof window.rcLeaveGame === 'function') window.rcLeaveGame(); else goBack();
        });
        return;
      }
      goBack();
    });
  });

  /* Crash reports (Firebase Crashlytics): only in app builds made with a Firebase project (the workflow adds the
     plugin when the GOOGLE_SERVICES_JSON secret exists). App crashes are caught natively; this also sends
     JavaScript errors from the games, with the page and line, so we can fix them. No names, coins or game data
     are sent. At most 20 reports per page load. */
  /* Without Firebase, the same reports go to our own database (supabase/migrations/20261202_app_errors.sql):
     only the message, the page and the line. At most 5 per page load, each message once. */
  var FC = C.Plugins && C.Plugins.FirebaseCrashlytics;
  var hasFC = !!(FC && typeof C.isPluginAvailable === 'function' && C.isPluginAvailable('FirebaseCrashlytics'));
  var sent = 0, seen = {};
  var report = function (msg) {
    msg = String(msg).slice(0, 600);
    if (sent >= (hasFC ? 20 : 5) || seen[msg]) return;
    sent++; seen[msg] = 1;
    if (hasFC) { try { FC.recordException({ message: msg }).catch(function () {}); } catch (e) { /* plugin off */ } return; }
    var url = String(window.RC_SUPABASE_URL || ''), key = String(window.RC_SUPABASE_KEY || '');
    if (!/^https:\/\//.test(url) || !key || /ResizeObserver loop|Script error\.?$/.test(msg)) return;
    try {
      fetch(url + '/rest/v1/rpc/report_app_error', { method: 'POST', keepalive: true,
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_message: msg, p_page: location.pathname, p_version: String(window.RC_APP_VERSION || '') || null }) })
        .catch(function () {});
    } catch (e) { /* offline */ }
  };
  {
    window.addEventListener('error', function (e) {
      var where = (e.filename || location.pathname).replace(location.origin, '') + ':' + (e.lineno || 0);
      report((e.message || 'Error') + ' @ ' + where);
    });
    window.addEventListener('unhandledrejection', function (e) {
      var r = e.reason;
      report('Unhandled: ' + (r && r.message ? r.message : String(r)) + ' @ ' + location.pathname);
    });
  }
})();

/* Recorded game sounds (rc-sfx.js: dice, pieces, cards, coins, clicks), on every page. */
(function () {
  if (window.rcSfx || document.querySelector('script[src="/rc-sfx.js"]')) return;
  var s = document.createElement('script'); s.src = '/rc-sfx.js'; s.async = true;
  (document.head || document.documentElement).appendChild(s);
})();
/* Celebration moments for wins and milestones (rc-moments.js), on every page. */
(function () {
  if (window.rcMoment || document.querySelector('script[src="/rc-moments.js"]')) return;
  var m = document.createElement('script'); m.src = '/rc-moments.js'; m.async = true;
  (document.head || document.documentElement).appendChild(m);
})();
/* A soft click when a button is pressed in menus, lobbies and sheets (Settings › Sound turns it off). Game tables
   (EKAH, Chess and Sudoku #game, Word Puzzle #level, Ludo and Snakes) and buttons marked data-nosfx stay quiet. */
(function () {
  if (window.rcTapSfx) return; window.rcTapSfx = true;
  document.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    var b = e.target && e.target.closest ? e.target.closest('button,[role="button"],a.btn,.btn') : null;
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('[data-nosfx], #game, #level, .ld-screen, .sl-screen')) return;   // game tables use only their own sounds
    try { if (window.rcSfx) window.rcSfx.ui('tap', { vol: 0.55 }); } catch (x) { /* none */ }
  }, { passive: true, capture: true });
})();
/* Lobbies fill the screen (app view, every game): on a tall phone the lobby's content used to stop part-way down and
   leave an empty band above the docked Play button. rcFill measures the free space between the last row and the Play
   button and shares it out, in this order and each with a limit: taller mode and Look tiles, a taller banner, then a
   little more space between the rows. A short phone has no free space, so it keeps its compact layout exactly.
   It re-measures when the screen size changes or the lobby's content changes (another mode shows other rows).
   o = { col: the column whose children are the rows, dock: the Play button, hero: the banner (optional),
         grow: tiles that may grow taller (optional), skip: rows that never get extra space (optional) } */
(function () {
  if (!window.rcAppView) return;
  var LIM = { tile: 26, hero: 72, gap: 22 }, KEEP = 14;
  var big = function () { return Math.max(1, Math.min(1.6, innerHeight / 820)); };   // tablets may grow a little more   // KEEP: breathing space left above the Play button
  var imp = function (el, prop, v) { if (v == null) el.style.removeProperty(prop); else el.style.setProperty(prop, v, 'important'); };
  var shown = function (el) { return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  window.rcFill = function (o) {
    if (!o || !o.col) return function () {};
    var col = o.col, raf = 0, dead = false, touched = [];
    var dock = function () { var d = typeof o.dock === 'function' ? o.dock() : o.dock; return shown(d) ? d : null; };
    var rows = function () {
      return Array.prototype.filter.call(col.children, function (c) {
        if (!shown(c) || c === o.hero) return false;
        var p = getComputedStyle(c).position;
        if (p === 'absolute' || p === 'fixed') return false;
        return !(/\bas-dock(pad|bg|btn)\b/.test(c.className) || (o.skip && c.matches(o.skip)));
      });
    };
    /* where a row's content ends; a row that holds the docked Play button counts only what is around the button */
    var endOf = function (el, d) {
      if (!d || !el.contains(d)) {
        var p = getComputedStyle(el).position;
        return p === 'fixed' || !shown(el) ? 0 : el.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(el).marginBottom) || 0);
      }
      if (el === d) return 0;
      var m = 0; Array.prototype.forEach.call(el.children, function (k) { m = Math.max(m, endOf(k, d)); }); return m;
    };
    var reset = function () { touched.splice(0).forEach(function (t) { imp(t[0], t[1], null); }); };
    var set = function (el, prop, v) { imp(el, prop, v); touched.push([el, prop]); };
    var scroller = function () {
      var sc = col; while (sc && sc !== document.body && sc !== document.documentElement && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      return sc && sc !== document.body && sc !== document.documentElement ? sc : document.scrollingElement;
    };
    var over = function (sc) { return Math.max(0, sc.scrollHeight - sc.clientHeight); };
    var apply = function (cut) {
      var d = dock(), rs = rows(); if (!d || !rs.length) return;
      // the spacer under the rows only has to lift the last row clear of the docked button, not a full 84px + inset
      var sc = scroller(), pad = sc.querySelector && sc.querySelector('.as-dockpad');
      if (pad && shown(pad)) {
        // height that, scrolled to the end, leaves the last row KEEP px above the button
        var ch = sc === document.scrollingElement ? innerHeight : sc.clientHeight;
        var need = Math.ceil(ch - sc.scrollHeight + sc.scrollTop + pad.getBoundingClientRect().bottom - d.getBoundingClientRect().top + KEEP);
        if (need >= 0 && need < pad.offsetHeight) set(pad, 'height', need + 'px');
      }
      var bottom = 0; rs.forEach(function (r) { bottom = Math.max(bottom, endOf(r, d)); });
      var free = d.getBoundingClientRect().top - KEEP - bottom - cut;
      if (free < 10) return;
      // 1 · taller tiles: one share per row of tiles
      var tiles = o.grow ? Array.prototype.filter.call(col.querySelectorAll(o.grow), shown) : [];
      var lines = {}; tiles.forEach(function (t) { lines[Math.round(t.getBoundingClientRect().top)] = 1; });
      var nl = Object.keys(lines).length;
      if (nl) {
        var a = Math.min(LIM.tile * big(), Math.floor(free * 0.4 / nl));
        if (a > 2) {
          var hs = tiles.map(function (t) { return t.getBoundingClientRect().height; });   // all first: a taller tile stretches its row-mates
          tiles.forEach(function (t, i) { set(t, 'min-height', (hs[i] + a) + 'px'); }); free -= a * nl;
        }
      }
      // 2 · a taller banner
      if (o.hero && shown(o.hero) && free > 10) {
        var h = Math.min(LIM.hero * big(), Math.floor(free * 0.45));
        set(o.hero, 'height', (o.hero.getBoundingClientRect().height + h) + 'px'); free -= h;
      }
      // 3 · the rest as a little more space between the rows
      if (free > 6 && rs.length > 1) {
        var g = Math.min(LIM.gap * big(), Math.floor(free / rs.length));
        rs.slice(1).forEach(function (r) { set(r, 'margin-top', (parseFloat(getComputedStyle(r).marginTop) + g) + 'px'); });
      }
    };
    var run = function () {
      raf = 0; if (dead) return;
      reset();
      var sc = scroller(), was = over(sc);
      apply(0);
      // never make a lobby scroll that did not scroll before (pages that keep room under the rows for the docked bar)
      var extra = over(sc) - was;
      if (extra > 0) { reset(); apply(extra + 2); }
    };
    var later = function () { if (!raf && !dead) raf = requestAnimationFrame(run); };
    var mo = new MutationObserver(function (ms) {
      // only real content changes (a mode switch shows other rows), not our own style changes
      for (var i = 0; i < ms.length; i++) if (ms[i].type === 'childList' || ms[i].attributeName !== 'style') { later(); return; }
    });
    mo.observe(col, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-checked', 'aria-selected', 'aria-pressed'] });
    window.addEventListener('resize', later);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
    later(); setTimeout(later, 400);
    return function () { dead = true; mo.disconnect(); window.removeEventListener('resize', later); if (raf) cancelAnimationFrame(raf); reset(); };
  };
})();
