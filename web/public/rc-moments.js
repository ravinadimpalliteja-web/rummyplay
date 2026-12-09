/* Ambaro celebration moments: a short full-screen moment for a win or a milestone, before the coins card.
   One file for every page (loaded by app-mode.js).

     rcMoment(kind, opts) -> how long it plays, in ms
       chess   { banner }            the losing king falls, a gold crown drops onto your king
       ekah    { banner }            your cards burst into a fan of the four elements, EKAH! stamps across
       sudoku  { time, banner }      a gold wave runs across the grid, then your time
       words   { word, stars, banner } the letters flip to gold one by one, then the stars pop in
       level   { level, banner }     the XP ring fills and the new level number springs up
       streak  { days, banner }      the flame grows as the days light up one by one
       badge   { icon, banner }      the enamel badge spins in
   Tap anywhere to skip. The coins card (rc-rewards.js) waits for it (window.rcCelebrateAfter).
   Ludo and Snakes & Ladders keep their own celebrations. */
(function () {
  'use strict';
  if (window.rcMoment) return;
  var CSS = [
    '.rcm{position:fixed;inset:0;z-index:2147482600;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse at 50% 42%,rgba(20,90,66,.94),rgba(4,24,17,.97) 70%);animation:rcm-in .25s ease-out;font-family:"Baloo 2",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}',
    '.rcm.out{animation:rcm-out .3s ease-in forwards}',
    '@keyframes rcm-in{from{opacity:0}}@keyframes rcm-out{to{opacity:0}}',
    '.rcm-rays{position:absolute;inset:-40%;background:repeating-conic-gradient(rgba(255,226,154,.14) 0 8deg,transparent 8deg 20deg);animation:rcm-rays 3s ease-out forwards}',
    '@keyframes rcm-rays{0%{opacity:0;transform:rotate(0) scale(.6)}30%{opacity:1}100%{opacity:.8;transform:rotate(40deg) scale(1)}}',
    '.rcm-stage{position:relative;display:grid;place-items:center;width:280px;height:280px}',
    '.rcm-banner{position:absolute;left:50%;bottom:calc(14% + var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)));transform:translateX(-50%) scale(.6);opacity:0;padding:8px 22px;border-radius:999px;font:900 20px "Cinzel",Georgia,serif;letter-spacing:.08em;color:#2A1605;background:linear-gradient(180deg,#FFE29A,#E9C46A);width:max-content;max-width:min(92vw,420px);text-align:center;line-height:1.25;box-shadow:0 10px 24px rgba(0,0,0,.45);animation:rcm-ban .5s cubic-bezier(.3,1.5,.5,1) forwards;animation-delay:var(--d,1.6s)}',
    '@keyframes rcm-ban{to{opacity:1;transform:translateX(-50%) scale(1)}}',
    /* chess */
    '.rcm-k{position:absolute;font-size:120px;line-height:1;text-shadow:0 8px 20px rgba(0,0,0,.5)}',
    '.rcm-k.lose{color:#7a1f2b;left:24px;top:70px;font-size:80px;animation:rcm-topple 1s ease-in .3s forwards}',
    '.rcm-k.win{color:#E9C46A;top:92px}',
    '@keyframes rcm-topple{to{transform:rotate(85deg) translate(30px,10px);opacity:.35}}',
    '.rcm-crown{position:absolute;top:22px;font-size:76px;opacity:0;filter:drop-shadow(0 6px 10px rgba(0,0,0,.5));animation:rcm-crown 1s cubic-bezier(.3,1.4,.5,1) 1s forwards}',
    '@keyframes rcm-crown{0%{opacity:0;transform:translateY(-140px) scale(.6)}100%{opacity:1;transform:translateY(0) scale(1)}}',
    /* ekah */
    '.rcm-fan{position:relative;width:240px;height:180px}',
    '.rcm-fan i{position:absolute;left:94px;top:40px;width:62px;height:92px;border-radius:11px;border:3px solid #fff;display:grid;place-items:center;color:#fff;font:900 28px "Baloo 2",sans-serif;font-style:normal;box-shadow:0 8px 16px rgba(0,0,0,.4);transform-origin:50% 120%;animation:rcm-fan .9s cubic-bezier(.2,1.3,.4,1) forwards;animation-delay:calc(var(--i)*.08s)}',
    '@keyframes rcm-fan{to{transform:rotate(calc((var(--i) - 3) * 22deg)) translateY(-10px)}}',
    '.rcm-stamp{position:absolute;font:900 64px "Cinzel",Georgia,serif;color:#FFE29A;letter-spacing:.06em;text-shadow:0 5px 0 #7a4a10,0 10px 24px rgba(0,0,0,.6);opacity:0;animation:rcm-stamp .45s cubic-bezier(.3,1.6,.5,1) 1s forwards}',
    '@keyframes rcm-stamp{0%{opacity:0;transform:scale(2.4) rotate(-12deg)}100%{opacity:1;transform:scale(1) rotate(-6deg)}}',
    /* sudoku */
    '.rcm-grid{display:grid;grid-template-columns:repeat(6,36px);gap:3px;padding:5px;border-radius:10px;background:#c9a65a;box-shadow:0 10px 26px rgba(0,0,0,.45)}',
    '.rcm-grid i{width:36px;height:36px;display:grid;place-items:center;font:800 18px "Baloo 2",sans-serif;font-style:normal;color:#14251c;background:#fbf3e0;border-radius:4px;animation:rcm-gold .5s ease forwards;animation-delay:calc(var(--k)*.05s)}',
    '@keyframes rcm-gold{50%{transform:scale(1.2);background:#FFE29A}100%{background:linear-gradient(180deg,#FFE29A,#E9C46A);color:#2A1605}}',
    '.rcm-time{position:absolute;top:-20px;font:900 34px "Cinzel",Georgia,serif;color:#FFE29A;opacity:0;animation:rcm-fade .5s ease 1.4s forwards}',
    '@keyframes rcm-fade{to{opacity:1}}',
    /* words */
    '.rcm-tiles{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;max-width:320px}',
    '.rcm-tiles i{width:44px;height:52px;display:grid;place-items:center;font:900 26px "Baloo 2",sans-serif;font-style:normal;color:#14251c;background:#fbf3e0;border-radius:9px;box-shadow:0 4px 0 #b89a5a;animation:rcm-flip .5s ease forwards;animation-delay:calc(var(--i)*.12s)}',
    '@keyframes rcm-flip{0%{transform:rotateX(0)}50%{transform:rotateX(90deg)}100%{transform:rotateX(0);background:linear-gradient(180deg,#FFE29A,#E9C46A);color:#2A1605;box-shadow:0 4px 0 #9a6c1e}}',
    '.rcm-stars{position:absolute;top:30px;display:flex;gap:10px;font-size:40px}',
    '.rcm-stars span{opacity:0;transform:scale(.3);animation:rcm-pop .4s cubic-bezier(.3,1.6,.5,1) forwards;animation-delay:calc(1s + var(--i)*.2s)}',
    '.rcm-stars span.off{filter:grayscale(1) opacity(.35)}',
    '@keyframes rcm-pop{to{opacity:1;transform:scale(1)}}',
    /* level */
    '.rcm-lvl{position:relative;width:150px;height:150px;border-radius:50%;display:grid;place-items:center;animation:rcm-ring 1.2s ease forwards}',
    '.rcm-lvl::before{content:"";position:absolute;inset:12px;border-radius:50%;background:#0B3B2D}',
    '.rcm-lvl b{position:relative;font:900 60px "Cinzel",Georgia,serif;color:#FFE29A;animation:rcm-num .5s cubic-bezier(.3,1.6,.5,1) 1.1s both}',
    '@keyframes rcm-ring{0%{background:conic-gradient(#E9C46A 0 55%,rgba(255,255,255,.1) 55%)}60%,100%{background:conic-gradient(#E9C46A 0 100%,rgba(255,255,255,.1) 100%);box-shadow:0 0 50px rgba(255,226,154,.55)}}',
    '@keyframes rcm-num{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}',
    /* streak */
    '.rcm-flame{font-size:110px;transform-origin:50% 90%;filter:drop-shadow(0 0 24px rgba(242,140,40,.75));animation:rcm-grow 1.2s cubic-bezier(.3,1.5,.5,1) forwards}',
    '@keyframes rcm-grow{0%{transform:scale(.4)}100%{transform:scale(1.15)}}',
    '.rcm-dots{position:absolute;bottom:4px;display:flex;gap:8px}',
    '.rcm-dots i{width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.14);animation:rcm-dot .3s ease forwards;animation-delay:calc(var(--i)*.12s)}',
    '@keyframes rcm-dot{to{background:#F28C28;box-shadow:0 0 10px #F28C28}}',
    /* badge */
    '.rcm-medal{width:130px;height:130px;border-radius:50%;display:grid;place-items:center;font-size:60px;background:radial-gradient(circle at 35% 30%,#3aa77d,#0f5a40 70%);border:6px solid #E9C46A;box-shadow:0 0 0 4px #7a5214,0 14px 30px rgba(0,0,0,.5);animation:rcm-spin 1.2s cubic-bezier(.2,.8,.2,1) forwards}',
    '.rcm-medal svg{width:70px;height:70px}',
    '@keyframes rcm-spin{0%{transform:rotateY(0) scale(.3)}100%{transform:rotateY(720deg) scale(1)}}',
    '@media (prefers-reduced-motion:reduce){.rcm *{animation-duration:.01ms !important;animation-delay:0s !important}}',
  ].join('\n');
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var SUIT = ['#E8641E', '#2F63C4', '#1F9A5C', '#8a4fd0'];
  var art = {
    chess: function () { return '<span class="rcm-k lose">♚</span><span class="rcm-k win">♚</span><span class="rcm-crown">' + (window.rcIcon ? window.rcIcon('crown', 76) : '') + '</span>'; },
    ekah: function () {
      var v = ['7', '4', '9', '2', '+2', '5', 'W'], h = '';
      v.forEach(function (x, i) { h += '<i style="--i:' + i + ';background:' + (i === 6 ? '#222' : SUIT[i % 4]) + '">' + x + '</i>'; });
      return '<div class="rcm-fan">' + h + '</div><span class="rcm-stamp">EKAH!</span>';
    },
    sudoku: function (o) {
      var n = '415362236145361524542631153246624513', h = '';
      for (var k = 0; k < 36; k++) h += '<i style="--k:' + ((k % 6) + Math.floor(k / 6)) + '">' + n[k] + '</i>';
      return (o.time ? '<span class="rcm-time">' + esc(o.time) + '</span>' : '') + '<div class="rcm-grid">' + h + '</div>';
    },
    words: function (o) {
      var w = String(o.word || 'WELL DONE').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 7) || 'WIN', s = Math.max(1, Math.min(3, o.stars || 3)), t = '', st = '';
      for (var i = 0; i < w.length; i++) t += '<i style="--i:' + i + '">' + w[i] + '</i>';
      for (var j = 0; j < 3; j++) st += '<span style="--i:' + j + '"' + (j < s ? '' : ' class="off"') + '>⭐</span>';
      return '<div class="rcm-stars">' + st + '</div><div class="rcm-tiles">' + t + '</div>';
    },
    level: function (o) { return '<div class="rcm-lvl"><b>' + esc(o.level || '') + '</b></div>'; },
    streak: function (o) {
      var n = Math.max(1, Math.min(7, o.days || 7)), d = '';
      for (var i = 0; i < 7; i++) d += i < n ? '<i style="--i:' + i + '"></i>' : '<i style="animation:none"></i>';
      return '<span class="rcm-flame">' + (window.rcIcon ? window.rcIcon('flame', 110) : '') + '</span><div class="rcm-dots">' + d + '</div>';
    },
    badge: function (o) { return '<div class="rcm-medal">' + (o.icon && window.rcIcon ? window.rcIcon(o.icon, 70) : '🏆') + '</div>'; },
  };
  var BANNER_AT = { chess: '1.7s', ekah: '1.4s', sudoku: '1.9s', words: '1.7s', level: '1.5s', streak: '1.2s', badge: '1.2s' };
  window.rcMoment = function (kind, opts) {
    opts = opts || {};
    if (!art[kind]) return 0;
    if (!document.getElementById('rcm-css')) { var st = document.createElement('style'); st.id = 'rcm-css'; st.textContent = CSS; document.head.appendChild(st); }
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ms = reduced ? 1400 : 2900;
    window.rcCelebrateAfter = Math.max(window.rcCelebrateAfter || 0, Date.now() + ms + 500);
    var el = document.createElement('div');
    el.className = 'rcm'; el.setAttribute('role', 'status');
    el.innerHTML = '<div class="rcm-rays"></div><div class="rcm-stage">' + art[kind](opts) + '</div>' +
      (opts.banner ? '<div class="rcm-banner" style="--d:' + BANNER_AT[kind] + '">' + esc(opts.banner) + '</div>' : '');
    document.body.appendChild(el);
    try { navigator.vibrate && navigator.vibrate([30, 50, 30, 50, 60]); } catch (e) { /* none */ }
    var gone = false;
    var close = function () { if (gone) return; gone = true; el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); };
    el.addEventListener('click', close);
    setTimeout(close, ms);
    return ms;
  };
})();
