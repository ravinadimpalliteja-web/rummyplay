/* One top bar for every game (plain-HTML games: Chess, Sudoku, Word Puzzle, EKAH). The React games (Ludo, Snakes)
   use src/ui/GameBar.tsx, which makes the same markup; styles in /rc-ui.css (.rc-bar).

     back · Game name / one gold line under it (who you play, level or round) · [coins] · sound · ⋯

   The bar only presses the page's own buttons (its sound button, its "new game" button…), so each game keeps its own
   logic. rcGameBar.mount(opts) returns { el, setTitle, setSub, setMore, show }.
     opts.title, opts.sub          text
     opts.onBack                   function
     opts.sound                    the page's own sound button (the bar copies its on/off state and presses it)
     opts.coins                    true: show the coin count (Word Puzzle)
     opts.more                     [{ label, icon, onClick, danger, hidden() }] for the ⋯ menu
     opts.before                   element to put the bar in front of */
(function () {
  'use strict';
  var BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var MORE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  function snd(on) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>'
      + (on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>';
  }
  var ICONS = {
    rules: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><path d="M12 17h.01"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1-.8-1.4-.8-2.4 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>',
    restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10v4a5 5 0 0 1-10 0zM7 6H4c0 3 1.4 4.5 3.4 5M17 6h3c0 3-1.4 4.5-3.4 5M12 13v4M8 20h8"/></svg>',
    leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/></svg>'
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /** A ⋯ menu on any button: items as in mount(). Returns { close }. */
  function more(host, getItems) {
    var menu = null;
    function close() { if (menu) { menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); } }
    var btn = host.querySelector('button');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menu) { close(); return; }
      var items = (typeof getItems === 'function' ? getItems() : getItems || []).filter(function (it) { return !(it.hidden && it.hidden()); });
      menu = document.createElement('span'); menu.className = 'rc-more-menu'; menu.setAttribute('role', 'menu');
      items.forEach(function (it) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); if (it.danger) b.className = 'danger';
        b.innerHTML = (ICONS[it.icon] || it.icon || '') + '<span>' + esc(it.label) + '</span>';
        b.addEventListener('click', function (ev) { ev.stopPropagation(); close(); it.onClick(); });
        menu.appendChild(b);
      });
      host.appendChild(menu); btn.setAttribute('aria-expanded', 'true');
      var first = menu.querySelector('button'); if (first) try { first.focus({ preventScroll: true }); } catch (x) { /* none */ }
    });
    document.addEventListener('pointerdown', function (e) { if (menu && !host.contains(e.target)) close(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return { close: close };
  }

  function mount(o) {
    var el = document.createElement('header');
    el.className = 'rc-bar dark rc-gbar';
    el.innerHTML = '<button type="button" class="rc-bar-back" aria-label="Back">' + BACK + '</button>'
      + '<span class="rc-bar-name"><strong></strong><small></small></span>'
      + (o.coins ? '<span class="rc-gbar-coin"><img src="/brand/coin.webp" alt="" width="22" height="22" draggable="false"><b class="cn">0</b></span>' : '')
      + '<span class="rc-bar-tools">'
      + (o.sound ? '<button type="button" class="rc-ibtn rc-gbar-snd" aria-label="Sound"></button>' : '')
      + (o.more ? '<span class="rc-more"><button type="button" class="rc-ibtn" aria-label="More" title="More" aria-haspopup="menu" aria-expanded="false">' + MORE + '</button></span>' : '')
      + '</span>';
    var name = el.querySelector('strong'), sub = el.querySelector('small');
    el.querySelector('.rc-bar-back').addEventListener('click', function () { o.onBack && o.onBack(); });
    var items = o.more || [];
    if (o.more) more(el.querySelector('.rc-more'), function () { return items; });
    if (o.sound) {
      var mine = el.querySelector('.rc-gbar-snd');
      var sync = function () { var on = o.sound.getAttribute('aria-pressed') !== 'false'; mine.innerHTML = snd(on); mine.setAttribute('aria-pressed', on ? 'true' : 'false'); mine.setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); };
      mine.addEventListener('click', function () { o.sound.click(); setTimeout(sync, 0); });
      new MutationObserver(sync).observe(o.sound, { attributes: true, attributeFilter: ['aria-pressed'] });
      sync();
    }
    var api = {
      el: el,
      setTitle: function (t) { name.textContent = t || ''; },
      setSub: function (t) { sub.textContent = t || ''; sub.hidden = !t; },
      setMore: function (list) { items = list || []; },
      show: function (v) { el.hidden = !v; }
    };
    api.setTitle(o.title); api.setSub(o.sub);
    if (o.before && o.before.parentNode) o.before.parentNode.insertBefore(el, o.before);
    return api;
  }

  window.rcGameBar = { mount: mount, more: more, icons: ICONS };
})();
