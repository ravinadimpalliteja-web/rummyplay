/* Ambaro's computer players: six regular characters, each with a face (a cartoon avatar from rc-avatars.js), a way of
   playing, their own lines and favourite stickers. Shared by Ludo, Snakes & Ladders (React), EKAH and Chess (plain pages).

     rcCharacters.list                 -> [{ key, name, av, level, role }]
     rcCharacters.byName(name)         -> that character, or null (old saved games keep their old names)
     rcCharacters.pick(n, level?)      -> n different character names for a game; with a level ("easy", "normal",
                                          "hard") the characters of that level come first
     rcCharacters.say(name, event)     -> { text } or { sticker } for that moment, or null (they don't always talk)
     rcCharacters.reply(name, msg)     -> their answer to the player's own {text} or {sticker} (EKAH chat), or null
     rcCharacters.mode() / setMode(m)  -> "lively" (lines and stickers), "quiet" (stickers only) or "off"
                                          (Settings › Computer chatter, localStorage rc-chatter)

   Moments (event): cutYou (they cut your token), cutBy (you cut theirs), youSix (you roll a six), theirSix,
   nearHome (they are close to winning), theirHome (a token of theirs reaches home), youHome, youWin, theyWin,
   ladder (they climb a ladder), snake (a snake gets them), youSnake (a snake gets you), hitYou (EKAH: they send you
   cards), hitBy (EKAH: you send them cards), ekah (EKAH: they call EKAH!), check (Chess: they give check),
   capture (Chess: they take a big piece), lostPiece (Chess: you take a big piece of theirs).
   Only the pictures, names, lines and stickers live here: how each game's computer plays is unchanged.
   Stickers are the names in /stickers (rc-chat.js lists all 30). */
(function () {
  'use strict';
  if (window.rcCharacters) return;
  var L = function (text) { return { text: text }; }, S = function (sticker) { return { sticker: sticker }; };
  var CAST = [
    { key: 'meera', name: 'Meera', av: 'p3', level: 'easy', role: 'The careful one',
      talk: .55, says: {
        theirSix: [L('Ooh, a six for me!')], 
        youSix: [L('Wah! Lucky six 🎲'), L('Nice roll!')], cutBy: [L('Arre, my poor token 😢'), S('cry')], cutYou: [L('Sorry, sorry! 🙈'), L('Oops, back you go!')],
        youWin: [L('Well played! One more?'), S('clap')], theyWin: [L('I won? Really? 😊'), S('love')], nearHome: [L('Just one more 🙏')],
        theirHome: [L('Safe at home 😌')], youHome: [L('Good one!')], ladder: [L('Up we go!')], snake: [L('Oh no, the snake! 🐍')], youSnake: [L('Arre, bad luck!')],
        hitYou: [L('Sorry, take two 🙈')], hitBy: [L('Haha, okay okay')], ekah: [L('EKAH! 😊')], check: [L('Check… careful!')], capture: [L('Got one!')], lostPiece: [L('Nice move!'), S('clap')] } },
    { key: 'tara', name: 'Tara', av: 'p5', level: 'easy', role: 'The wise one',
      talk: .45, says: {
        theirSix: [L('Haan, a six 🙏')], 
        youSix: [L('Shabash, beta!')], cutBy: [L('Hmm, you learn fast 🙏')], cutYou: [L('Patience, beta. Patience.')],
        youWin: [L('Shabash! Proud of you'), S('namaste')], theyWin: [L('Old is gold 😄')], nearHome: [L('Slow and steady 🐢')],
        theirHome: [L('Bhagwan ki kripa 🙏')], youHome: [L('Very good!')], ladder: [L('Blessings come slowly')], snake: [L('Such is life')], youSnake: [L('Don\'t worry, beta')],
        hitYou: [L('A small lesson 🙏')], hitBy: [L('Accha, accha')], ekah: [L('Ekah, beta')], check: [L('Think carefully now')], capture: [L('Every piece matters')], lostPiece: [S('namaste')] } },
    { key: 'kabir', name: 'Kabir', av: 'p2', level: 'hard', role: 'The show-off',
      talk: .6, says: {
        theirSix: [L('Six. Obviously 😎'), S('cool')], 
        youSix: [L('Lucky. Won\'t last 😏')], cutBy: [L('Revenge is coming… 😤'), S('angry')], cutYou: [L('Back to home! 😈'), S('cool')],
        youWin: [L('Beginner\'s luck 🙄')], theyWin: [L('Too easy 😎'), S('cool')], nearHome: [L('Catch me if you can!')],
        theirHome: [L('Another one home 😎')], youHome: [L('Hmph.')], ladder: [L('Express lift 🚀')], snake: [L('Rigged!')], youSnake: [L('Hahaha 🐍')],
        hitYou: [L('Draw, draw, draw 😈')], hitBy: [L('Seriously?! 😤')], ekah: [L('EKAH! Watch and learn')], check: [L('Check. Your move 😏')], capture: [L('Thank you very much')], lostPiece: [S('angry')] } },
    { key: 'veer', name: 'Veer', av: 'p1', level: 'normal', role: 'The risk-taker',
      talk: .55, says: {
        youSix: [L('Arre waah!')], theirSix: [L('YES! Unstoppable! 💪')], cutBy: [L('Ouch! I\'ll be back')], cutYou: [L('Charge! ⚔️')],
        youWin: [L('Great game, champion'), S('thumbsup')], theyWin: [L('Fortune favours the brave!')], nearHome: [L('Almost there… 🤞')],
        theirHome: [L('Home, sweet home!')], youHome: [L('Bahut badhiya')], ladder: [L('Jai ho! 🪜')], snake: [L('Worth the risk 😅')], youSnake: [L('Ooh, tough one')],
        hitYou: [L('Take that! 💥')], hitBy: [L('Bring it on!')], ekah: [L('EKAH! All in!')], check: [L('Check! Attack!')], capture: [L('Charge! ⚔️')], lostPiece: [L('Bold move!')] } },
    { key: 'kapi', name: 'Kapi', av: 'a4', level: 'normal', role: 'The prankster',
      talk: .6, says: {
        theirSix: [S('party'), L('Six six six! 🐒')], 
        youSix: [S('shock')], cutBy: [L('Hee hee, not fair!'), S('cry')], cutYou: [S('laugh'), L('Hee hee hee 🐒')],
        youWin: [S('party')], theyWin: [S('party'), L('Banana party! 🍌')], nearHome: [S('wink')],
        theirHome: [S('cool')], youHome: [S('clap')], ladder: [L('Wheee! 🐒')], snake: [S('shock')], youSnake: [S('laugh')],
        hitYou: [S('laugh')], hitBy: [S('angry')], ekah: [L('EKAH! Hee hee')], check: [S('wink')], capture: [S('laugh')], lostPiece: [S('cry')] } },
    { key: 'uluka', name: 'Uluka', av: 'a5', level: 'hard', role: 'The strategist',
      talk: .4, says: {
        theirSix: [L('Six. As expected.')], 
        youSix: [L('Hmm. A good roll.')], cutBy: [L('Interesting.')], cutYou: [L('As planned.')],
        youWin: [L('Impressive. Respect 🦉'), S('namaste')], theyWin: [L('A good game. Again?')], nearHome: [L('Calculated.')],
        theirHome: [L('One more home.')], youHome: [L('Well done.')], ladder: [L('Hmm. Fortunate.')], snake: [L('Unexpected.')], youSnake: [L('Hmm.')],
        hitYou: [L('Strategy.')], hitBy: [S('think')], ekah: [L('Ekah.')], check: [L('Check.')], capture: [L('A fair trade.')], lostPiece: [S('think')] } },
  ];
  /* the game stickers (lucky six, winner, king, good game, oops, revenge…) at the right moments, each character in
     their own way */
  var MORE = {
    meera: { theirSix: 'lucky6', theyWin: 'shy', cutBy: 'oops', youWin: 'gg', nearHome: 'goodluck' },
    tara: { theirSix: 'lucky6', theyWin: 'namaste', cutYou: 'please', youWin: 'gg' },
    kabir: { theirSix: 'lucky6', theyWin: 'king', cutBy: 'revenge', cutYou: 'plotting', youWin: 'eyeroll', youSix: 'eyeroll' },
    veer: { theirSix: 'lucky6', theyWin: 'winner', cutBy: 'revenge', youWin: 'gg', nearHome: 'goodluck' },
    kapi: { theirSix: 'lucky6', theyWin: 'dance', cutBy: 'oops', cutYou: 'plotting', youSix: 'mindblown', snake: 'oops' },
    uluka: { theyWin: 'king', youWin: 'gg', lostPiece: 'mindblown', cutBy: 'plotting' },
  };
  CAST.forEach(function (c) { var m = MORE[c.key] || {}; Object.keys(m).forEach(function (ev) { (c.says[ev] = c.says[ev] || []).push(S(m[ev])); }); });
  /* answering the player's own chat and stickers (EKAH against the computer): friendly (gg, thanks, a hello),
     teased (laughing, king, "got you"), hurry ("hurry up", "jaldi"), rude (the filter hid a bad word) and anything else */
  var REPLY = {
    meera: { friendly: [L('Aww, thank you! 😊'), S('love'), S('shy')], teased: [L('Hehe, wait and see 🙈'), S('shy')], hurry: [L('Sorry, sorry! Thinking 🙈'), S('please')],
      rude: [L('Arre, that\'s not nice 😢'), S('cry')], chat: [L('Hehe 😊'), L('Haan, let\'s play!'), S('hi')] },
    tara: { friendly: [L('Jeete raho, beta 🙏'), S('namaste')], teased: [L('Pride comes before a fall, beta 😄')], hurry: [L('Patience, beta. Patience.')],
      rude: [L('Language, beta! 🙏')], chat: [L('Accha, accha'), L('Focus on your cards, beta'), S('namaste')] },
    kabir: { friendly: [L('Obviously 😎'), S('cool')], teased: [L('You? Laughing at me? 😤'), S('revenge'), S('eyeroll')], hurry: [L('Genius takes time 😏')],
      rude: [L('Ooh, someone\'s losing 😏'), S('eyeroll')], chat: [L('Less talk, more cards 😎'), S('cool')] },
    veer: { friendly: [L('Respect! 💪'), S('thumbsup')], teased: [L('Bring it on! ⚔️'), S('revenge')], hurry: [L('Okay okay, charging! 🏃')],
      rude: [L('Easy, champion. It\'s a game 😅')], chat: [L('Let\'s go! 💪'), L('All in!'), S('thumbsup')] },
    kapi: { friendly: [S('hug'), S('dance'), L('Hee hee, thank you 🐒')], teased: [S('laugh'), L('Wait till you see my +4 🐒'), S('plotting')], hurry: [S('sleep'), L('Banana break! 🍌')],
      rude: [S('shock'), L('Ooh, naughty! 🙊')], chat: [S('wink'), L('Hee hee 🐒'), S('laugh')] },
    uluka: { friendly: [L('Thank you. Good game to you too.'), S('namaste')], teased: [L('Laugh now. I am calculating.'), S('plotting')], hurry: [L('A good move takes time.'), S('think')],
      rude: [L('Hmm. Words show the mind.')], chat: [L('Hmm.'), L('Interesting.'), S('think')] },
  };
  CAST.forEach(function (c) { var r = REPLY[c.key] || {}; Object.keys(r).forEach(function (ev) { c.says['re_' + ev] = r[ev]; }); });
  var STK_KIND = { gg: 'friendly', thumbsup: 'friendly', clap: 'friendly', namaste: 'friendly', hi: 'friendly', love: 'friendly', hug: 'friendly', goodluck: 'friendly', kiss: 'friendly',
    laugh: 'teased', eyeroll: 'teased', king: 'teased', winner: 'teased', plotting: 'teased', revenge: 'teased', cool: 'teased', wink: 'teased', dance: 'teased', party: 'teased', lucky6: 'teased',
    hurry: 'hurry', sleep: 'hurry', angry: 'rude' };
  function kindOf(m) {
    if (m.sticker) return STK_KIND[m.sticker] || 'chat';
    var t = String(m.text || '').toLowerCase();
    if (/\*{2,}/.test(t)) return 'rude';
    if (/hurry|jaldi|fast|quick|slow|come on|chalo/.test(t)) return 'hurry';
    if (/\bgg\b|good game|well played|nice|great|thank|thanks|shabash|wah|respect|good luck|hello|\bhi\b|namaste/.test(t)) return 'friendly';
    if (/haha|lol|got you|loser|easy|mine|win|king|watch|revenge|😂|😈|😎/.test(t)) return 'teased';
    return 'chat';
  }
  var KEY = 'rc-chatter';
  var mode = function () { var m = null; try { m = localStorage.getItem(KEY); } catch (e) { /* storage off */ } return m === 'quiet' || m === 'off' ? m : 'lively'; };
  var byName = function (n) { for (var i = 0; i < CAST.length; i++) if (CAST[i].name === n) return CAST[i]; return null; };
  var shuffle = function (a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  var last = 0;
  window.rcCharacters = {
    list: CAST.map(function (c) { return { key: c.key, name: c.name, av: c.av, level: c.level, role: c.role }; }),
    byName: function (n) { var c = byName(n); return c ? { key: c.key, name: c.name, av: c.av, level: c.level, role: c.role } : null; },
    pick: function (n, level) {
      var all = shuffle(CAST.slice());
      if (level) all.sort(function (a, b) { return (a.level === level ? 0 : 1) - (b.level === level ? 0 : 1); });
      return all.slice(0, Math.max(0, Math.min(n, all.length))).map(function (c) { return c.name; });
    },
    /* force: the big moments (a win) always get a line; the rest only now and then, and not more than one every 5 s */
    say: function (name, event, force) {
      var m = mode(); if (m === 'off') return null;
      var c = byName(name); if (!c) return null;
      var opts = (c.says[event] || []).filter(function (o) { return m === 'lively' || o.sticker; });
      if (!opts.length) return null;
      var now = Date.now();
      if (!force && (now - last < 5000 || Math.random() > c.talk)) return null;
      last = now;
      return opts[Math.floor(Math.random() * opts.length)];
    },
    /* a computer player answers something the player said or sent ({text} or {sticker}): always a line (or a sticker
       when the chatter is "quiet"), nothing when it is "off" */
    reply: function (name, msg) { return this.say(name, 're_' + kindOf(msg || {}), true); },
    mode: mode,
    setMode: function (m) { try { if (m === 'lively') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch (e) { /* storage off */ } },
  };
})();
