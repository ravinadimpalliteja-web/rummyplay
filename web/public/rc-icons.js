/* The Ambaro icon set, shared by every page (the React screens use it through src/ui/AmbaroIcon.tsx).
   Two looks, as chosen for the app:
   - Meenakari enamel (coloured enamel inside gold wire, like the lotus coin) for wins and rewards:
     flame (streak), lock, unlock, trophy, medal1 / medal2 / medal3, crown, tick, star
   - Gold line (like the back, help and sound buttons) for small controls: eye, eyeoff, cross, dice, bot
   - Chess kings in ivory and ebony: kingw, kingb
   window.rcIcon(name, size?) returns the SVG as a string (each call gets its own gradient ids, so many icons can share
   a page). Chat and quick-chat messages keep their emoji; these replace emoji that were used as icons. */
(function () {
  'use strict';
  if (window.rcIcon) return;
  var n = 0;
  var GOLD = '#F5D06A', DARK = '#6E4510';
  /* enamel colours: [main, accent] */
  var EN = { flame: ['#F07A1E', '#FFD36B'], lock: ['#14895A', '#0B4A30'], unlock: ['#14895A', '#0B4A30'], trophy: ['#A81E36', '#FFE29A'],
    medal1: ['#E0AE32', '#FFF2B0'], medal2: ['#B9C2CE', '#FFFFFF'], medal3: ['#C9824A', '#FFE2C4'], crown: ['#E0AE32', '#C0392B'], tick: ['#14895A', '#FFF8EA'], star: ['#E0AE32', '#FFF2B0'] };
  var RIB = { medal1: '#B3263A', medal2: '#2F5D9A', medal3: '#2F6B4A' };
  /* shapes on a 24px grid. k: body (enamel fill), inner (accent fill), line (gold stroke), ribbon, gem, dot, text */
  var S = {
    flame: [['body', 'M12 2.8c.6 3.2 4.2 5 5.4 8.4 1.5 4.3-1.2 9.5-5.4 9.5s-6.9-3.6-6.1-7.4c.4-2.1 1.8-3.4 2.6-4.6.2 1.6.9 2.6 1.8 3.1-.3-3.4.4-6.6 1.7-9z'], ['inner', 'M12 12.2c.4 1.7 2.5 2.6 2.5 4.6 0 1.6-1.1 2.7-2.5 2.7s-2.5-1.1-2.5-2.6c0-1.5 1.5-2.5 2.5-4.7z']],
    lock: [['line', 'M8 10.5V8a4 4 0 0 1 8 0v2.5'], ['body', 'M7 10.5h10a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18v-5A2.5 2.5 0 0 1 7 10.5z'], ['inner', 'M12 13.4a1.5 1.5 0 0 1 .75 2.8V18h-1.5v-1.8A1.5 1.5 0 0 1 12 13.4z']],
    unlock: [['line', 'M8 10.5V8a4 4 0 0 1 7.6-1.7'], ['body', 'M7 10.5h10a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18v-5A2.5 2.5 0 0 1 7 10.5z'], ['inner', 'M12 13.4a1.5 1.5 0 0 1 .75 2.8V18h-1.5v-1.8A1.5 1.5 0 0 1 12 13.4z']],
    trophy: [['line', 'M7 5.5H4.2c0 3 1.2 4.6 3.4 5M17 5.5h2.8c0 3-1.2 4.6-3.4 5'], ['body', 'M7 3.5h10v5.2a5 5 0 0 1-10 0z'], ['body', 'M10.6 13.6h2.8l.5 3.4h-3.8z'],
      ['body', 'M7.5 17h9a1 1 0 0 1 1 1v1.6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V18a1 1 0 0 1 1-1z'], ['inner', 'M12 5.4l.85 1.7 1.85.25-1.35 1.3.35 1.85-1.7-.9-1.7.9.35-1.85-1.35-1.3 1.85-.25z']],
    medal: [['ribbon', 'M7 2.5h4l2 6H9zM17 2.5h-4l-2 6h4z'], ['body', 'M12 8.4a6.6 6.6 0 1 1 0 13.2a6.6 6.6 0 1 1 0-13.2z']],
    crown: [['body', 'M3.5 8l4.2 3.6L12 5l4.3 6.6L20.5 8l-1.8 9.5H5.3z'], ['body', 'M5.9 17.5h12.2a.8.8 0 0 1 .8.8v1a.8.8 0 0 1-.8.8H5.9a.8.8 0 0 1-.8-.8v-1a.8.8 0 0 1 .8-.8z'],
      ['gem', 12, 13.4, 1.6], ['dot', 3.5, 8, 1.2], ['dot', 12, 5, 1.2], ['dot', 20.5, 8, 1.2]],
    tick: [['body', 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z'], ['line', 'M8 12.3l2.7 2.7L16.2 9.5']],
    star: [['body', 'M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z'], ['inner', 'M12 7.6l1.2 2.5 2.7.4-2 1.9.5 2.7L12 13.8l-2.4 1.3.5-2.7-2-1.9 2.7-.4z']],
  };
  var LINE = {
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M4.5 8.6C3.2 10.3 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.4 4.1-1"/><path d="M9.6 5.9c.8-.3 1.6-.4 2.4-.4 6 0 9.5 6.5 9.5 6.5s-.7 1.4-2 2.9"/><path d="M3.5 3.5l17 17"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    cross: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="8.5" cy="8.5" r=".9" fill="currentColor"/><circle cx="15.5" cy="8.5" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="8.5" cy="15.5" r=".9" fill="currentColor"/><circle cx="15.5" cy="15.5" r=".9" fill="currentColor"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4"/><path d="M9.5 15.5h5"/><circle cx="9" cy="12" r=".9" fill="currentColor"/><circle cx="15" cy="12" r=".9" fill="currentColor"/>',
  };
  var KING = '<path d="M21.2 3.5h2.6v2.9h2.9V9h-2.9v3.4h-2.6V9h-2.9V6.4h2.9z"/><path d="M22.5 13c-3.6 0-5 2.5-4.6 5.2-3.2-2.4-8.7-1.2-8.7 3.6 0 3.9 3.6 6.5 5.6 8.7h15.4c2-2.2 5.6-4.8 5.6-8.7 0-4.8-5.5-6-8.7-3.6.4-2.7-1-5.2-4.6-5.2z"/><path d="M14.8 30.5h15.4l1.4 4.5H13.4z"/><path d="M11 39.5h23v-2.3a2.2 2.2 0 0 0-2.2-2.2H13.2a2.2 2.2 0 0 0-2.2 2.2z"/>';

  function enamel(name, u) {
    var shape = /^medal/.test(name) ? S.medal : S[name], c = EN[name];
    var defs = '<defs><linearGradient id="' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '" stop-opacity=".72"/><stop offset=".38" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[0] + '"/></linearGradient></defs>';
    var out = shape.map(function (p) {
      var k = p[0];
      if (k === 'body') return '<path d="' + p[1] + '" fill="url(#' + u + ')" stroke="' + GOLD + '" stroke-width="1.5" stroke-linejoin="round"/>';
      if (k === 'inner') return '<path d="' + p[1] + '" fill="' + c[1] + '" stroke="' + GOLD + '" stroke-width=".9" stroke-linejoin="round"/>';
      if (k === 'line') return '<path d="' + p[1] + '" fill="none" stroke="' + (name === 'tick' ? '#FFF8EA' : GOLD) + '" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>';
      if (k === 'ribbon') return '<path d="' + p[1] + '" fill="' + RIB[name] + '" stroke="' + GOLD + '" stroke-width="1"/>';
      if (k === 'gem') return '<circle cx="' + p[1] + '" cy="' + p[2] + '" r="' + p[3] + '" fill="#C0392B" stroke="' + GOLD + '" stroke-width=".6"/>';
      return '<circle cx="' + p[1] + '" cy="' + p[2] + '" r="' + p[3] + '" fill="#FFF2B0" stroke="' + GOLD + '" stroke-width=".5"/>';
    }).join('');
    if (/^medal/.test(name)) out += '<text x="12" y="18.2" text-anchor="middle" font-family="Baloo 2,system-ui,sans-serif" font-weight="800" font-size="8" fill="' + DARK + '">' + name.slice(-1) + '</text>';
    return defs + out;
  }

  window.rcIcon = function (name, size) {
    var s = size || 20, a = ' width="' + s + '" height="' + s + '" class="rci rci-' + name + '" aria-hidden="true" focusable="false"';
    if (LINE[name]) return '<svg viewBox="0 0 24 24"' + a + ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + LINE[name] + '</svg>';
    if (name === 'kingw' || name === 'kingb') {
      var w = name === 'kingw';
      return '<svg viewBox="0 0 45 45"' + a + '><g fill="' + (w ? '#FFF8EA' : '#2A1E14') + '" stroke="' + (w ? '#3a2a14' : '#E9C46A') + '" stroke-width="1.8" stroke-linejoin="round">' + KING + '</g></svg>';
    }
    if (!EN[name]) return '';
    return '<svg viewBox="0 0 24 24"' + a + '>' + enamel(name, 'rci' + (++n)) + '</svg>';
  };
  /* inline icons sit on the text line */
  var st = document.createElement('style');
  st.textContent = '.rci{display:inline-block;vertical-align:-.18em;flex:none;overflow:visible}';
  (document.head || document.documentElement).appendChild(st);
})();
