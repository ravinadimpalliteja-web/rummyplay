/* Ambaro chat filter: bad words in English, Hindi and Telugu (written in English letters) become stars of the same
   length ("you ****** cheater"). Used by the games' chat (rc-chat.js), the sign-up form and the room server
   (server/chat-filter.js is a copy of this file; a server test fails if the two differ).
     rcFilter.clean(text) -> the text with every bad word replaced by stars
     rcFilter.isBad(text) -> true if the text has a bad word (used for usernames)
   It sees through the usual tricks: capitals, numbers or symbols for letters (5h1t, @ss, $), repeated letters
   (fuuuuck), and letters split by spaces, dots or dashes (f u c k, f.u.c.k). Words are checked whole, so normal words
   that merely contain a bad one ("classic", "Scunthorpe", "assassin") are left alone. */
(function (root) {
  'use strict';
  // the whole word, or the word plus an "s"
  var EXACT = ['ass', 'arse', 'dick', 'cock', 'prick', 'tits', 'shit', 'shitty', 'shithead', 'shitting', 'shitter', 'shitface', 'boob', 'boobs', 'cum', 'fag', 'wtf', 'stfu', 'fck', 'fk', 'fuk', 'phuck',
    'mc', 'bc', 'mkc', 'tmkc', 'bkl', 'bsdk', 'chut', 'gand', 'gaand', 'lund', 'loda', 'lauda', 'lavda', 'lawda', 'laude', 'jhaat', 'chodu',
    'puku', 'modda', 'sulli', 'kojja', 'lanja', 'randi', 'saala', 'saale', 'kutte', 'kamina', 'kamine', 'harami', 'bhadwa', 'gandu'];
  // any word that starts with it (fucker, bitches, bastards, retarded...)
  var PREFIX = ['fuck', 'fuk', 'bitch', 'bastard', 'asshole', 'cunt', 'slut', 'whore', 'pussy', 'dickhead', 'motherf', 'nigg', 'faggot',
    'retard', 'twat', 'wanker', 'bollock', 'porn', 'rapist', 'dumbass', 'jackass', 'dipshit', 'bullshit', 'horseshit', 'douche',
    'chutiy', 'chutiye', 'bhosd', 'bhosad', 'madarch', 'maderch', 'behench', 'bhench', 'benchod', 'betich', 'haramkhor', 'haramzad',
    'gandu', 'gaandu', 'randi', 'lanja', 'dengu', 'denga', 'dengey', 'dengi', 'lauda', 'lawde', 'lavde'];
  // anywhere inside a word (made-up compounds: "motherfucking", "uchutiya")
  var INSIDE = ['fuck', 'motherf', 'bitch', 'chutiy', 'bhosd', 'madarch', 'bhench', 'behench', 'lanjakod'];

  var LEET = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '9': 'g' };
  // lower case, symbols to letters, other marks dropped, runs of one letter squeezed ("fuuuck" -> "fuck", "asshole" -> "ashole")
  function norm(w) {
    var s = '', c, i;
    w = String(w).toLowerCase();
    for (i = 0; i < w.length; i++) { c = LEET[w[i]] || w[i]; if (c >= 'a' && c <= 'z') s += c; }
    return s.replace(/(.)\1+/g, '$1');
  }
  var sq = function (a) { return a.map(norm); };
  var E = sq(EXACT), P = sq(PREFIX), I = sq(INSIDE);
  // strict: whole word or start of word only (for letters spelled out one by one)
  function bad(w, strict) {
    var n = norm(w), i;
    if (n.length < 2) return false;
    for (i = 0; i < E.length; i++) if (n === E[i] || n === E[i] + 's') return true;
    for (i = 0; i < P.length; i++) if (n.indexOf(P[i]) === 0) return true;
    if (!strict) for (i = 0; i < I.length; i++) if (n.indexOf(I[i]) >= 0) return true;
    return false;
  }
  var stars = function (n) { return new Array(n + 1).join('*'); };
  // a "word": letters, digits and the symbols people use for letters
  var WORD = /[A-Za-z0-9@$!|+]+/g;
  function clean(text) {
    text = String(text == null ? '' : text);
    var words = [], m;
    WORD.lastIndex = 0;
    while ((m = WORD.exec(text))) words.push({ s: m.index, e: m.index + m[0].length, w: m[0] });
    var hit = [];   // [start, end] spans to cover
    // letters spelled out one by one: "f u c k", "f.u.c.k", "s-h-i-t" (single characters with only a space or a mark between)
    for (var i = 0; i < words.length; ) {
      var j = i;
      while (j + 1 < words.length && words[j].w.length === 1 && words[j + 1].w.length === 1 && /^[\s.\-_*,~]{1,3}$/.test(text.slice(words[j].e, words[j + 1].s))) j++;
      if (j - i >= 2) {
        // the longest stretch that is a bad word from its first letter ("a f u c k" -> only "f u c k")
        var found = null;
        for (var st = i; st <= j - 2 && !found; st++) {
          for (var en = j; en >= st + 2; en--) {
            var joined = '';
            for (var k = st; k <= en; k++) joined += words[k].w;
            if (bad(joined, true)) { found = [st, en]; break; }
          }
        }
        if (found) { hit.push([words[found[0]].s, words[found[1]].e]); i = j + 1; continue; }
      }
      i++;
    }
    for (i = 0; i < words.length; i++) if (bad(words[i].w)) hit.push([words[i].s, words[i].e]);
    if (!hit.length) return text;
    hit.sort(function (a, b) { return b[0] - a[0]; });
    var out = text, last = Infinity;
    for (i = 0; i < hit.length; i++) {
      var h = hit[i];
      if (h[1] > last) continue;   // already covered
      out = out.slice(0, h[0]) + stars(h[1] - h[0]) + out.slice(h[1]);
      last = h[0];
    }
    return out;
  }
  function isBad(text) {
    text = String(text == null ? '' : text);
    if (clean(text) !== text) return true;
    // usernames run words together ("BigFuckerX", "the_bitch"): check the whole name too
    return bad(text) || INSIDE.some(function (x) { return norm(text).indexOf(norm(x)) >= 0; });
  }
  var api = { clean: clean, isBad: isBad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.rcFilter = api;
})(typeof window !== 'undefined' ? window : this);
