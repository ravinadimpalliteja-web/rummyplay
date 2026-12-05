/* Ambaro avatars: 15 people and 10 animals (the owner's own artwork, round webp images in /avatars/), shared by the
   app and the game pages. The six computer characters use them too: Veer (p1), Kabir (p2), Meera (p3), Tara (p5),
   Kapi the monkey (a4) and Uluka the owl (a5).
   window.rcAvatars.list           -> [{id, name, kind}]
   window.rcAvatars.svg(id, size)  -> SVG markup for that avatar (a round badge holding the image)
   window.rcAvatars.mine()         -> this player's avatar id (picked at random the first time)
   window.rcAvatars.setMine(id)    -> save a new choice (fires the "rc-avatar" event)
   Avatar ids are short and stable ("p0".."p14" people, "a0".."a9" animals), so rooms can pass them between players.
   The first six of each kept the ids of the old drawn avatars, matched to the closest new picture. */
(function () {
  'use strict';
  var uid = 0;
  var id = function (p) { return p + (++uid); };
  var PEOPLE = [['Warrior King', 'male'], ['Red Scarf Adventurer', 'male'], ['Goggled Explorer', 'male'], ['Saree Lady', 'female'],
    ['Traditional Girl', 'female'], ['Forest Archer', 'female'], ['Cyber Hero', 'male'], ['Scholar Mage', 'male'], ['Headphone Boy', 'male'],
    ['Book Boy', 'male'], ['Safari Boy', 'male'], ['Neon Headphones', 'female'], ['Cricketer', 'female'], ['Biker', 'female'], ['Pink Bow Girl', 'female']];
  var ANIMALS = [['Royal Elephant', 'Elephant'], ['White Tiger', 'Tiger'], ['Peacock', 'Peacock'], ['Lion King', 'Lion'], ['Monkey', 'Monkey'],
    ['Owl', 'Owl'], ['Golden Eagle', 'Eagle'], ['Panda Explorer', 'Panda'], ['Penguin Aviator', 'Penguin'], ['Dolphin Captain', 'Dolphin']];
  var LIST = PEOPLE.map(function (a, i) { return { id: 'p' + i, name: a[0], kind: a[1] }; })
    .concat(ANIMALS.map(function (a, i) { return { id: 'a' + i, name: a[0], kind: 'animal', animal: a[1] }; }));
  var KEY = 'rc-avatar';
  function valid(v) { return typeof v === 'string' && /^(p(1[0-4]|[0-9])|a[0-9]|n0)$/.test(v); }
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
    var row = (v[0] === 'p' ? PEOPLE : ANIMALS)[+v.slice(1)];
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 120 120" role="img" aria-label="' + row[0] + '">'
      + '<image href="/avatars/' + v + '.webp" width="120" height="120"/></svg>';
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
