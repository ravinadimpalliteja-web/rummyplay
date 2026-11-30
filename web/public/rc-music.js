/* Royal Club background music (optional, off by default: Settings › Music, localStorage rc-music = "on").
   Made in the browser, no music files: a tanpura drone (Pa Sa Sa Sa, the four strings plucked in turn) and short
   sitar-like phrases in Raag Bhupali (Sa Re Ga Pa Dha) with a gentle slide between notes. Plucked strings use
   Karplus-Strong synthesis. Home gets the drone and a phrase every few seconds; the games get a quieter drone and a
   rare phrase, so the game sounds stay in front. Starts after the first tap (browsers only allow sound then), goes
   quiet when the app is in the background. window.rcMusic.set(true / false) switches it at once. */
(function () {
  'use strict';
  if (window.rcMusic) return;
  var KEY = 'rc-music', SR = 22050;
  var ac = null, master = null, echo = null, running = false, timers = [], cache = {};
  var on = function () { try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } };
  /* Sa = D (146.8 Hz). Drone strings and the Bhupali scale over two octaves. */
  var SA = 146.83;
  var DRONE = [SA * 3 / 4 / 2 * 2, SA, SA, SA / 2];               // Pa (low), Sa, Sa, Sa (low)
  var SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3].map(function (r) { return SA * 2 * r; });

  /* a plucked string: noise shaped by a short delay line that loses its brightness as it rings (Karplus-Strong) */
  function pluck(freq, secs, bright) {
    var k = Math.round(freq) + ':' + secs + ':' + bright;
    if (cache[k]) return cache[k];
    var n = Math.floor(SR * secs), N = Math.max(2, Math.round(SR / freq)), buf = ac.createBuffer(1, n, SR), d = buf.getChannelData(0);
    var line = new Float32Array(N), i;
    for (i = 0; i < N; i++) line[i] = (Math.random() * 2 - 1) * (i < N * bright ? 1 : .4);
    var p = 0, decay = 0.9965, prev = 0;
    for (i = 0; i < n; i++) {
      var cur = line[p], nxt = line[(p + 1) % N];
      var v = decay * 0.5 * (cur + nxt);
      line[p] = v; d[i] = cur * (i < 60 ? i / 60 : 1);
      prev = v; p = (p + 1) % N;
    }
    cache[k] = buf; return buf;
  }
  function play(freq, when, vol, secs, slideTo) {
    var src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = pluck(freq, secs || 3, .9);
    if (slideTo) { src.playbackRate.setValueAtTime(1, when + 0.18); src.playbackRate.linearRampToValueAtTime(slideTo / freq, when + 0.42); }   // meend
    g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0005, when + (secs || 3));
    src.connect(g); g.connect(master); g.connect(echo);
    src.start(when); src.stop(when + (secs || 3) + 0.05);
  }
  function scene() { return location.pathname === '/' && document.querySelector('.rx') && !document.querySelector('.al-page, .ld-screen, .sl-mode') ? 'home' : 'game'; }

  /* the drone: Pa Sa Sa Sa, round and round, slow and steady */
  var droneAt = 0, droneStep = 0;
  function droneTick() {
    if (!running) return;
    var t = ac.currentTime, quiet = scene() === 'game';
    if (droneAt < t) droneAt = t + 0.05;
    while (droneAt < t + 1.5) {
      play(DRONE[droneStep % 4], droneAt, (quiet ? 0.22 : 0.32) * (droneStep % 4 === 0 ? 0.9 : 1), 4.5);
      droneAt += droneStep % 4 === 3 ? 1.6 : 1.15; droneStep++;
    }
    timers.push(setTimeout(droneTick, 700));
  }
  /* a short phrase: a few notes up or down the scale, the last one held with a slide */
  function phrase() {
    if (!running) return;
    var home = scene() === 'home';
    if (home || Math.random() < 0.35) {
      var t = ac.currentTime + 0.1, at = 2 + Math.floor(Math.random() * 4), len = 3 + Math.floor(Math.random() * 4), dir = Math.random() < 0.5 ? 1 : -1;
      for (var i = 0; i < len; i++) {
        var idx = Math.max(0, Math.min(SCALE.length - 1, at + i * dir + (Math.random() < 0.25 ? dir : 0)));
        var last = i === len - 1, f = SCALE[idx];
        play(f, t, home ? 0.5 : 0.3, last ? 3.2 : 1.6, last && Math.random() < 0.6 ? SCALE[Math.max(0, idx - dir)] : 0);
        t += last ? 0 : (0.32 + Math.random() * 0.22);
      }
    }
    timers.push(setTimeout(phrase, (home ? 5000 : 12000) + Math.random() * 5000));
  }
  function start() {
    if (running || !on() || document.hidden) return;
    try {
      if (!ac) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC(); master = ac.createGain(); master.gain.value = 0;
        var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
        master.connect(lp); lp.connect(ac.destination);
        echo = ac.createDelay(1); echo.delayTime.value = 0.29;          // a little room around the strings
        var fb = ac.createGain(); fb.gain.value = 0.28; var eg = ac.createGain(); eg.gain.value = 0.35;
        echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(lp);
      }
      if (ac.state === 'suspended') ac.resume();
      running = true;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(master.gain.value, ac.currentTime);
      master.gain.linearRampToValueAtTime(0.16, ac.currentTime + 2.5);   // fade in
      droneTick(); timers.push(setTimeout(phrase, 2500));
    } catch (e) { running = false; }
  }
  function stop() {
    running = false; timers.forEach(clearTimeout); timers = [];
    if (ac && master) { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(master.gain.value, ac.currentTime); master.gain.linearRampToValueAtTime(0, ac.currentTime + 0.6); }
  }
  window.rcMusic = {
    set: function (v) { try { if (v) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch (e) { /* storage off */ } if (v) start(); else stop(); },
    on: on,
  };
  document.addEventListener('pointerdown', start, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  window.addEventListener('pagehide', stop);
})();
