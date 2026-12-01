/* Ambaro avatars: six people and six animals in the cute cartoon style (big eyes, rosy cheeks), shared by the app and
   the game pages. The six computer characters use them too: Veer (p1), Kabir (p2), Meera (p3), Tara (p5),
   Kapi the monkey (a4) and Uluka the owl (a5).
   window.rcAvatars.list           -> [{id, name, kind}]
   window.rcAvatars.svg(id, size)  -> SVG markup for that avatar (a round badge)
   window.rcAvatars.mine()         -> this player's avatar id (picked at random the first time)
   window.rcAvatars.setMine(id)    -> save a new choice (fires the "rc-avatar" event)
   Avatar ids are short and stable ("p0".."p5" people, "a0".."a5" animals), so rooms can pass them between players. */
(function () {
  'use strict';
  var uid = 0;
  var id = function (p) { return p + (++uid); };
  /* people: skin, hair, clothes, and what makes each one recognisable */
  var CH = {
    raja:   { skin: '#C98B5E', skinD: '#A86E45', hair: '#2B1A12', attire: '#B8862B', attire2: '#7a1f2b', style: 'short', moustache: true },
    veer:   { skin: '#A9714A', skinD: '#87563A', hair: '#1E140E', attire: '#F3EEE2', attire2: '#C0392B', style: 'turban', moustache: true },
    kabir:  { skin: '#B97C52', skinD: '#94603A', hair: '#1E140E', attire: '#1F7A57', attire2: '#E9C46A', style: 'quiff', beard: true },
    meera:  { skin: '#C98B5E', skinD: '#A86E45', hair: '#2B1A12', attire: '#E8641E', attire2: '#F7B23B', woman: true, bindi: true, style: 'braid' },
    ananya: { skin: '#B97C52', skinD: '#94603A', hair: '#24160F', attire: '#7a1f2b', attire2: '#E9C46A', woman: true, bindi: true, style: 'bun', flower: true },
    tara:   { skin: '#B98058', skinD: '#966041', hair: '#D9D4CC', attire: '#F3EEE2', attire2: '#B3202B', woman: true, bindi: true, style: 'bun', glasses: true, old: true },
  };
  var MASCOT = { gaja: 'elephant', sher: 'tiger', mayur: 'peacock', ashwa: 'horse', kapi: 'monkey', uluka: 'owl' };
  var ACCENT = { raja: '#B8862B', veer: '#c0392b', kabir: '#1F9A5C', meera: '#E9A92C', ananya: '#b03a5b', tara: '#d06aa8',
    gaja: '#7a8a9a', sher: '#e8841e', mayur: '#1f9a5c', ashwa: '#c0392b', kapi: '#2F63C4', uluka: '#8a4fd0' };
  var ANIMAL = {
    peacock: function () {
      var s = '';
      for (var i = -3; i <= 3; i++) { var a = i * 17; s += '<g transform="rotate(' + a + ' 60 96)"><path d="M60 96 L60 30" stroke="#2f8f6a" stroke-width="2"/><ellipse cx="60" cy="30" rx="7" ry="9" fill="#1f9a5c"/><ellipse cx="60" cy="31" rx="4" ry="5" fill="#E9C46A"/><ellipse cx="60" cy="32" rx="2.3" ry="3" fill="#1d3fa8"/></g>'; }
      s += '<path d="M44 120 Q46 92 60 88 Q74 92 76 120Z" fill="#1f5fc4"/>';
      s += '<path d="M60 92 Q50 84 52 66 Q54 50 60 48 Q68 50 68 64 Q68 80 60 92Z" fill="#2563c9"/>';
      s += '<path d="M54 60 Q56 52 62 54" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="61" cy="57" r="2.4" fill="#111"/><circle cx="61.7" cy="56.3" r=".8" fill="#fff"/>';
      s += '<path d="M67 60 L76 62 L67 65Z" fill="#E9C46A"/>';
      s += '<path d="M58 48 L54 34 M60 48 L60 33 M62 48 L66 34" stroke="#1f5fc4" stroke-width="1.4"/><circle cx="54" cy="33" r="2.4" fill="#1f9a5c"/><circle cx="60" cy="32" r="2.4" fill="#1f9a5c"/><circle cx="66" cy="33" r="2.4" fill="#1f9a5c"/>';
      return s;
    },
    elephant: function () {
      var s = '<ellipse cx="30" cy="62" rx="20" ry="26" fill="#9aa3ad"/><ellipse cx="90" cy="62" rx="20" ry="26" fill="#9aa3ad"/><ellipse cx="31" cy="62" rx="13" ry="18" fill="#d9a3a8"/><ellipse cx="89" cy="62" rx="13" ry="18" fill="#d9a3a8"/>';
      s += '<path d="M40 120 Q42 96 60 94 Q78 96 80 120Z" fill="#B3202B"/><path d="M42 110 h36" stroke="#E9C46A" stroke-width="2.4"/>';
      s += '<ellipse cx="60" cy="56" rx="24" ry="26" fill="#b4bcc5"/>';
      s += '<path d="M54 70 Q52 90 58 104 Q62 108 64 102 Q60 90 66 70Z" fill="#a7b0ba"/>';
      s += '<path d="M48 76 Q44 84 46 90" stroke="#fffaf0" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M72 76 Q76 84 74 90" stroke="#fffaf0" stroke-width="4" fill="none" stroke-linecap="round"/>';
      s += '<circle cx="51" cy="56" r="3" fill="#2b2118"/><circle cx="69" cy="56" r="3" fill="#2b2118"/><circle cx="52" cy="55" r="1" fill="#fff"/><circle cx="70" cy="55" r="1" fill="#fff"/>';
      s += '<path d="M44 40 Q60 26 76 40 L72 46 Q60 38 48 46Z" fill="#B3202B" stroke="#E9C46A" stroke-width="1.6"/><path d="M60 34 L56 46 L60 52 L64 46Z" fill="#E9C46A"/><circle cx="60" cy="45" r="2" fill="#1f9a5c"/>';
      s += '<circle cx="52" cy="50" r="1" fill="#E9C46A"/><circle cx="68" cy="50" r="1" fill="#E9C46A"/>';
      return s;
    },
    tiger: function () {
      var s = '<path d="M38 120 Q40 96 60 94 Q80 96 82 120Z" fill="#1F7A57"/><path d="M48 96 L60 106 L72 96" fill="none" stroke="#E9C46A" stroke-width="2.2"/>';
      s += '<circle cx="38" cy="34" r="9" fill="#e8841e"/><circle cx="82" cy="34" r="9" fill="#e8841e"/><circle cx="38" cy="34" r="4.5" fill="#fff0dc"/><circle cx="82" cy="34" r="4.5" fill="#fff0dc"/>';
      s += '<ellipse cx="60" cy="60" rx="28" ry="27" fill="#ee8a22"/>';
      s += '<path d="M60 34 L56 44 L60 42 L64 44Z M42 48 L50 52 L42 56Z M78 48 L70 52 L78 56Z M36 64 L46 64 L36 70Z M84 64 L74 64 L84 70Z" fill="#2b1a10"/>';
      s += '<ellipse cx="60" cy="72" rx="16" ry="12" fill="#fff4e4"/>';
      s += '<path d="M47 56 Q51 51 55 56 Q51 59 47 56Z M65 56 Q69 51 73 56 Q69 59 65 56Z" fill="#f6d34c"/><circle cx="51" cy="56" r="1.6" fill="#111"/><circle cx="69" cy="56" r="1.6" fill="#111"/>';
      s += '<path d="M56 66 L64 66 L60 70Z" fill="#c2505a"/><path d="M60 70 Q56 76 52 74 M60 70 Q64 76 68 74" fill="none" stroke="#2b1a10" stroke-width="1.4" stroke-linecap="round"/>';
      s += '<path d="M44 72 L32 70 M44 75 L32 76 M76 72 L88 70 M76 75 L88 76" stroke="#fff" stroke-width=".8"/>';
      return s;
    },
    horse: function () {
      var s = '<path d="M40 120 Q42 98 58 94 L80 98 Q86 108 84 120Z" fill="#C0392B"/><path d="M44 108 L82 106" stroke="#E9C46A" stroke-width="2.4"/>';
      s += '<path d="M44 100 Q40 70 48 46 Q54 30 70 30 Q84 32 88 52 Q94 72 90 84 Q86 92 78 90 Q70 80 66 62 Q62 80 62 100Z" fill="#f4efe4" stroke="#c9b88f" stroke-width="1"/>';
      s += '<path d="M48 46 Q44 56 42 72 Q40 86 44 100 Q38 86 38 70 Q38 52 48 40Z" fill="#5a4636"/><path d="M50 36 Q56 22 70 28 Q60 30 54 40Z" fill="#5a4636"/>';
      s += '<path d="M62 30 L58 16 L67 27Z M74 31 L76 16 L80 31Z" fill="#f4efe4" stroke="#c9b88f" stroke-width="1"/>';
      s += '<circle cx="74" cy="50" r="3" fill="#2b2118"/><circle cx="75" cy="49" r="1" fill="#fff"/>';
      s += '<ellipse cx="84" cy="82" rx="8" ry="7" fill="#e3d8c4"/><circle cx="86" cy="80" r="1.4" fill="#5a4636"/>';
      s += '<path d="M66 38 L86 60 M80 40 L70 62" stroke="#E9C46A" stroke-width="2"/><circle cx="72" cy="48" r="2" fill="#C0392B"/>';
      s += '<path d="M66 28 Q62 12 70 6 Q70 16 70 28Z" fill="#C0392B" stroke="#E9C46A" stroke-width=".8"/>';
      return s;
    },
    monkey: function () {
      var s = '<path d="M40 120 Q42 96 60 94 Q78 96 80 120Z" fill="#2F63C4"/><path d="M50 98 Q60 108 70 98" fill="none" stroke="#E9C46A" stroke-width="2.2"/>';
      s += '<circle cx="34" cy="56" r="11" fill="#8a5a36"/><circle cx="86" cy="56" r="11" fill="#8a5a36"/><circle cx="34" cy="56" r="6" fill="#e9b98d"/><circle cx="86" cy="56" r="6" fill="#e9b98d"/>';
      s += '<circle cx="60" cy="56" r="27" fill="#8a5a36"/>';
      s += '<path d="M42 58 Q42 42 52 44 Q60 46 60 52 Q60 46 68 44 Q78 42 78 58 Q80 74 60 80 Q40 74 42 58Z" fill="#e9b98d"/>';
      s += '<circle cx="52" cy="54" r="3.2" fill="#2b1a10"/><circle cx="68" cy="54" r="3.2" fill="#2b1a10"/><circle cx="53" cy="53" r="1.1" fill="#fff"/><circle cx="69" cy="53" r="1.1" fill="#fff"/>';
      s += '<ellipse cx="57" cy="64" rx="1.4" ry="1" fill="#5a3a22"/><ellipse cx="63" cy="64" rx="1.4" ry="1" fill="#5a3a22"/>';
      s += '<path d="M50 69 Q60 79 70 69 Q60 74 50 69Z" fill="#a8423b"/><path d="M56 71 Q60 75 64 71" fill="#fff"/>';
      s += '<path d="M48 32 Q52 22 58 30" fill="none" stroke="#5a3a22" stroke-width="2.4" stroke-linecap="round"/>';
      s += '<path d="M40 38 Q60 24 80 38 L76 34 Q60 22 44 34Z" fill="#F28C28"/>';
      return s;
    },
    owl: function () {
      var s = '<path d="M30 120 Q30 84 60 82 Q90 84 90 120Z" fill="#6b4fa0"/><path d="M44 120 Q46 96 60 94 Q74 96 76 120Z" fill="#d8c6ea"/>';
      s += '<path d="M48 100 l4 4 l4 -4 M64 100 l4 4 l4 -4 M56 110 l4 4 l4 -4" fill="none" stroke="#8a6fbe" stroke-width="1.4"/>';
      s += '<path d="M30 70 Q28 40 40 26 L46 38 Q60 30 74 38 L80 26 Q92 40 90 70 Q88 92 60 94 Q32 92 30 70Z" fill="#8a4fd0"/>';
      s += '<circle cx="47" cy="58" r="14" fill="#f3ead9"/><circle cx="73" cy="58" r="14" fill="#f3ead9"/>';
      s += '<circle cx="47" cy="58" r="8" fill="#E9C46A"/><circle cx="73" cy="58" r="8" fill="#E9C46A"/><circle cx="47" cy="58" r="4.4" fill="#111"/><circle cx="73" cy="58" r="4.4" fill="#111"/><circle cx="48.6" cy="56.4" r="1.4" fill="#fff"/><circle cx="74.6" cy="56.4" r="1.4" fill="#fff"/>';
      s += '<path d="M56 70 L64 70 L60 78Z" fill="#E9A92C"/>';
      s += '<circle cx="47" cy="58" r="15" fill="none" stroke="#7a5214" stroke-width="1.8"/><circle cx="73" cy="58" r="15" fill="none" stroke="#7a5214" stroke-width="1.8"/><path d="M62 58 h-4" stroke="#7a5214" stroke-width="1.8"/>';
      return s;
    },
  };
  function cartoon(k) {
    var c = CH[k];
    var g = id('cg'), a = ACCENT[k];
    if (!c) return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="' + g + '" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="' + a + '" stop-opacity=".45"/></radialGradient><clipPath id="' + g + 'c"><circle cx="60" cy="60" r="56"/></clipPath></defs><circle cx="60" cy="60" r="58" fill="url(#' + g + ')"/><g clip-path="url(#' + g + 'c)"><g transform="translate(60 64) scale(1.05) translate(-60 -60)">' + ANIMAL[MASCOT[k]]() + '</g></g><circle cx="60" cy="60" r="56" fill="none" stroke="' + a + '" stroke-width="4"/></svg>';
    var s = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="' + g + '" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="' + a + '" stop-opacity=".35"/></radialGradient></defs>';
    s += '<defs><clipPath id="' + g + 'c"><circle cx="60" cy="60" r="56"/></clipPath></defs><circle cx="60" cy="60" r="58" fill="url(#' + g + ')"/><g clip-path="url(#' + g + 'c)">';
    if (c.style === 'braid') s += '<path d="M28 60 Q26 20 60 18 Q94 20 92 60 L94 96 Q60 106 26 96Z" fill="' + c.hair + '"/>';
    s += '<path d="M30 120 Q32 96 60 94 Q88 96 90 120Z" fill="' + c.attire + '"/><path d="M44 96 Q60 104 76 96" fill="none" stroke="' + c.attire2 + '" stroke-width="3"/>';
    s += '<ellipse cx="60" cy="58" rx="31" ry="30" fill="' + c.skin + '"/>';
    s += '<circle cx="31" cy="60" r="6" fill="' + c.skinD + '"/><circle cx="89" cy="60" r="6" fill="' + c.skinD + '"/>';
    if (c.woman) s += '<circle cx="31" cy="70" r="3" fill="#E9C46A"/><circle cx="89" cy="70" r="3" fill="#E9C46A"/>';
    [[48], [72]].forEach(function (e) { var x = e[0]; s += '<ellipse cx="' + x + '" cy="58" rx="6.5" ry="7.5" fill="#fff"/><circle cx="' + x + '" cy="59" r="4.6" fill="#3a2414"/><circle cx="' + (x + 1.6) + '" cy="57" r="1.7" fill="#fff"/><circle cx="' + (x - 1.4) + '" cy="61" r=".8" fill="#fff"/>'; });
    s += '<path d="M40 47 Q48 42 55 46 M65 46 Q72 42 80 47" fill="none" stroke="' + (c.old ? '#9b928a' : c.hair) + '" stroke-width="2.6" stroke-linecap="round"/>';
    s += '<ellipse cx="41" cy="70" rx="5" ry="3" fill="#f08a8a" opacity=".55"/><ellipse cx="79" cy="70" rx="5" ry="3" fill="#f08a8a" opacity=".55"/>';
    s += c.moustache ? '<path d="M48 73 Q54 68 60 72 Q66 68 72 73 Q66 75 60 74 Q54 75 48 73Z" fill="' + c.hair + '"/><path d="M52 77 Q60 83 68 77" fill="none" stroke="#7a2e2a" stroke-width="2.2" stroke-linecap="round"/>'
      : '<path d="M50 74 Q60 84 70 74 Q60 78 50 74Z" fill="#a8423b"/><path d="M54 75.5 Q60 79 66 75.5" fill="#fff"/>';
    if (c.beard) s += '<path d="M32 64 Q36 90 60 91 Q84 90 88 64 Q82 80 60 81 Q38 80 32 64Z" fill="' + c.hair + '" opacity=".8"/>';
    if (c.bindi) s += '<circle cx="60" cy="46" r="2.2" fill="#B3202B"/>';
    if (c.style === 'braid') s += '<path d="M30 54 Q32 26 60 25 Q88 26 90 54 Q82 34 60 35 Q42 34 30 54Z" fill="' + c.hair + '"/>';
    if (c.style === 'bun') s += '<circle cx="60" cy="24" r="11" fill="' + c.hair + '"/><path d="M30 56 Q30 28 60 28 Q90 28 90 56 Q84 36 60 36 Q38 36 30 56Z" fill="' + c.hair + '"/>';
    if (c.style === 'short') s += '<path d="M30 54 Q28 24 60 22 Q92 24 90 54 Q86 36 60 34 Q34 36 30 54Z" fill="' + c.hair + '"/><path d="M40 30 Q60 22 80 30" fill="none" stroke="#4a3426" stroke-width="1.4"/>';
    if (c.flower) s += '<g fill="#ffb703"><circle cx="76" cy="20" r="4"/><circle cx="81" cy="24" r="4"/><circle cx="75" cy="26" r="4"/></g><circle cx="77.5" cy="23.3" r="2" fill="#fb5607"/>';
    if (c.style === 'quiff') s += '<path d="M30 54 Q28 26 50 22 Q64 14 80 24 Q94 34 90 54 Q86 38 74 36 Q60 30 48 36 Q36 40 30 54Z" fill="' + c.hair + '"/>';
    if (c.style === 'turban') s += '<path d="M28 54 Q26 20 60 16 Q94 20 92 54 Q88 42 60 40 Q32 42 28 54Z" fill="' + c.attire2 + '"/><path d="M30 46 Q50 30 90 40 M32 36 Q56 22 86 28" fill="none" stroke="#8e2219" stroke-width="2.4"/><circle cx="60" cy="33" r="4.4" fill="#E9C46A" stroke="#7a5214"/><path d="M60 29 Q65 12 72 8 Q68 20 63 29Z" fill="#fff3c0" stroke="#E9C46A"/>';
    if (c.glasses) s += '<circle cx="48" cy="58" r="9.5" fill="none" stroke="#7a5214" stroke-width="2.2"/><circle cx="72" cy="58" r="9.5" fill="none" stroke="#7a5214" stroke-width="2.2"/><path d="M57.5 58 h5" stroke="#7a5214" stroke-width="2.2"/>';
    return s + '</g><circle cx="60" cy="60" r="56" fill="none" stroke="' + a + '" stroke-width="4"/></svg>';
  }

  var PEOPLE = [['raja', 'Raja', 'Male'], ['veer', 'Veer', 'Male'], ['kabir', 'Kabir', 'Male'], ['meera', 'Meera', 'Female'], ['ananya', 'Ananya', 'Female'], ['tara', 'Tara', 'Female']];
  var ANIMALS = [['gaja', 'Gaja', 'Elephant'], ['sher', 'Sher', 'Tiger'], ['mayur', 'Mayur', 'Peacock'], ['ashwa', 'Ashwa', 'Horse'], ['kapi', 'Kapi', 'Monkey'], ['uluka', 'Uluka', 'Owl']];
  var LIST = PEOPLE.map(function (a, i) { return { id: 'p' + i, name: a[1], kind: a[2] === 'Male' ? 'male' : 'female' }; })
    .concat(ANIMALS.map(function (a, i) { return { id: 'a' + i, name: a[1], kind: 'animal', animal: a[2] }; }));
  var KEY = 'rc-avatar';
  function valid(v) { return typeof v === 'string' && /^([pa][0-5]|n0)$/.test(v); }
  /* "n0" is "No avatar": the first letter of the player's name on a plain emerald disc (a simple figure when there's
     no name to show) */
  function plain(size, name) {
    var ch = String(name || '').trim().charAt(0).toUpperCase();
    if (!ch) { try { ch = String(window.localStorage.getItem('rc-player-name') || '').trim().charAt(0).toUpperCase(); } catch (e) { /* storage off */ } }
    var g = id('ng');
    var inner = /[A-Z0-9\u0900-\u097F]/.test(ch)
      ? '<text x="60" y="61" text-anchor="middle" dominant-baseline="central" font-family="Cinzel,Georgia,serif" font-weight="700" font-size="58" fill="#F6D77E">' + ch.replace(/[<>&"]/g, '') + '</text>'
      : '<circle cx="60" cy="47" r="17" fill="#F6D77E"/><path d="M28 92c4-18 18-27 32-27s28 9 32 27" fill="#F6D77E"/>';
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 120 120" role="img" aria-label="No avatar"><defs><radialGradient id="' + g + '" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#1F6F53"/><stop offset="1" stop-color="#0C3D2E"/></radialGradient></defs>'
      + '<circle cx="60" cy="60" r="57" fill="url(#' + g + ')" stroke="#E3B54A" stroke-width="5"/>' + inner + '</svg>';
  }
  function svg(v, size, name) {
    size = size || 48;
    if (v === 'n0') return plain(size, name);
    if (!valid(v)) v = 'a0';
    var row = (v[0] === 'p' ? PEOPLE : ANIMALS)[+v[1]];
    return cartoon(row[0]).replace('<svg ', '<svg width="' + size + '" height="' + size + '" role="img" aria-label="' + row[1] + '" ');
  }
  function mine() {
    var v = null;
    try { v = window.localStorage.getItem(KEY); } catch (e) { /* storage off */ }
    if (valid(v)) return v;
    v = LIST[Math.floor(Math.random() * LIST.length)].id;
    try { window.localStorage.setItem(KEY, v); } catch (e) { /* storage off */ }
    return v;
  }
  function setMine(v) {
    if (!valid(v)) return;
    try { window.localStorage.setItem(KEY, v); } catch (e) { /* storage off */ }
    try { window.dispatchEvent(new CustomEvent('rc-avatar', { detail: v })); } catch (e) { /* old browser */ }
  }
  /* the player's gender (asked once and required): "male", "female" or "other"; People avatars of that gender are
     shown first. Kept on this phone (and on the account, by the app). */
  var GKEY = 'rc-gender';
  function gender() { var g = null; try { g = window.localStorage.getItem(GKEY); } catch (e) { /* storage off */ } return g === 'male' || g === 'female' || g === 'other' ? g : null; }
  function setGender(g) {
    if (g !== 'male' && g !== 'female' && g !== 'other') return;
    try { window.localStorage.setItem(GKEY, g); } catch (e) { /* storage off */ }
    try { window.dispatchEvent(new CustomEvent('rc-gender', { detail: g })); } catch (e) { /* old browser */ }
  }
  window.rcAvatars = { list: LIST, svg: svg, mine: mine, setMine: setMine, valid: valid, gender: gender, setGender: setGender, NONE: 'n0' };
})();
