/* Royal Club rooms for the plain-HTML games (Chess): the room server address, this device's seat token, the signed-in
   Ambaro account (rooms need a username) and a connection that reconnects to the same seat after a drop.
   Same rules as EKAH's client.js and the React games (src/domain/online.ts). Needs /ekah/config.js loaded first. */
(function () {
  'use strict';
  if (window.RCRoom) return;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage off */ } },
  };
  function serverUrl() {
    const host = location.hostname;
    const testing = host === 'localhost' || host === '127.0.0.1' || host.startsWith('deploy-preview-') || host.includes('--') || host.startsWith('test.');
    let q = testing ? new URLSearchParams(location.search).get('server') : null;
    try {
      if (testing) { if (q === 'off') { sessionStorage.removeItem('rc-server'); q = null; } else if (q) sessionStorage.setItem('rc-server', q); else q = sessionStorage.getItem('rc-server'); }
    } catch (e) { /* storage off */ }
    const url = String(q || window.RC_ROOM_SERVER_URL || '').trim();
    return /^wss?:\/\//.test(url) ? url : '';
  }
  function deviceToken() {
    let t = store.get('rc-token');
    if (!t || !/^[A-Za-z0-9_-]{8,64}$/.test(t)) {
      const b = new Uint8Array(18); crypto.getRandomValues(b);
      t = Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 32);
      store.set('rc-token', t);
    }
    return t;
  }
  function randomPasscode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 10000).padStart(4, '0'); }
  const SB_URL = String(window.RC_SUPABASE_URL || ''), SB_KEY = String(window.RC_SUPABASE_KEY || '');
  const SB_STORE = SB_URL ? 'sb-' + SB_URL.replace(/^https:\/\//, '').split('.')[0] + '-auth-token' : '';
  function readSession() { try { const s = JSON.parse(store.get(SB_STORE) || 'null'); return s && s.access_token ? s : null; } catch (e) { return null; } }
  function roomUser() {
    const s = readSession(), name = store.get('rc-username');
    return s && !(s.user && s.user.is_anonymous) && name && /^[A-Za-z0-9_]{3,16}$/.test(name) ? name : null;
  }
  /** A fresh sign-in token and the username, or null (not signed in, a guest, or no username yet). */
  async function roomAuth() {
    const username = roomUser();
    let s = readSession();
    if (!username || !s) return null;
    if (!s.expires_at || s.expires_at * 1000 < Date.now() + 60000) {
      try {
        const res = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }),
        });
        if (!res.ok) return null;
        const fresh = await res.json();
        if (!fresh.access_token) return null;
        if (!fresh.expires_at && fresh.expires_in) fresh.expires_at = Math.floor(Date.now() / 1000) + fresh.expires_in;
        s = fresh; store.set(SB_STORE, JSON.stringify(fresh));
      } catch (e) { return null; }
    }
    return { token: s.access_token, username };
  }
  /** Invite links point at the public site (inside the app the page is https://localhost). */
  function siteUrl() {
    const set = String(window.RC_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    if (set) return set;
    const isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    return isApp || /\/\/localhost(:\d+)?$/.test(location.origin) || !/^https?:/.test(location.origin) ? 'https://test.royalclubgames.com' : location.origin;
  }
  /**
   * connect({ game, roomKey, first, onState, onError, onGone, onStatus, noLast })
   * noLast: a game by turns (opened with its own turnOpen message), so it is not kept as the last live room.
   * first: the create/join message, or null to rejoin the saved room. Returns { send, leave, close }.
   * A dropped connection reconnects to the same seat (up to 8 tries, backing off).
   */
  /* The last room this device was in, per game, with its passcode (same keys as src/domain/online.ts). If the seat is
     lost (for example the server restarted), the game joins that room again by itself. Kept for 6 hours. */
  const LAST = 'rc-lastroom:';
  function lastRoom(game) {
    try { const v = JSON.parse(store.get(LAST + game) || 'null'); return v && typeof v.code === 'string' && typeof v.pass === 'string' && Date.now() - v.at < 6 * 3600e3 ? v : null; } catch (e) { return null; }
  }
  function saveLast(game, code, pass) { if (code && pass) store.set(LAST + game, JSON.stringify({ code: code, pass: pass, at: Date.now() })); }
  function clearLast(game) { store.del(LAST + game); }

  /* Room chip under the game's name ("ROOM K7QM ▾"): tap for the room code and passcode, with Copy and WhatsApp.
     mountEye(parent, getInfo) adds it once (the name is kept for the games that call it); getInfo() returns
     { code, pass, game } or null (then the chip hides). Call refresh() after a new state. */
  function mountEye(parent, getInfo) {
    if (!parent) return { refresh() {} };
    if (!document.getElementById('rc-eye-css')) {
      const st = document.createElement('style'); st.id = 'rc-eye-css';
      st.textContent = '.rc-eye{position:relative;display:inline-flex;align-self:flex-start}.rc-eye[hidden]{display:none}' +
        '.rc-eye>button{display:inline-flex;align-items:center;gap:4px;margin-top:3px;padding:2px 8px;border-radius:8px;background:rgba(233,196,106,.18);border:1px solid rgba(233,196,106,.55);color:#FFE29A;font:800 10.5px/1.5 "DM Sans",system-ui,sans-serif;letter-spacing:.08em;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
        '.rc-eye>button span{font-size:9px;opacity:.85}' +
        '.rc-eye-pop{position:absolute;top:calc(100% + 10px);left:0;z-index:80;min-width:210px;padding:12px 14px;border-radius:16px;background:linear-gradient(180deg,#fffbf2,#f6e9cf);color:#3a1f0a;border:2px solid #e9c46a;box-shadow:0 10px 26px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:8px;text-align:left;font-family:"Baloo 2",system-ui,sans-serif}' +
        '.rc-eye-pop[hidden]{display:none}' +
        '.rc-eye-pop .r{display:flex;justify-content:space-between;align-items:baseline;gap:14px}.rc-eye-pop small{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#7A5A1C;opacity:1}' +
        '.rc-eye-pop b{font:800 22px/1 "Baloo 2",system-ui,sans-serif;letter-spacing:.14em}.rc-eye-pop .bt{display:flex;gap:8px}' +
        '.rc-eye-pop .bt button{flex:1;height:34px;border:0;border-radius:12px;font-weight:800;cursor:pointer;background:#0e3f31;color:#fff8ea}.rc-eye-pop .bt button+button{background:#25a244}';
      document.head.appendChild(st);
    }
    const wrap = document.createElement('span'); wrap.className = 'rc-eye';
    const btn = document.createElement('button'); btn.type = 'button';
    const pop = document.createElement('div'); pop.className = 'rc-eye-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Room details');
    wrap.appendChild(btn); wrap.appendChild(pop); parent.appendChild(wrap);
    const text = (i) => 'Join my Ambaro ' + i.game + ' room!\nRoom code: ' + i.code + '\nPasscode: ' + i.pass + (i.path ? '\nTap to join: ' + siteUrl() + i.path + '?room=' + encodeURIComponent(i.code) + '&pass=' + encodeURIComponent(i.pass) : '');
    const paint = () => {
      const i = getInfo();
      wrap.hidden = !i;
      if (!i) { pop.hidden = true; return; }
      btn.innerHTML = 'ROOM ' + String(i.code).replace(/[^A-Z0-9]/gi, '') + ' <span aria-hidden="true">▾</span>';
      btn.setAttribute('aria-label', 'Room ' + i.code + '. Show the code and passcode');
      pop.innerHTML = '<div class="r"><small>Room code</small><b></b></div><div class="r"><small>Passcode</small><b></b></div><div class="bt"><button type="button" data-a="copy">Copy</button><button type="button" data-a="wa">WhatsApp</button></div>';
      const bs = pop.querySelectorAll('b'); bs[0].textContent = i.code; bs[1].textContent = i.pass;
    };
    btn.addEventListener('click', () => { paint(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('button'); const i = getInfo(); if (!b || !i) return;
      if (b.dataset.a === 'copy') { try { navigator.clipboard.writeText(text(i)).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); }, () => {}); } catch (x) { /* no clipboard */ } }
      else { const url = 'https://wa.me/?text=' + encodeURIComponent(text(i)); const app = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); if (app) (window.rcInLayer ? window.top : window).location.href = url; else { const w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url; } }
    });
    document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !wrap.contains(e.target)) pop.hidden = true; });
    paint();
    return { refresh: paint };
  }

  function connect(o) {
    let ws = null, live = true, tries = 0, timer = 0, joined = false, rejoin = null;
    const api = {};
    function open() {
      const url = serverUrl();
      if (!url) { o.onError && o.onError('Online rooms are not switched on for this version yet.', true); return; }
      if (window.rcUpdate && window.rcUpdate.must()) { window.rcUpdate.showMust(); o.onError && o.onError('Please update Ambaro to play in online rooms.', true); return; }
      o.onStatus && o.onStatus(tries ? 'reconnecting' : 'connecting');
      ws = new WebSocket(url);
      ws.onopen = () => {
        tries = 0;
        const code = store.get(o.roomKey);
        var av = window.rcAvatars ? window.rcAvatars.mine() : undefined;
        ws.send(JSON.stringify(Object.assign({}, code ? { t: 'hello', game: o.game, code, token: deviceToken() } : o.first, av ? { av: av } : {})));
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m && m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
        if (m && m.t === 'hold') { if (window.rcHold) window.rcHold.update(m); return; }   // after a server update (rc-chat.js)
        if (o.onMessage) o.onMessage(m);              // every message (room chat listens here)
        if (m.t === 'state') {
          if (m.game !== o.game) return;
          joined = true; rejoin = null; store.set(o.roomKey, m.code); if (!o.noLast) saveLast(o.game, m.code, m.passcode); o.onStatus && o.onStatus('online'); o.onState(m);
        } else if (m.t === 'none') {
          store.del(o.roomKey);
          const last = o.noLast ? null : lastRoom(o.game);
          if (o.first && !joined) ws.send(JSON.stringify(o.first));
          else if (last && rejoin === null) {            // our seat was lost: join the same room again with its code and passcode
            rejoin = last.code;
            o.onStatus && o.onStatus('reconnecting');
            roomAuth().then((me) => {
              if (!me || !ws || ws.readyState !== 1) { live = false; try { ws.close(); } catch (x) { /* closed */ } o.onGone && o.onGone(); return; }
              ws.send(JSON.stringify({ t: 'join', game: o.game, code: last.code, passcode: last.pass, token: deviceToken(), name: me.username, auth: me.token, av: window.rcAvatars ? window.rcAvatars.mine() : undefined }));
            });
          } else { live = false; ws.close(); o.onGone && o.onGone(); }
        } else if (m.t === 'err') {
          if (rejoin !== null) {
            const code = rejoin; rejoin = null; clearLast(o.game); live = false; ws.close();
            o.onError && o.onError(m.closed ? String(m.msg) : 'Room ' + code + ' has ended (everyone left, or the server restarted). Create a new room to play again.', true, false);
            return;
          }
          if (!joined) { live = false; ws.close(); }
          o.onError && o.onError(m.msg, !joined, !!m.auth);
        } else if (m.t === 'left') { store.del(o.roomKey); clearLast(o.game); }
      };
      ws.onclose = () => {
        if (!live) return;
        if (!store.get(o.roomKey)) { if (!joined) o.onError && o.onError('Could not reach the room server. Try again in a moment.', true); return; }
        tries++;
        if (tries > 8) { o.onError && o.onError('Connection lost', true); o.onGone && o.onGone(); return; }
        o.onStatus && o.onStatus('reconnecting');
        timer = setTimeout(() => live && open(), Math.min(8000, 700 * Math.pow(2, tries)));
      };
    }
    api.send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
    api.leave = () => {
      live = false; clearTimeout(timer); if (window.rcHold) window.rcHold.clear();
      api.send({ t: 'leave' }); store.del(o.roomKey); clearLast(o.game);
      setTimeout(() => { try { ws.close(); } catch (e) { /* closed */ } }, 150);
    };
    api.close = () => { live = false; clearTimeout(timer); if (window.rcHold) window.rcHold.clear(); try { ws.close(); } catch (e) { /* closed */ } };
    open();
    return api;
  }
  window.RCRoom = { serverUrl, deviceToken, randomPasscode, roomUser, roomAuth, siteUrl, connect, lastRoom, saveLast, clearLast, mountEye, saved: (k) => store.get(k), SIGNIN_URL: '/?signin=rooms' };
})();
