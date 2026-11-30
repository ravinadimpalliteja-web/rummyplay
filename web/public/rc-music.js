/* Royal Club background music (optional, off by default: Settings › Music, localStorage rc-music = "on").
   Made in the browser, no music files: a slow sitar melody in Raag Yaman (a composed tune, about 46 beats a minute,
   with a slide into the long notes), a soft, very slow tabla-like beat (a low "dha" thump and a light "na" tap) and a
   quiet tanpura drone. Plucked strings use Karplus-Strong synthesis. In the games everything is softer so the game
   sounds stay in front. Starts after the first tap (browsers only allow sound then), goes quiet when the app is in
   the background. window.rcMusic.set(true / false) switches it at once.
   window.rcMusicScore.loop(ac, out, echo, at, quiet) schedules one pass of the tune (also used to render samples). */
(function () {
  'use strict';
  if (window.rcMusic) return;
  var KEY = 'rc-music', PSR = 22050;
  var BEAT = 1.3;                                                   // seconds per beat: very slow
  var SA = 293.66;                                                  // Sa = D
  var R = { 'N.': 15 / 16, S: 1, R: 9 / 8, G: 5 / 4, M: 45 / 32, P: 3 / 2, D: 5 / 3, N: 15 / 8, "S'": 2 };
  /* the tune: [note, beats, slide to] — Raag Yaman, ascending Ni Re Ga, Ma (tivra) Pa, resting on Sa */
  var TUNE = [
    ['N.', 1], ['R', 1], ['G', 2, 'R'],
    ['R', 1], ['S', 3],
    ['G', 1], ['M', 1], ['P', 2],
    ['M', 1], ['G', 1], ['R', 2, 'S'],
    ['G', 1], ['M', 1], ['D', 1], ['N', 1],
    ["S'", 3, 'N'], ['-', 1],
    ['N', 1], ['D', 1], ['P', 2],
    ['M', 1], ['G', 1], ['R', 1], ['S', 3], ['-', 2],
  ];
  var LOOP_BEATS = TUNE.reduce(function (n, x) { return n + x[1]; }, 0);
  var cache = {};

  /* a plucked string: noise shaped by a short delay line that loses its brightness as it rings (Karplus-Strong) */
  function pluck(ac, freq, secs) {
    var k = Math.round(freq * 10) + ':' + secs;
    if (cache[k]) return cache[k];
    var n = Math.floor(PSR * secs), N = Math.max(2, Math.round(PSR / freq)), buf = ac.createBuffer(1, n, PSR), d = buf.getChannelData(0);
    var line = new Float32Array(N), i, p = 0;
    for (i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
    for (i = 0; i < n; i++) {
      var cur = line[p];
      line[p] = 0.9972 * 0.5 * (cur + line[(p + 1) % N]);
      d[i] = cur * (i < 40 ? i / 40 : 1);
      p = (p + 1) % N;
    }
    cache[k] = buf; return buf;
  }
  function string(ac, out, echo, freq, when, vol, secs, slideTo) {
    var src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = pluck(ac, freq, secs);
    if (slideTo) {                                                  // meend: a slow slide near the end of the note
      src.playbackRate.setValueAtTime(1, when + secs * 0.45);
      src.playbackRate.linearRampToValueAtTime(slideTo / freq, when + secs * 0.75);
    }
    g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0005, when + secs);
    src.connect(g); g.connect(out); if (echo) g.connect(echo);
    src.start(when); src.stop(when + secs + 0.05);
  }
  /* the slow beat: "dha" (a low thump with a tap) and "na" (a light tap) */
  function drum(ac, out, when, kind, vol) {
    if (kind === 'dha') {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(92, when); o.frequency.exponentialRampToValueAtTime(56, when + 0.45);
      g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vol, when + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, when + 1.0);
      o.connect(g); g.connect(out); o.start(when); o.stop(when + 1.05);
    }
    var t = ac.createOscillator(), tg = ac.createGain();
    t.type = 'sine'; t.frequency.setValueAtTime(kind === 'dha' ? 440 : 520, when);
    tg.gain.setValueAtTime(0.0001, when); tg.gain.exponentialRampToValueAtTime(vol * (kind === 'dha' ? 0.35 : 0.45), when + 0.005); tg.gain.exponentialRampToValueAtTime(0.0005, when + 0.3);
    t.connect(tg); tg.connect(out); t.start(when); t.stop(when + 0.32);
  }
  /** One pass of the tune from `at`, with its beat and drone. Returns its length in seconds. */
  function loop(ac, out, echo, at, quiet) {
    var mv = quiet ? 0.32 : 0.6, dv = quiet ? 0.18 : 0.3, tv = quiet ? 0.1 : 0.16, t = at;
    TUNE.forEach(function (x) {
      var len = x[1] * BEAT;
      if (x[0] !== '-') {
        var f = SA * R[x[0]];
        string(ac, out, echo, f, t, mv, len + 1.4, x[2] ? SA * R[x[2]] : 0);
        string(ac, out, null, f * 2, t + 0.03, mv * 0.08, len + 0.8);   // sympathetic strings ringing an octave up
      }
      t += len;
    });
    for (var b = 0; b < LOOP_BEATS; b += 4) {                       // very slow: dha on beat 1, na on beat 3 of each four
      drum(ac, out, at + b * BEAT, 'dha', dv);
      if (b + 2 < LOOP_BEATS) drum(ac, out, at + (b + 2) * BEAT, 'na', dv);
    }
    var pa = SA * 3 / 4 / 2, sa = SA / 2, low = SA / 4, steps = [pa, sa, sa, low];
    for (var s = 0, dt = 0; dt < LOOP_BEATS * BEAT; s++) {          // tanpura: Pa Sa Sa Sa, softly underneath
      string(ac, out, null, steps[s % 4], at + dt, tv, 5);
      dt += s % 4 === 3 ? BEAT * 1.6 : BEAT * 1.1;
    }
    return LOOP_BEATS * BEAT;
  }
  window.rcMusicScore = { loop: loop, beat: BEAT };

  var ac = null, master = null, echo = null, running = false, timer = 0, nextAt = 0;
  var on = function () { try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } };
  function quiet() { return !(location.pathname === '/' && document.querySelector('.rx') && !document.querySelector('.al-page, .ld-screen, .sl-mode')); }
  function tick() {                                                 // keep one pass scheduled ahead
    if (!running) return;
    if (nextAt < ac.currentTime + 2) {
      if (nextAt < ac.currentTime) nextAt = ac.currentTime + 0.2;
      nextAt += loop(ac, master, echo, nextAt, quiet());
    }
    timer = setTimeout(tick, 1000);
  }
  function start() {
    if (running || !on() || document.hidden) return;
    try {
      if (!ac) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC(); master = ac.createGain(); master.gain.value = 0;
        var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
        master.connect(lp); lp.connect(ac.destination);
        echo = ac.createDelay(1.5); echo.delayTime.value = 0.42;           // a little room around the sitar
        var fb = ac.createGain(); fb.gain.value = 0.25; var eg = ac.createGain(); eg.gain.value = 0.3;
        echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(lp);
      }
      if (ac.state === 'suspended') ac.resume();
      running = true; nextAt = 0;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(master.gain.value, ac.currentTime);
      master.gain.linearRampToValueAtTime(0.18, ac.currentTime + 3);       // fade in
      tick();
    } catch (e) { running = false; }
  }
  function stop() {
    running = false; clearTimeout(timer);
    if (ac && master) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(master.gain.value, ac.currentTime); master.gain.linearRampToValueAtTime(0, ac.currentTime + 0.6); }
    var old = ac;                                                   // close it, dropping the notes scheduled ahead; a fresh one starts next time
    if (old) setTimeout(function () { if (!running && old === ac) { try { old.close(); } catch (e) { /* closed */ } ac = null; } }, 700);
  }
  window.rcMusic = {
    set: function (v) { try { if (v) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch (e) { /* storage off */ } if (v) start(); else stop(); },
    on: on,
  };
  document.addEventListener('pointerdown', start, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  window.addEventListener('pagehide', stop);
})();
