/* Ambaro room chat: text messages and elephant stickers between the players in one room (Ludo, Snakes & Ladders,
   EKAH, Chess). One widget for every game, React or plain HTML:

     const chat = window.rcChat.mount({ parent, send, mySeat, game });
       parent  element the chat button goes into (the game's top bar)
       send    function (msg) that sends a message to the room server ({t:'say', text|sticker, av})
       mySeat  function () -> this player's seat number (to tell own messages apart)
       show    optional function (msg) -> true when the game showed it next to the sender's seat (no top pop-up)
       anchor  optional function (seat) -> the element of that player's seat; the message then appears as a bubble
               beside it (plain-HTML games), instead of the pop-up at the top
       dock    optional element at the bottom of the table: a wide "Chat" and a wide "Stickers" button go into it
               (instead of the chat icon in the top bar). Stickers open their own panel; one tap sends and closes it.
       emojis  optional list of emojis shown in a row in the chat box (tap to add to the message). Snakes puts 🐍 🪜 first.
       phrases optional ready-made phrases shown in the chat box (only against the computer; rooms have none)
   Long-press any element marked data-rcc-quick (your own avatar) for your 5 most-used stickers.
   In the chat sheet, "⋯" next to a player's name: Mute (this room), Block (every room, kept with the account) or Report.
   Against the computer it is just "Mute".
     chat.receive(m)   pass every {t:'say'} and {t:'sayLog'} message from the server
     chat.setVisible(b) show the chat button only while in a room
     chat.destroy()

   The server checks every message (length, stickers, the word filter and a rate limit, server/hub.js roomSay); bad words
   are also masked here (rc-filter.js), so messages against the computer are covered too.
   Stickers: /stickers/<name>.webp (the user's two Ambaro elephant sheets, 30 stickers, most-used order). */
(function () {
  'use strict';
  if (window.rcChat) return;
  const STICKERS = [
    ['laugh', 'Laughing'], ['love', 'Love'], ['thumbsup', 'Thumbs up'], ['clap', 'Clapping'], ['lucky6', 'Lucky six!'],
    ['winner', 'Winner'], ['gg', 'Good game'], ['oops', 'Oops'], ['shock', 'Shocked'], ['angry', 'Angry'],
    ['cool', 'Cool'], ['wink', 'Wink'], ['party', 'Party'], ['king', 'King of the table'], ['hurry', 'Hurry up!'],
    ['think', 'Thinking'], ['cry', 'Crying'], ['please', 'Please'], ['plotting', 'Plotting'], ['revenge', 'Revenge is coming'],
    ['goodluck', 'Good luck'], ['shy', 'Shy'], ['eyeroll', 'Eye roll'], ['mindblown', 'Mind blown'], ['dance', 'Dance'],
    ['kiss', 'Kiss'], ['hug', 'Big hug'], ['sleep', 'Sleepy'], ['namaste', 'Namaste'], ['hi', 'Hi!'],
  ];
  const LABEL = Object.fromEntries(STICKERS);
  const BASE_EMOJIS = ['😂', '😮', '👏', '🎉', '🙏', '🔥', '😢', '👍', '😎', '❤️'];
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const src = (k) => '/stickers/' + k + '.webp';
  const av = () => (window.rcAvatars ? window.rcAvatars.mine() : null);
  const avSvg = (id, size) => (window.rcAvatars && id ? window.rcAvatars.svg(id, size) : '');


  /* Safety (Play Store): block and report players. Blocked names are kept on this device (rc-blocked) and, for
     signed-in accounts, in Supabase (player_blocks) so they follow the account. Their chat and stickers never show.
     Reports go to the private player_reports table (signed-in accounts only, 10 a day). The React Profile page uses
     window.rcSafety too (Blocked players list). */
  const safety = (function () {
    const KEY = 'rc-blocked';
    const norm = (n) => String(n || '').trim().toLowerCase();
    const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } };
    const write = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 500))); } catch (e) { /* storage off */ } try { window.dispatchEvent(new Event('rc-blocked')); } catch (e) { /* old browser */ } };
    const cfg = () => { const url = String(window.RC_SUPABASE_URL || ''), key = String(window.RC_SUPABASE_KEY || ''); return { url, key, store: url ? 'sb-' + url.replace(/^https:\/\//, '').split('.')[0] + '-auth-token' : '' }; };
    function session() { const c = cfg(); try { const x = JSON.parse(localStorage.getItem(c.store) || 'null'); return x && x.access_token ? x : null; } catch (e) { return null; } }
    const signedIn = () => { const x = session(); return !!(x && !(x.user && x.user.is_anonymous)); };
    function token() {
      const c = cfg(), x = session();
      if (!c.url || !c.key || !x || (x.user && x.user.is_anonymous)) return Promise.resolve(null);
      if (x.expires_at && x.expires_at * 1000 > Date.now() + 60000) return Promise.resolve(x.access_token);
      return fetch(c.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: x.refresh_token }) })
        .then((r) => (r.ok ? r.json() : null))
        .then((n) => {
          if (!n || !n.access_token) return null;
          if (!n.expires_at && n.expires_in) n.expires_at = Math.floor(Date.now() / 1000) + n.expires_in;
          try { localStorage.setItem(c.store, JSON.stringify(n)); } catch (e) { /* storage off */ }
          return n.access_token;
        }).catch(() => null);
    }
    function rpc(name, args) {
      const c = cfg();
      return token().then((t) => (t ? fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
        .then((r) => (r.ok ? r.json().catch(() => true) : null)) : null)).catch(() => null);
    }
    return {
      list: () => read(),
      isBlocked: (name) => !!name && read().includes(norm(name)),
      signedIn,
      block(name) { const n = norm(name); if (!n) return Promise.resolve(false); const l = read().filter((x) => x !== n); l.unshift(n); write(l); return rpc('block_player', { p_username: n }).then(() => true); },
      unblock(name) { const n = norm(name); write(read().filter((x) => x !== n)); return rpc('unblock_player', { p_username: n }).then(() => true); },
      /** Merge the account's blocks into this device's list (after sign-in / on Profile). */
      sync() { return rpc('my_blocks', {}).then((l) => { if (!Array.isArray(l)) return read(); const m = read(); l.map(norm).forEach((n) => { if (!m.includes(n)) m.push(n); }); write(m); return m; }); },
      /** Resolves to 'OK', 'SIGN_IN', 'LIMIT' or null (no connection). */
      report(name, reason, note, game, room, chat) {
        if (!signedIn()) return Promise.resolve('SIGN_IN');
        return rpc('report_player', { p_name: String(name || ''), p_reason: reason, p_note: note || '', p_game: game || '', p_room: room || '', p_chat: chat || [] });
      },
    };
  })();
  window.rcSafety = safety;
  /* the room this device joined last (rc-room.js / online.ts keep rc-lastroom:<game>), for the report */
  function lastRoom() {
    let best = { game: '', code: '', at: 0 };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.indexOf('rc-lastroom:') !== 0) continue;
        const v = JSON.parse(localStorage.getItem(k) || 'null');
        if (v && typeof v.code === 'string' && v.at > best.at) best = { game: k.slice(12), code: v.code, at: v.at };
      }
    } catch (e) { /* storage off */ }
    return best;
  }
  const REASONS = [['language', 'Bad language'], ['bullying', 'Bullying or hate'], ['cheating', 'Cheating or quitting on purpose'], ['spam', 'Spam or ads'], ['other', 'Something else']];

  function css() {
    if (document.getElementById('rc-chat-css')) return;
    const st = document.createElement('style'); st.id = 'rc-chat-css';
    st.textContent = [
      '.rcc-btn{position:relative;width:40px;height:40px;border-radius:14px;border:1.5px solid rgba(233,196,106,.55);background:rgba(0,0,0,.3);color:#FFE29A;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none}',
      '.rcc-btn[hidden]{display:none}',
      '.rcc-badge{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e53935;color:#fff;font:800 11px/18px system-ui,sans-serif;text-align:center}',
      '.rcc-scrim{position:fixed;inset:0;z-index:2147482000;background:rgba(4,12,9,.45);display:flex;align-items:flex-end;justify-content:center}',
      '.rcc-sheet{width:min(100%,480px);max-height:min(78svh,620px);display:flex;flex-direction:column;border-radius:24px 24px 0 0;background:linear-gradient(180deg,#145a40,#0a2f22);border-top:2px solid #E9C46A;color:#FFF8EA;font-family:"Baloo 2",system-ui,sans-serif;padding-bottom:var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px));animation:rcc-up .22s ease-out}',
      '@keyframes rcc-up{from{transform:translateY(30px);opacity:0}}',
      '.rcc-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px 6px}',
      '.rcc-head b{font-size:18px}.rcc-head button{width:36px;height:36px;border-radius:12px;border:0;background:rgba(0,0,0,.25);color:#FFE29A;font:700 20px/1 sans-serif;cursor:pointer}',
      '.rcc-note{margin:0 16px 4px;font-size:12px;opacity:.7}',
      '.rcc-list{flex:1;min-height:120px;overflow-y:auto;padding:6px 12px 10px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}',
      '.rcc-empty{margin:auto;text-align:center;opacity:.7;font-size:14px}',
      '.rcc-msg{display:flex;align-items:flex-end;gap:8px;max-width:88%}',
      '.rcc-msg.me{align-self:flex-end;flex-direction:row-reverse}',
      '.rcc-av{flex:none;width:30px;height:30px;border-radius:50%;overflow:hidden;line-height:0;background:#0b3b2d;display:flex;align-items:center;justify-content:center;font-weight:800;color:#E9C46A}',
      '.rcc-bub{padding:7px 11px;border-radius:16px 16px 16px 4px;background:rgba(255,248,234,.12);font-size:15px;line-height:1.3;word-break:break-word}',
      '.rcc-msg.me .rcc-bub{border-radius:16px 16px 4px 16px;background:#E9C46A;color:#2A1605}',
      '.rcc-bub small{display:block;font-size:11px;font-weight:800;opacity:.75;margin-bottom:1px}',
      '.rcc-bub.stk{background:none!important;padding:0}.rcc-bub.stk img{width:92px;height:92px;display:block}',
      '.rcc-tray{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:8px 10px;border-top:1px solid rgba(233,196,106,.25);max-height:190px;overflow-y:auto}',
      '.rcc-tray[hidden]{display:none}',
      '.rcc-tray button{border:0;background:none;padding:2px;border-radius:12px;cursor:pointer}.rcc-tray button:active{background:rgba(255,255,255,.12)}',
      '.rcc-tray img{width:100%;aspect-ratio:1;display:block}',
      '.rcc-bar{display:flex;gap:8px;align-items:center;padding:8px 12px 12px;border-top:1px solid rgba(233,196,106,.25)}',
      '.rcc-bar input{flex:1;min-width:0;height:42px;border-radius:21px;border:1.5px solid rgba(233,196,106,.5);background:rgba(0,0,0,.3);color:#FFF8EA;padding:0 14px;font:600 15px system-ui,sans-serif;-webkit-user-select:text;user-select:text}',
      '.rcc-bar button{flex:none;height:42px;min-width:42px;border-radius:21px;border:0;cursor:pointer;font:800 15px "Baloo 2",system-ui,sans-serif}',
      '.rcc-ele{background:rgba(0,0,0,.3);color:#fff;font-size:20px!important;border:1.5px solid rgba(233,196,106,.5)!important}.rcc-ele[aria-pressed="true"]{background:#E9C46A}',
      '.rcc-send{padding:0 16px;background:linear-gradient(180deg,#FFE29A,#E9C46A);color:#2A1605}',
      '.rcc-err{margin:0 14px 6px;color:#ffb4a8;font-size:13px;min-height:0}',
      '.rcc-pop{position:fixed;left:50%;top:calc(64px + var(--safe-area-inset-top,env(safe-area-inset-top,0px)));transform:translateX(-50%);z-index:2147481000;display:flex;align-items:center;gap:8px;max-width:min(92vw,420px);padding:8px 14px 8px 8px;border-radius:22px;background:rgba(6,30,22,.92);border:1.5px solid #E9C46A;color:#FFF8EA;font:700 14px "Baloo 2",system-ui,sans-serif;box-shadow:0 8px 20px rgba(0,0,0,.4);animation:rcc-pop .25s ease-out;pointer-events:none}',
      '.rcc-pop.stk{padding:4px 14px 4px 6px}.rcc-pop img{width:84px;height:84px;animation:rcc-bounce .6s ease-out}',
      '.rcc-pop span{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
      '@keyframes rcc-pop{from{transform:translate(-50%,-12px) scale(.9);opacity:0}}',
      '@keyframes rcc-bounce{0%{transform:scale(.4)}60%{transform:scale(1.12)}100%{transform:scale(1)}}',
      '.rcc-seatbub{position:fixed;z-index:2147481500;max-width:min(70vw,260px);padding:6px 11px;border-radius:14px;background:#fffaf0;color:#14251c;font:700 13.5px/1.25 "Baloo 2",system-ui,sans-serif;box-shadow:0 6px 16px rgba(0,0,0,.4);pointer-events:none;animation:rcc-pop .22s ease-out;word-break:break-word}',
      '.rcc-seatbub:after{content:"";position:absolute;left:var(--tail,20px);width:10px;height:10px;margin-left:-5px;background:#fffaf0;transform:rotate(45deg)}',
      '.rcc-seatbub.down:after{top:-4px}.rcc-seatbub.up:after{bottom:-4px}',
      '.rcc-seatbub.stk{padding:3px 5px;background:#fffaf0}.rcc-seatbub.stk img{width:70px;height:70px;display:block;animation:rcc-bounce .6s ease-out}',
      '.rcc-mute{margin-left:8px;border:0;border-radius:99px;padding:0 7px;font:700 10px system-ui,sans-serif;background:rgba(255,255,255,.18);color:inherit;cursor:pointer;vertical-align:1px}',
      '.rcc-menu{position:fixed;z-index:2147483000;min-width:210px;max-width:min(86vw,280px);border-radius:14px;overflow:hidden;background:#fffaf0;color:#24180a;box-shadow:0 12px 28px rgba(0,0,0,.45);font-family:"Baloo 2",system-ui,sans-serif;animation:rcc-pop .16s ease-out}',
      '.rcc-menu button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #eee1c4;background:none;padding:10px 14px;font:800 14.5px/1.2 "Baloo 2",system-ui,sans-serif;color:inherit;cursor:pointer;min-height:44px}',
      '.rcc-menu button:last-child{border-bottom:0}.rcc-menu button i{display:block;font-style:normal;font-weight:600;font-size:12px;color:#7a6c52}',
      '.rcc-menu button.bad{color:#b3261e}',
      '.rcc-rep{position:fixed;inset:0;z-index:2147483100;background:rgba(4,12,9,.5);display:flex;align-items:flex-end;justify-content:center}',
      '.rcc-rep form{width:min(100%,480px);max-height:92svh;overflow-y:auto;background:#fffaf0;color:#24180a;border-radius:22px 22px 0 0;padding:16px 16px calc(16px + var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)));font-family:"Baloo 2",system-ui,sans-serif;animation:rcc-up .2s ease-out}',
      '.rcc-rep h3{margin:0 0 2px;font-size:19px}.rcc-rep p{margin:0 0 10px;color:#6b5d45;font-size:13.5px}',
      '.rcc-rep label.o{display:flex;align-items:center;gap:10px;min-height:44px;border:1.5px solid #e6d6b2;border-radius:12px;padding:6px 12px;margin:6px 0;font-weight:800;cursor:pointer}',
      '.rcc-rep label.o:has(input:checked){border-color:#145a40;background:#e6f2eb}.rcc-rep input[type=radio],.rcc-rep input[type=checkbox]{width:18px;height:18px;accent-color:#145a40;flex:none}',
      '.rcc-rep textarea{width:100%;box-sizing:border-box;min-height:64px;border:1.5px solid #e6d6b2;border-radius:12px;padding:8px 10px;font:600 16px system-ui,sans-serif;background:#fff;color:#24180a;resize:vertical;-webkit-user-select:text;user-select:text}',
      '.rcc-rep label.c{display:flex;align-items:center;gap:10px;min-height:40px;font-weight:800;margin:6px 0}',
      '.rcc-rep .row{display:flex;gap:10px;margin-top:8px}.rcc-rep .row button{flex:1;min-height:46px;border-radius:23px;font:900 15px "Baloo 2",system-ui,sans-serif;cursor:pointer}',
      '.rcc-rep .go{border:0;background:linear-gradient(180deg,#FFE29A,#D9A441);color:#2A1605}.rcc-rep .no{border:1.5px solid #c9b48a;background:none;color:#5b4a2c}',
      '.rcc-rep .msg{color:#b3261e;font-weight:700;min-height:0;margin:6px 0 0}',
      '.rcc-quick{position:fixed;z-index:2147482500;display:flex;gap:4px;padding:6px;border-radius:18px;background:rgba(6,30,22,.95);border:1.5px solid #E9C46A;box-shadow:0 10px 24px rgba(0,0,0,.45);animation:rcc-pop .18s ease-out}',
      '.rcc-quick button{border:0;background:none;padding:2px;border-radius:12px;cursor:pointer}.rcc-quick button:active{background:rgba(255,255,255,.15)}.rcc-quick img{width:46px;height:46px;display:block}',
      '.rc-dock{display:flex;gap:10px;padding:8px 2px calc(6px + var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)));flex:none}',
      '.rc-dock:not(:has(>:not([hidden]))){display:none}',
      '.rcc-pill{flex:1;position:relative;height:44px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:16px;border:1.5px solid rgba(233,196,106,.55);background:rgba(0,0,0,.3);color:#FFE29A;font:800 15px "Baloo 2",system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.3);-webkit-tap-highlight-color:transparent}',
      '.rcc-pill:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(0,0,0,.3)}.rcc-pill[hidden]{display:none}.rcc-pill svg{flex:none}',
      '.rcc-pill .rcc-badge{top:-6px;right:-4px}',
      '.rcc-stk-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:6px 12px 16px;overflow-y:auto;overscroll-behavior:contain}',
      '.rcc-stk-grid button{aspect-ratio:1;border-radius:14px;border:1.5px solid transparent;background:rgba(0,0,0,.22);padding:3px;cursor:pointer}',
      '.rcc-stk-grid button:active{border-color:#E9C46A;background:rgba(233,196,106,.16);transform:scale(.96)}',
      '.rcc-stk-grid img{width:100%;height:100%;object-fit:contain;display:block}',
      '.rcc-chips{display:flex;gap:6px;padding:8px 12px 0;overflow-x:auto;scrollbar-width:none;flex:none}.rcc-chips::-webkit-scrollbar{display:none}',
      '.rcc-chips button{flex:none;height:36px;min-width:36px;padding:0 8px;border-radius:12px;border:0;background:rgba(0,0,0,.28);color:#FFF8EA;font:700 18px/1 system-ui,sans-serif;cursor:pointer}',
      '.rcc-chips button:active{background:rgba(233,196,106,.3)}',
      '.rcc-chips.ph button{font:700 13.5px/1 "Baloo 2",system-ui,sans-serif;padding:0 12px;border:1px solid rgba(233,196,106,.4)}',
      '@media (prefers-reduced-motion:reduce){.rcc-sheet,.rcc-pop,.rcc-pop img{animation:none}}',
    ].join('\n');
    document.head.appendChild(st);
  }

  /* the stickers this player sends most, for the quick tray (long-press your own avatar) */
  const USE_KEY = 'rc-stk-use';
  const useCounts = () => { try { return JSON.parse(localStorage.getItem(USE_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const countUse = (k) => { try { const u = useCounts(); u[k] = (u[k] || 0) + 1; localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch (e) { /* storage off */ } };
  /* the five stickers this player sent last come first in the Stickers panel */
  const RECENT_KEY = 'rc-stk-recent';
  const recent = () => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(r) ? r.filter((k) => LABEL[k]).slice(0, 5) : []; } catch (e) { return []; } };
  const noteRecent = (k) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([k, ...recent().filter((x) => x !== k)].slice(0, 5))); } catch (e) { /* storage off */ } };
  const favourites = () => { const u = useCounts(); return STICKERS.map((x) => x[0]).sort((a, b) => (u[b] || 0) - (u[a] || 0)).slice(0, 5); };

  function mount(o) {
    css();
    const items = [];
    const EMOJIS = () => { const first = o.emojis || []; return first.concat(BASE_EMOJIS.filter((e) => first.indexOf(e) < 0)); };
    const muted = new Set();                       // seats this player has muted (this room only)
    let unread = 0, open = false, scrim = null, popTimer = 0, pop = null, lastSticker = 0;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'rcc-btn'; btn.setAttribute('aria-label', 'Room chat');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5" stroke-linecap="round"/></svg><span class="rcc-badge" hidden></span>';
    let sbtn = null;
    if (o.dock) {                                   // wide Chat and Stickers buttons at the bottom of the table
      btn.className = 'rcc-pill rcc-chat';
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5" stroke-linecap="round"/></svg>Chat<span class="rcc-badge" hidden></span>';
      btn.setAttribute('aria-label', o.local ? 'Chat' : 'Room chat');
      sbtn = document.createElement('button');
      sbtn.type = 'button'; sbtn.className = 'rcc-pill rcc-stk'; sbtn.setAttribute('aria-label', 'Stickers');
      sbtn.innerHTML = '<img src="' + src('thumbsup') + '" alt="" width="26" height="26" style="display:block">Stickers';
      o.dock.appendChild(btn); o.dock.appendChild(sbtn);
      sbtn.addEventListener('click', () => showStickers());
    } else if (o.parent) o.parent.appendChild(btn);
    const badge = btn.querySelector('.rcc-badge');
    btn.addEventListener('click', () => (open ? close() : show()));

    const paintBadge = () => { badge.hidden = !unread; badge.textContent = unread > 9 ? '9+' : String(unread); };
    const isMe = (m) => typeof o.mySeat === 'function' && m.seat === o.mySeat();
    function avatarEl(m) {
      const d = document.createElement('span'); d.className = 'rcc-av';
      const svg = avSvg(m.av, 30);
      if (svg) d.innerHTML = svg; else d.textContent = String(m.name || '?').charAt(0).toUpperCase();
      return d;
    }
    function msgEl(m) {
      const row = document.createElement('div'); row.className = 'rcc-msg' + (isMe(m) ? ' me' : '');
      row.appendChild(avatarEl(m));
      const b = document.createElement('div'); b.className = 'rcc-bub' + (m.sticker ? ' stk' : '');
      if (m.sticker) { const img = document.createElement('img'); img.src = src(m.sticker); img.alt = LABEL[m.sticker] || 'Sticker'; b.appendChild(img); }
      else {
        if (!isMe(m)) {
          const n = document.createElement('small'); n.textContent = m.name || 'Player';
          const mu = document.createElement('button'); mu.type = 'button'; mu.className = 'rcc-mute';
          if (o.local) {
            mu.textContent = 'Mute'; mu.setAttribute('aria-label', 'Mute ' + (m.name || 'this player'));
            mu.addEventListener('click', () => muteSeat(m));
          } else {
            mu.textContent = '⋯'; mu.setAttribute('aria-label', 'More for ' + (m.name || 'this player') + ': mute, block or report');
            mu.addEventListener('click', (e) => { e.stopPropagation(); playerMenu(m, mu); });
          }
          n.appendChild(mu); b.appendChild(n);
        }
        b.appendChild(document.createTextNode(m.text));
      }
      row.appendChild(b);
      return row;
    }
    function hideFrom(test) { for (let i = items.length - 1; i >= 0; i--) if (!isMe(items[i]) && test(items[i])) items.splice(i, 1); paintList(); }
    function muteSeat(m) { muted.add(m.seat); hideFrom((x) => x.seat === m.seat); if (err) err.textContent = (m.name || 'Player') + ' is muted for this room.'; }
    let menu = null;
    const closeMenu = () => { if (menu) { menu.remove(); menu = null; document.removeEventListener('pointerdown', menuOutside, true); } };
    function menuOutside(e) { if (menu && !menu.contains(e.target)) closeMenu(); }
    function playerMenu(m, at) {
      closeMenu();
      const name = m.name || 'Player';
      menu = document.createElement('div'); menu.className = 'rcc-menu'; menu.setAttribute('role', 'menu');
      menu.innerHTML = '<button type="button" role="menuitem" data-a="mute">Mute in this room<i>Hide their messages until you leave</i></button>' +
        '<button type="button" role="menuitem" data-a="block">Block ' + esc(name) + '<i>Hide them in every room</i></button>' +
        '<button type="button" role="menuitem" class="bad" data-a="report">Report ' + esc(name) + '…</button>';
      document.body.appendChild(menu);
      const r = at.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
      menu.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
      menu.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        closeMenu();
        if (b.dataset.a === 'mute') muteSeat(m);
        else if (b.dataset.a === 'block') blockPlayer(m, false);
        else reportSheet(m);
      });
      setTimeout(() => document.addEventListener('pointerdown', menuOutside, true), 0);
      const first = menu.querySelector('button'); if (first) first.focus();
    }
    function blockPlayer(m, quiet) {
      safety.block(m.name);
      muted.add(m.seat);
      hideFrom((x) => x.seat === m.seat || safety.isBlocked(x.name));
      if (!quiet && err) err.textContent = (m.name || 'Player') + ' is blocked. You won’t see their messages again.';
    }
    function reportSheet(m) {
      const name = m.name || 'Player';
      const wrap = document.createElement('div'); wrap.className = 'rcc-rep'; wrap.setAttribute('role', 'presentation');
      wrap.innerHTML = '<form role="dialog" aria-modal="true" aria-labelledby="rcc-rep-t"><h3 id="rcc-rep-t">Report ' + esc(name) + '</h3>' +
        '<p>What happened? We’ll look at the recent chat from this room.</p>' +
        REASONS.map(([k, l], i) => '<label class="o"><input type="radio" name="why" value="' + k + '"' + (i ? '' : ' checked') + '>' + l + '</label>').join('') +
        '<textarea maxlength="300" placeholder="Add a note (optional)" aria-label="Note"></textarea>' +
        '<label class="c"><input type="checkbox" checked> Also block ' + esc(name) + '</label>' +
        '<p class="msg" role="alert"></p>' +
        '<div class="row"><button type="button" class="no">Cancel</button><button type="submit" class="go">Send report</button></div></form>';
      document.body.appendChild(wrap);
      const f = wrap.querySelector('form'), msg = wrap.querySelector('.msg'), go = wrap.querySelector('.go');
      const shut = () => wrap.remove();
      wrap.addEventListener('click', (e) => { if (e.target === wrap) shut(); });
      wrap.querySelector('.no').addEventListener('click', shut);
      if (!safety.signedIn()) { msg.textContent = 'Sign in to send a report. You can still block ' + name + ' now.'; go.textContent = 'Block only'; }
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const also = wrap.querySelector('input[type=checkbox]').checked;
        if (!safety.signedIn()) { blockPlayer(m, true); shut(); if (err) err.textContent = name + ' is blocked.'; return; }
        const why = (wrap.querySelector('input[name=why]:checked') || {}).value || 'other';
        const chat = items.slice(-20).map((x) => ({ name: x.name || '', text: x.text || '', sticker: x.sticker || '' }));
        go.disabled = true; go.textContent = 'Sending…';
        const last = lastRoom();
        const game = o.game || last.game || (location.pathname.split('/').filter(Boolean)[0] || 'app');
        const room = typeof o.room === 'function' ? o.room() : last.code;
        safety.report(name, why, wrap.querySelector('textarea').value, game, room, chat).then((r) => {
          if (r === 'OK') {
            if (also) blockPlayer(m, true);
            shut();
            if (err) err.textContent = also ? 'Thanks. Your report was sent and ' + name + ' is blocked.' : 'Thanks. Your report was sent.';
            return;
          }
          go.disabled = false; go.textContent = 'Send report';
          msg.textContent = r === 'LIMIT' ? 'You’ve sent a lot of reports today. Please try tomorrow.' : 'Could not send. Check your connection and try again.';
        });
      });
      const firstRadio = wrap.querySelector('input[type=radio]'); if (firstRadio) firstRadio.focus();
    }
    const seatBubbles = {};
    function atSeat(m) {
      const host = o.anchor && o.anchor(m.seat);
      if (!host || !host.getBoundingClientRect) return false;
      const r = host.getBoundingClientRect();
      if (!r.width) return false;
      if (seatBubbles[m.seat]) { seatBubbles[m.seat].el.remove(); clearTimeout(seatBubbles[m.seat].t); }
      const b = document.createElement('div');
      b.className = 'rcc-seatbub' + (m.sticker ? ' stk' : '');
      b.setAttribute('role', 'status');
      if (m.sticker) { const img = document.createElement('img'); img.src = src(m.sticker); img.alt = (m.name || 'Player') + ': ' + (LABEL[m.sticker] || 'sticker'); b.appendChild(img); }
      else b.textContent = m.text;
      document.body.appendChild(b);
      const below = r.top < window.innerHeight * 0.55;              // seats at the top: bubble hangs below; at the bottom: rises above
      const bw = b.offsetWidth, bh = b.offsetHeight;
      const x = Math.max(8, Math.min(window.innerWidth - bw - 8, r.left + r.width / 2 - bw / 2));
      b.style.left = x + 'px';
      b.style.top = (below ? r.bottom + 8 : r.top - bh - 8) + 'px';
      b.classList.add(below ? 'down' : 'up');
      b.style.setProperty('--tail', Math.max(12, Math.min(bw - 12, r.left + r.width / 2 - x)) + 'px');
      seatBubbles[m.seat] = { el: b, t: setTimeout(() => { b.remove(); delete seatBubbles[m.seat]; }, m.sticker ? 3000 : 4000) };
      return true;
    }
    function popup(m) {
      if (atSeat(m)) return;
      if (isMe(m)) return;
      if (pop) pop.remove();
      clearTimeout(popTimer);
      pop = document.createElement('div'); pop.className = 'rcc-pop' + (m.sticker ? ' stk' : ''); pop.setAttribute('role', 'status');
      pop.appendChild(avatarEl(m));
      if (m.sticker) { const img = document.createElement('img'); img.src = src(m.sticker); img.alt = (m.name || 'Player') + ': ' + (LABEL[m.sticker] || 'sticker'); pop.appendChild(img); }
      else { const t = document.createElement('span'); t.textContent = (m.name || 'Player') + ': ' + m.text; pop.appendChild(t); }
      document.body.appendChild(pop);
      const p = pop;
      popTimer = setTimeout(() => { p.remove(); if (pop === p) pop = null; }, m.sticker ? 2600 : 3200);
    }

    let list = null, tray = null, input = null, err = null, ele = null;
    function show() {
      open = true; unread = 0; paintBadge();
      scrim = document.createElement('div'); scrim.className = 'rcc-scrim'; scrim.setAttribute('role', 'presentation');
      scrim.innerHTML = '<div class="rcc-sheet" role="dialog" aria-modal="true" aria-labelledby="rcc-t">' +
        '<div class="rcc-head"><b id="rcc-t">' + (o.local ? 'Chat' : 'Room chat') + '</b><button type="button" aria-label="Close chat">×</button></div>' +
        (o.local ? '' : '<p class="rcc-note">Only the players in this room see these messages.</p>') +
        '<div class="rcc-list" aria-live="polite"></div>' +
        (o.phrases && o.phrases.length ? '<div class="rcc-chips ph" role="group" aria-label="Quick phrases">' + o.phrases.map((p, i) => '<button type="button" data-p="' + i + '">' + esc(p) + '</button>').join('') + '</div>' : '') +
        '<div class="rcc-chips" role="group" aria-label="Emojis">' + EMOJIS().map((e) => '<button type="button" data-e="' + e + '">' + e + '</button>').join('') + '</div>' +
        '<div class="rcc-tray" hidden></div><p class="rcc-err" role="alert"></p>' +
        '<form class="rcc-bar">' + (o.dock ? '' : '<button type="button" class="rcc-ele" aria-pressed="false" aria-label="Elephant stickers">🐘</button>') +
        '<input type="text" maxlength="120" placeholder="Type a message" aria-label="Message" enterkeyhint="send" autocomplete="off">' +
        '<button type="submit" class="rcc-send">Send</button></form></div>';
      document.body.appendChild(scrim);
      list = scrim.querySelector('.rcc-list'); tray = scrim.querySelector('.rcc-tray'); input = scrim.querySelector('input');
      err = scrim.querySelector('.rcc-err'); ele = scrim.querySelector('.rcc-ele');
      tray.innerHTML = STICKERS.map(([k, l]) => '<button type="button" data-k="' + k + '" aria-label="' + l + '"><img src="' + src(k) + '" alt="" loading="lazy"></button>').join('');
      paintList();
      scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
      scrim.querySelector('.rcc-head button').addEventListener('click', close);
      if (ele) ele.addEventListener('click', () => { tray.hidden = !tray.hidden; ele.setAttribute('aria-pressed', String(!tray.hidden)); });
      scrim.querySelectorAll('.rcc-chips').forEach((row) => row.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.p != null) { o.send({ t: 'say', text: o.phrases[+b.dataset.p], av: av() }); close(); return; }
        const at = input.selectionStart == null ? input.value.length : input.selectionStart;
        input.value = (input.value.slice(0, at) + b.dataset.e + input.value.slice(at)).slice(0, 120);
        input.focus();
      }));
      tray.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (Date.now() - lastSticker < 2000) { err.textContent = 'One sticker every 2 seconds.'; return; }
        lastSticker = Date.now(); err.textContent = '';
        countUse(b.dataset.k);
        o.send({ t: 'say', sticker: b.dataset.k, av: av() });
      });
      scrim.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const t = input.value.trim(); if (!t) return;
        err.textContent = '';
        o.send({ t: 'say', text: t, av: av() });
        input.value = '';
      });
      document.addEventListener('keydown', onKey);
    }
    /* the Stickers panel: all 30 stickers, five per row, the five sent last first; one tap sends it and closes the panel */
    function showStickers() {
      close();
      open = true;
      scrim = document.createElement('div'); scrim.className = 'rcc-scrim'; scrim.setAttribute('role', 'presentation');
      const r = recent(), order = [...r.map((k) => [k, LABEL[k]]), ...STICKERS.filter(([k]) => !r.includes(k))];
      scrim.innerHTML = '<div class="rcc-sheet" role="dialog" aria-modal="true" aria-labelledby="rcc-st">' +
        '<div class="rcc-head"><b id="rcc-st">Stickers</b><button type="button" aria-label="Close stickers">×</button></div>' +
        '<p class="rcc-err" role="alert"></p>' +
        '<div class="rcc-stk-grid">' + order.map(([k, l]) => '<button type="button" data-k="' + k + '" aria-label="' + l + '"><img src="' + src(k) + '" alt="" loading="lazy"></button>').join('') + '</div></div>';
      document.body.appendChild(scrim);
      err = scrim.querySelector('.rcc-err');
      scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
      scrim.querySelector('.rcc-head button').addEventListener('click', close);
      scrim.querySelector('.rcc-stk-grid').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (Date.now() - lastSticker < 2000) { err.textContent = 'One sticker every 2 seconds.'; return; }
        lastSticker = Date.now(); countUse(b.dataset.k); noteRecent(b.dataset.k);
        try { navigator.vibrate && navigator.vibrate(12); } catch (x) { /* none */ }
        o.send({ t: 'say', sticker: b.dataset.k, av: av() });
        close();
      });
      document.addEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    function close() {
      open = false; closeMenu();
      if (scrim) scrim.remove();
      scrim = list = tray = input = err = ele = null;
      document.removeEventListener('keydown', onKey);
    }
    function paintList() {
      if (!list) return;
      list.textContent = '';
      if (!items.length) { const e = document.createElement('p'); e.className = 'rcc-empty'; e.textContent = 'Say hello, or send an elephant sticker 🐘'; list.appendChild(e); return; }
      for (const m of items) list.appendChild(msgEl(m));
      list.scrollTop = list.scrollHeight;
    }
    function add(m, quiet) {
      if (!m || (!m.text && !m.sticker)) return;
      if (m.text && window.rcFilter) m = Object.assign({}, m, { text: window.rcFilter.clean(m.text) });   // bad words -> stars
      if (!isMe(m) && muted.has(m.seat)) return;    // muted player: nothing shows
      if (!isMe(m) && !o.local && safety.isBlocked(m.name)) return;   // blocked player (any room): nothing shows
      items.push(m); if (items.length > 60) items.shift();
      if (open && list) paintList();
      else if (!quiet && !isMe(m)) { unread++; paintBadge(); }
      if (!quiet && (m.sticker || !isMe(m))) { try { if (window.rcSfx) window.rcSfx.ui(m.sticker ? 'sticker' : 'chat'); } catch (e) { /* none */ } }   // a sticker whooshes in and pops (yours too); others' messages: a soft pop
      if (!quiet && !(o.show && o.show(m))) popup(m);   // the game may show it at the sender's seat instead
    }
    /* quick stickers: long-press your own avatar (any element marked data-rcc-quick) for your 5 favourites */
    let pressT = 0, qtray = null;
    const closeTray = () => { if (qtray) { qtray.remove(); qtray = null; } };
    const openTray = (host) => {
      closeTray();
      const r = host.getBoundingClientRect();
      qtray = document.createElement('div'); qtray.className = 'rcc-quick'; qtray.setAttribute('role', 'dialog'); qtray.setAttribute('aria-label', 'Quick stickers');
      qtray.innerHTML = favourites().map((k) => '<button type="button" data-k="' + k + '" aria-label="' + LABEL[k] + '"><img src="' + src(k) + '" alt=""></button>').join('');
      document.body.appendChild(qtray);
      const w = qtray.offsetWidth, h = qtray.offsetHeight;
      qtray.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      qtray.style.top = (r.top > h + 16 ? r.top - h - 10 : r.bottom + 10) + 'px';
      qtray.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (Date.now() - lastSticker < 2000) return;
        lastSticker = Date.now(); countUse(b.dataset.k);
        o.send({ t: 'say', sticker: b.dataset.k, av: av() }); closeTray();
      });
    };
    const onDown = (e) => {
      const host = e.target.closest && e.target.closest('[data-rcc-quick]');
      if (!host || btn.hidden) return;
      clearTimeout(pressT);
      pressT = setTimeout(() => { openTray(host); try { navigator.vibrate && navigator.vibrate(20); } catch (x) { /* none */ } }, 480);
    };
    const cancel = () => clearTimeout(pressT);
    const outside = (e) => { if (qtray && !qtray.contains(e.target)) closeTray(); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerup', cancel); document.addEventListener('pointercancel', cancel); document.addEventListener('pointermove', (e) => { if (e.movementX * e.movementX + e.movementY * e.movementY > 64) cancel(); });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('[data-rcc-quick]') && !btn.hidden) e.preventDefault(); });

    return {
      receive(m) {
        if (!m) return;
        if (m.t === 'say') add(m, false);
        else if (m.t === 'sayLog' && Array.isArray(m.items)) { items.length = 0; m.items.forEach((x) => add(x, true)); if (open) paintList(); }
        else if (m.t === 'err' && open && err && /slow down/i.test(String(m.msg))) err.textContent = 'Slow down a little.';
      },
      setVisible(v) { btn.hidden = !v; if (sbtn) sbtn.hidden = !v; if (!v) { close(); items.length = 0; unread = 0; paintBadge(); } },
      destroy() { close(); closeTray(); btn.remove(); if (sbtn) sbtn.remove(); if (pop) pop.remove(); clearTimeout(popTimer); document.removeEventListener('pointerdown', onDown); document.removeEventListener('pointerdown', outside, true); },
    };
  }
  window.rcChat = { mount, STICKERS: STICKERS.map((s) => s[0]) };

  /* ---------- after a server update: "Server updated. Waiting for Ravi to reconnect… 12s", then "Everyone's back.
     Game on!" (the room server's {t:'hold'} messages; Ludo, Snakes, Chess and EKAH rooms) ---------- */
  const hold = (function () {
    let el = null, tick = 0, end = 0, names = [], hideT = 0;
    function css() {
      if (document.getElementById('rc-hold-css')) return;
      const st = document.createElement('style'); st.id = 'rc-hold-css';
      st.textContent = '.rc-hold{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 56px);transform:translate(-50%,-8px);width:min(92vw,420px);box-sizing:border-box;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .2s,transform .2s;font:500 13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}'
        + '.rc-hold.on{opacity:1;transform:translate(-50%,0)}'
        + '.rc-hold .w{position:relative;display:flex;align-items:center;gap:10px;padding:9px 12px 11px;border-radius:12px;background:#fdf3d6;color:#3b2f0d;box-shadow:0 6px 18px rgba(0,0,0,.28);overflow:hidden}'
        + '.rc-hold .w b{font-weight:700}.rc-hold .sp{width:16px;height:16px;flex:none;border-radius:50%;border:2.5px solid #d9b553;border-top-color:#7a5a10;animation:rc-hold-sp 1s linear infinite}'
        + '.rc-hold .bar{position:absolute;left:0;right:0;bottom:0;height:3px;background:#e9d9a8}.rc-hold .bar i{display:block;height:100%;background:#b8902c;transition:width 1s linear}'
        + '.rc-hold .ok{margin:0 auto;padding:8px 18px;border-radius:20px;background:#1e8a5a;color:#fff;font-weight:600;text-align:center;width:max-content;max-width:100%;box-shadow:0 6px 18px rgba(0,0,0,.28)}'
        + '@keyframes rc-hold-sp{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.rc-hold .sp{animation:none}}';
      document.head.appendChild(st);
    }
    function box() {
      css();
      if (!el) { el = document.createElement('div'); el.className = 'rc-hold'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
      return el;
    }
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const who = (n) => n.length <= 1 ? esc(n[0] || 'a player') : n.length === 2 ? esc(n[0]) + ' and ' + esc(n[1]) : esc(n[0]) + ' and ' + (n.length - 1) + ' others';
    function fire() { try { window.dispatchEvent(new CustomEvent('rc-hold', { detail: { names: names.slice() } })); } catch (e) { /* old browser */ } }
    function paint(total) {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      const w = total > 0 ? Math.max(0, Math.min(100, (end - Date.now()) / total * 100)) : 0;
      box().innerHTML = '<div class="w"><div class="sp"></div><div><b>Server updated.</b> Waiting for ' + who(names) + ' to reconnect\u2026 <b>' + left + 's</b></div><div class="bar"><i style="width:' + w.toFixed(1) + '%"></i></div></div>';
      if (left <= 0) clear();
    }
    function clear() {
      clearInterval(tick); tick = 0; clearTimeout(hideT); hideT = 0;
      if (el) { el.classList.remove('on'); const e = el; setTimeout(() => { if (e === el && !e.classList.contains('on')) e.innerHTML = ''; }, 250); }
      if (names.length) { names = []; fire(); }
    }
    function update(m) {
      if (!m || m.t !== 'hold') return;
      if (m.done) {
        clearInterval(tick); tick = 0;
        if (names.length) { names = []; fire(); }
        if (!m.all) { clear(); return; }
        box().innerHTML = '<div class="ok">Everyone\u2019s back. Game on!</div>'; el.classList.add('on');
        clearTimeout(hideT); hideT = setTimeout(clear, 1500);
        return;
      }
      names = Array.isArray(m.names) ? m.names.map(String).slice(0, 10) : [];
      const total = Math.max(0, Number(m.left) || 0); end = Date.now() + total;
      clearTimeout(hideT); hideT = 0;
      paint(total); box().classList.add('on'); fire();
      clearInterval(tick); tick = setInterval(() => paint(total), 1000);
    }
    return { update, clear, waiting: (name) => names.indexOf(String(name)) >= 0 };
  })();
  window.rcHold = hold;

  /* ---------- "Time to update Ambaro": the must-update screen. src/lib/appUpdate.ts reads web/public/app-version.json
     (on GitHub) and keeps {latest, minimum, note} in localStorage rc-update, and this app's build number in
     rc-app-build. When this build is below "minimum", online rooms wait for the update (the room clients call
     rcUpdate.must() before connecting); games against the computer keep working. ---------- */
  const update = (function () {
    const STORE = 'https://play.google.com/store/apps/details?id=com.royalclubgames.app';
    let el = null;
    function read() {
      try {
        const u = JSON.parse(localStorage.getItem('rc-update') || 'null'), b = Number(localStorage.getItem('rc-app-build')) || 0;
        return { build: b, minimum: u && Number(u.minimum) || 0 };
      } catch (x) { return { build: 0, minimum: 0 }; }
    }
    function must() { const r = read(); return r.build > 0 && r.build < r.minimum; }
    function openStore() {
      // Inside the app the WebView can't open new windows; Capacitor hands an outside address to Android, which opens Play.
      let top = window; try { if (window.top && window.top.location.href) top = window.top; } catch (x) { /* another origin */ }
      try { top.location.href = STORE; } catch (x) { window.location.href = STORE; }
    }
    function css() {
      if (document.getElementById('rc-upd-css')) return;
      const st = document.createElement('style'); st.id = 'rc-upd-css';
      st.textContent = '.rc-upd{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:28px 22px calc(28px + env(safe-area-inset-bottom,0px));box-sizing:border-box;background:linear-gradient(180deg,#0F4A37,#07291F);color:#FFF8EA;text-align:center;font:500 15px/1.5 "Baloo 2",system-ui,sans-serif;animation:rc-upd-in .2s ease-out}'
        + '@keyframes rc-upd-in{from{opacity:0}to{opacity:1}}'
        + '.rc-upd .in{width:min(100%,360px);display:grid;justify-items:center;gap:12px}'
        + '.rc-upd img{width:84px;height:84px;border-radius:22px;box-shadow:0 8px 22px rgba(0,0,0,.4)}'
        + '.rc-upd h2{margin:6px 0 0;font:800 23px/1.2 "Baloo 2",system-ui,sans-serif;color:#FFE29A}'
        + '.rc-upd p{margin:0 0 8px;color:rgba(255,248,234,.85)}'
        + '.rc-upd button{width:100%;height:52px;border-radius:18px;font:800 17px "Baloo 2",system-ui,sans-serif;cursor:pointer}'
        + '.rc-upd .go{border:0;background:linear-gradient(180deg,#FFE29A,#E9C46A);color:#2A1605;box-shadow:0 4px 0 #9a6c1e}'
        + '.rc-upd .later{border:0;background:none;color:rgba(255,248,234,.8);text-decoration:underline;height:44px;font-weight:700;font-size:15px}'
        + ':root.rc-ivory .rc-upd{background:linear-gradient(180deg,#FFFDF8,#F6EEDD);color:#3A1A12}'
        + ':root.rc-ivory .rc-upd h2{color:#7A1E2C}:root.rc-ivory .rc-upd p,:root.rc-ivory .rc-upd .later{color:#6B5446}';
      document.head.appendChild(st);
    }
    function showMust() {
      if (el && el.isConnected) return;
      css();
      el = document.createElement('div'); el.className = 'rc-upd'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'rc-upd-t');
      el.innerHTML = '<div class="in"><img src="/brand/icon-192.png" alt="" width="84" height="84">'
        + '<h2 id="rc-upd-t">Time to update Ambaro</h2>'
        + '<p>This version is too old for online rooms. The update is free and takes about a minute. Your coins, levels and friends are safe.</p>'
        + '<button type="button" class="go">Update on Play Store</button>'
        + '<button type="button" class="later">Play offline games for now</button></div>';
      el.querySelector('.go').onclick = openStore;
      el.querySelector('.later').onclick = () => { if (el) el.remove(); el = null; };
      document.body.appendChild(el);
      try { el.querySelector('.go').focus(); } catch (x) { /* focus refused */ }
    }
    return { must, showMust, openStore, hide: () => { if (el) el.remove(); el = null; } };
  })();
  window.rcUpdate = update;
})();
