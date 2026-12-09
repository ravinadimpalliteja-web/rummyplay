/* Royal Club rewards inside the games (Android app only; loaded by app-mode.js on every page).
   - rcCelebrate(game, result): after a win, a card with the coins and XP it gave, the level bar and today's missions,
     with confetti; after any other finished game, a short "+10 coins · +20 XP" line at the top.
   - rcLooks: which coin looks this player owns, and a way to buy one (the app's home page does the buying).
   Reads localStorage rc-wallet-mirror (written by src/economy/wallet.ts) and rc-game-events (games not yet collected:
   the home page adds them to the wallet). Nothing here changes the wallet. */
(function () {
  'use strict';
  var read = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  var mirror = function () { return read('rc-wallet-mirror', null); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var dayKey = function (t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var xpFor = function (l) { return 50 * l * (l - 1); };
  var levelOf = function (xp) { var l = 1; while (xpFor(l + 1) <= xp) l++; return l; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var calm = function () { var p = null; try { p = localStorage.getItem('rc-reduce-motion'); } catch (e) { /* none */ } return p === 'on' || (p !== 'off' && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
  /* the Ambaro coin (the same image as the app's: public/brand/coin.webp, src/ui/Coin.tsx) */
  var coinSvg = '<img src="/brand/coin.webp" width="22" height="22" alt="" aria-hidden="true" draggable="false" style="display:block">';

  /** What one finished game gave, worked out like src/economy/rules.ts applyGames: the wallet so far plus the games
      waiting to be collected (this one is the last of them). */
  function tally(m, game, result) {
    var now = Date.now(), today = dayKey(now);
    var t = m.today && m.today.day === today ? m.today : { played: {}, wins: {}, total: 0, totalWins: 0, rewarded: 0, claimed: [] };
    var d = { played: Object.assign({}, t.played), wins: Object.assign({}, t.wins), total: t.total, totalWins: t.totalWins, rewarded: t.rewarded };
    var xp = m.xp, before = null, coins = 0, gotXp = 0;
    var events = read('rc-game-events', []); if (!Array.isArray(events)) events = [];
    var last = -1;
    for (var i = events.length - 1; i >= 0; i--) if (events[i] && events[i].g === game && events[i].r === result && events[i].at > (m.at || 0)) { last = i; break; }
    events.forEach(function (e, i) {
      var pay = e && m.pay[e.r]; if (!pay || e.at <= (m.at || 0)) return;
      if (i === last) before = { d: JSON.parse(JSON.stringify(d)), xp: xp };
      var win = e.r === 'win' || e.r === 'daily', c = 0;
      if (dayKey(e.at) === today) {
        d.played[e.g] = (d.played[e.g] || 0) + 1; d.total++;
        if (win) { d.wins[e.g] = (d.wins[e.g] || 0) + 1; d.totalWins++; }
        if (d.rewarded < m.cap) { d.rewarded++; c = pay.coins; }
      } else c = pay.coins;
      xp += pay.xp;
      if (i === last) { coins = c; gotXp = pay.xp; }
    });
    if (!before) return null;
    var count = function (dl, track) {
      var p = track.split(':');
      return p[0] === 'total' ? dl.total : p[0] === 'wins' ? dl.totalWins : p[0] === 'played' ? (dl.played[p[1]] || 0) : (dl.wins[p[1]] || 0);
    };
    var missions = (m.missions || []).map(function (x) {
      var a = Math.min(x.goal, count(before.d, x.track)), b = Math.min(x.goal, count(d, x.track));
      return { text: x.text, goal: x.goal, now: b, done: b >= x.goal, fresh: b >= x.goal && a < x.goal, claimed: (t.claimed || []).indexOf(x.id) >= 0 };
    });
    return { coins: coins, xp: gotXp, xpFrom: before.xp, xpTo: xp, capped: !coins && m.pay[result] && m.pay[result].coins > 0, missions: missions, missionCoins: m.missionCoins || 50 };
  }

  var css = '.rcw-cel{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(3,14,10,.62);font-family:"Baloo 2",system-ui,sans-serif;animation:rcw-in .25s ease-out}'
    + '.rcw-card{position:relative;width:min(100%,360px);padding:22px 18px 16px;border-radius:26px;background:linear-gradient(180deg,#14543F,#0A3527);border:2px solid #E9C46A;box-shadow:0 20px 50px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.15);color:#FFF8EA;text-align:center;animation:rcw-pop .45s cubic-bezier(.2,1.4,.4,1)}'
    + '.rcw-card h2{margin:0;font:700 30px/1.1 "Cinzel",Georgia,serif;color:#FFE29A;text-shadow:0 3px 0 rgba(0,0,0,.35)}'
    + '.rcw-sub{margin:4px 0 14px;font-size:14px;color:rgba(255,248,234,.75)}'
    + '.rcw-gets{display:flex;justify-content:center;gap:10px;margin-bottom:14px}'
    + '.rcw-get{display:flex;align-items:center;gap:6px;padding:8px 14px;border-radius:16px;background:rgba(0,0,0,.28);border:1.5px solid rgba(233,196,106,.45);font-size:22px;font-weight:800;color:#FFE29A;animation:rcw-pop .5s .15s both cubic-bezier(.2,1.4,.4,1)}'
    + '.rcw-get small{font-size:13px;font-weight:700;color:rgba(255,248,234,.8)}'
    + '.rcw-lv{margin:0 2px 14px;text-align:left}.rcw-lv-top{display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:rgba(255,248,234,.85);margin-bottom:5px}'
    + '.rcw-lv-top b{color:#FFE29A}.rcw-bar{height:12px;border-radius:8px;background:rgba(0,0,0,.35);overflow:hidden;border:1px solid rgba(233,196,106,.3)}'
    + '.rcw-bar i{display:block;height:100%;width:var(--a);border-radius:8px;background:linear-gradient(90deg,#F2B33D,#FFE29A);transition:width 1.1s .35s cubic-bezier(.3,.9,.3,1)}'
    + '.rcw-up{margin:6px 0 0;font-weight:800;color:#FFB766;font-size:15px}'
    + '.rcw-ms{display:grid;gap:6px;margin:0 0 16px;padding:0;list-style:none;text-align:left}'
    + '.rcw-ms li{display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:14px;background:rgba(0,0,0,.22);font-size:14px;line-height:1.2}'
    + '.rcw-ms li.fresh{background:rgba(233,196,106,.2);box-shadow:inset 0 0 0 1.5px #E9C46A;animation:rcw-glow 1.4s .6s 2}'
    + '.rcw-ms .ck{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;border:1.5px solid rgba(233,196,106,.5);font-size:13px;font-weight:800;color:#FFE29A}'
    + '.rcw-ms li.done .ck{background:#2FA36B;border-color:#2FA36B;color:#fff}'
    + '.rcw-ms .tx{flex:1;min-width:0}.rcw-ms small{display:block;color:#FFB766;font-weight:700;font-size:12px}'
    + '.rcw-ms .n{flex:none;font-weight:800;color:rgba(255,248,234,.75);font-size:13px}'
    + '.rcw-kick{margin:0 0 6px;text-align:left;font-size:11px;font-weight:800;letter-spacing:.14em;color:#E9C46A}'
    + '.rcw-go{width:100%;height:54px;border:0;border-radius:27px;font:800 21px "Baloo 2",sans-serif;letter-spacing:.04em;color:#2A1605;background:linear-gradient(180deg,#FFB766,#F28C28 55%,#D9711A);box-shadow:0 5px 0 #B85D0B;cursor:pointer}'
    + '.rcw-go:active{transform:translateY(4px);box-shadow:0 1px 0 #B85D0B}'
    + '.rcw-conf{position:fixed;inset:0;pointer-events:none;overflow:hidden}'
    + '.rcw-conf i{position:absolute;top:-20px;width:9px;height:14px;border-radius:2px;animation:rcw-fall var(--t) linear var(--d) forwards}'
    + '.rcw-toast{position:fixed;left:50%;top:max(12px,var(--safe-area-inset-top,env(safe-area-inset-top)));z-index:2147483000;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:8px 16px;border-radius:22px;background:rgba(10,53,39,.95);border:1.5px solid #E9C46A;color:#FFE29A;font:800 16px "Baloo 2",system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);white-space:nowrap;animation:rcw-drop 3.4s ease forwards;pointer-events:none}'
    + '.rcw-toast small{font-weight:700;color:#FFF8EA}'
    + '@keyframes rcw-in{from{opacity:0}}@keyframes rcw-pop{from{transform:scale(.6);opacity:0}}'
    + '@keyframes rcw-fall{to{transform:translate3d(var(--x),110vh,0) rotate(var(--r))}}'
    + '@keyframes rcw-glow{50%{box-shadow:inset 0 0 0 1.5px #E9C46A,0 0 18px rgba(255,214,120,.6)}}'
    + '@keyframes rcw-drop{0%{opacity:0;transform:translate(-50%,-20px)}10%,82%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-12px)}}'
    + '@media (prefers-reduced-motion:reduce){.rcw-cel,.rcw-card,.rcw-get,.rcw-ms li.fresh{animation:none}.rcw-bar i{transition:none}}';
  var styled = false;
  var style = function () { if (styled) return; styled = true; var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); };

  function confetti(host) {
    if (calm()) return;
    var box = document.createElement('div'); box.className = 'rcw-conf'; box.setAttribute('aria-hidden', 'true');
    var cols = ['#FFE29A', '#F28C28', '#2FA36B', '#E25A4A', '#4AA3E2', '#FFFFFF'], h = '';
    for (var i = 0; i < 46; i++) h += '<i style="left:' + (Math.random() * 100) + '%;background:' + cols[i % cols.length] + ';--x:' + (Math.random() * 160 - 80) + 'px;--r:' + (Math.random() * 900 - 450) + 'deg;--t:' + (1.8 + Math.random() * 1.6).toFixed(2) + 's;--d:' + (Math.random() * .5).toFixed(2) + 's"></i>';
    box.innerHTML = h; host.insertBefore(box, host.firstChild);   // behind the card, gone with it
    setTimeout(function () { box.remove(); }, 4200);
  }

  var TITLE = { daily: 'Daily solved!', sudoku: 'Solved!', words: 'Level cleared!' };
  var open = null;
  function card(game, result, r) {
    style(); if (open) open.remove();
    var lvA = levelOf(r.xpFrom), lvB = levelOf(r.xpTo);
    var span = function (xp, l) { return Math.max(0, Math.min(100, (xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l)) * 100)); };
    var ms = r.missions.map(function (x) {
      return '<li class="' + (x.done ? 'done ' : '') + (x.fresh ? 'fresh' : '') + '"><span class="ck">' + (x.done ? '✓' : '') + '</span><span class="tx">' + esc(x.text)
        + (x.fresh && !x.claimed ? '<small>Done! +' + r.missionCoins + ' coins waiting on Home</small>' : '') + '</span><span class="n">' + x.now + '/' + x.goal + '</span></li>';
    }).join('');
    var el = document.createElement('div'); el.className = 'rcw-cel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'You won');
    el.innerHTML = '<div class="rcw-card"><h2>' + (TITLE[result] || TITLE[game] || 'You won!') + '</h2><p class="rcw-sub">' + (r.capped ? 'Today\'s coin limit is reached: XP still counts.' : 'Here is what you earned') + '</p>'
      + '<div class="rcw-gets">' + (r.coins ? '<span class="rcw-get">' + coinSvg + '+' + r.coins + '</span>' : '') + '<span class="rcw-get">+' + r.xp + ' <small>XP</small></span></div>'
      + '<div class="rcw-lv"><div class="rcw-lv-top"><span>Level <b>' + lvB + '</b></span><span>' + (xpFor(lvB + 1) - r.xpTo) + ' XP to level ' + (lvB + 1) + '</span></div>'
      + '<div class="rcw-bar"><i style="--a:' + (lvB > lvA ? 0 : span(r.xpFrom, lvA)) + '%"></i></div>' + (lvB > lvA ? '<p class="rcw-up">' + (window.rcIcon ? window.rcIcon('star', 18) : '') + ' Level up! You reached level ' + lvB + '</p>' : '') + '</div>'
      + (ms ? '<p class="rcw-kick">TODAY\'S MISSIONS</p><ul class="rcw-ms">' + ms + '</ul>' : '')
      + '<button type="button" class="rcw-go">CONTINUE</button></div>';
    document.body.appendChild(el); open = el;
    var bar = el.querySelector('.rcw-bar i');
    requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.setProperty('--a', span(r.xpTo, lvB) + '%'); }); });
    var close = function () { el.remove(); if (open === el) open = null; window.rcAppBackSheets = (window.rcAppBackSheets || []).filter(function (f) { return f !== close; }); };
    el.querySelector('.rcw-go').addEventListener('click', close);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    (window.rcAppBackSheets = window.rcAppBackSheets || []).push(close);   // Android back closes it first
    el.querySelector('.rcw-go').focus({ preventScroll: true });
    confetti(el);
    try { navigator.vibrate && navigator.vibrate([30, 60, 30]); } catch (e) { /* none */ }
  }
  function toast(r) {
    style();
    var fresh = r.missions.filter(function (x) { return x.fresh; }).length;
    var el = document.createElement('div'); el.className = 'rcw-toast'; el.setAttribute('role', 'status');
    el.innerHTML = (r.coins ? coinSvg + '+' + r.coins + ' <small>·</small> ' : '') + '+' + r.xp + ' XP' + (fresh ? ' <small>· Mission done!</small>' : '');
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 3500);
  }

  /** Called by rcReport (app-mode.js) and reportGame (src/lib/report.ts) right after a game's result is saved. */
  window.rcCelebrate = function (game, result) {
    if (!document.documentElement.classList.contains('rc-app')) return;
    var m = mirror(); if (!m || !m.pay || !m.pay[result]) return;
    var r = tally(m, String(game), String(result)); if (!r) return;
    var big = (result === 'win' || result === 'daily') && game !== 'words';   // Word Puzzle has its own level-cleared screen
    // A game's own celebration (Ludo and Snakes: the Ambari procession, diyas, petals) sets window.rcCelebrateAfter to
    // when it ends; the card waits for it rather than covering the elephant.
    var show = function () {
      var hold = (window.rcCelebrateAfter || 0) - Date.now();
      if (hold > 0) { setTimeout(show, hold + 350); return; }
      if (big) card(game, result, r); else toast(r);
    };
    setTimeout(show, big ? 1500 : 600);
  };

  /* ---------- looks bought with coins ---------- */
  window.rcLooks = {
    /** The shop look, or null when this look is free (or on the website, where every look is free). */
    item: function (id) {
      if (!document.documentElement.classList.contains('rc-app')) return null;
      var m = mirror(); if (!m || !m.shop) return null;
      for (var i = 0; i < m.shop.length; i++) if (m.shop[i].id === id) return m.shop[i];
      return null;
    },
    owned: function (id) {
      var it = this.item(id); if (!it) return true;
      var m = mirror(); if (m.owned && m.owned.indexOf(id) >= 0) return true;
      return read('rc-looks-kept', []).indexOf(id) >= 0;
    },
    coins: function () { var m = mirror(); return m ? m.coins : 0; },
    /** A look this phone was already using before it cost coins stays (players don't lose what they picked). */
    keep: function (id) { if (this.owned(id)) return; var k = read('rc-looks-kept', []); k.push(id); try { localStorage.setItem('rc-looks-kept', JSON.stringify(k)); } catch (e) { /* none */ } },
    /** Ask to unlock a look; yes opens the app's home page, which takes the coins and comes straight back here. */
    ask: function (id, label) {
      var it = this.item(id); if (!it) return;
      style();
      var have = this.coins(), short = it.price - have;
      var el = document.createElement('div'); el.className = 'rcw-cel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<div class="rcw-card"><h2 style="font-size:24px">' + (window.rcIcon ? window.rcIcon('lock', 24) : '') + ' ' + esc(label || it.name) + '</h2><p class="rcw-sub">Unlock it for good with coins from playing, missions and the daily gift.</p>'
        + '<div class="rcw-gets"><span class="rcw-get">' + coinSvg + it.price.toLocaleString('en-IN') + '</span></div>'
        + '<p class="rcw-sub">You have ' + have.toLocaleString('en-IN') + ' coins' + (short > 0 ? ': ' + short.toLocaleString('en-IN') + ' more to go.' : '.') + '</p>'
        + (short > 0 ? '<button type="button" class="rcw-go" data-x>OK</button>' : '<button type="button" class="rcw-go" data-buy>UNLOCK</button><button type="button" data-x style="margin-top:10px;background:none;border:0;color:#FFF8EA;font:700 15px inherit;font-family:inherit;cursor:pointer">Not now</button>')
        + '</div>';
      document.body.appendChild(el);
      var close = function () { el.remove(); window.rcAppBackSheets = (window.rcAppBackSheets || []).filter(function (f) { return f !== close; }); };
      (window.rcAppBackSheets = window.rcAppBackSheets || []).push(close);
      el.addEventListener('click', function (e) {
        if (e.target === el || e.target.closest('[data-x]')) { close(); return; }
        if (e.target.closest('[data-buy]')) {
          try { localStorage.setItem('rc-look-pending', id); } catch (er) { /* none */ }
          var back = location.pathname + location.search;
          var go = '/?buy=' + encodeURIComponent(id) + '&back=' + encodeURIComponent(back);
          if (window.rcNavigate) window.rcNavigate(go); else location.href = go;
        }
      });
    },
    /** After coming back from buying: the look that was bought here (once), or null. */
    takeBought: function (prefix) {
      var id = null; try { id = localStorage.getItem('rc-look-pending'); } catch (e) { /* none */ }
      if (!id || id.indexOf(prefix) !== 0) return null;
      try { localStorage.removeItem('rc-look-pending'); } catch (e) { /* none */ }
      return this.owned(id) ? id : null;
    },
  };
})();
