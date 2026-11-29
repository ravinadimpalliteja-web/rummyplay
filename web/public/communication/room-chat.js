/* Shared text chat dock for private game rooms. The server controls whether the dock is enabled. */
(function () {
  'use strict';
  if (window.customElements.get('ambaro-room-chat')) return;

  class AmbaroRoomChat extends HTMLElement {
    constructor() {
      super();
      this._enabled = false;
      this._game = 'Room';
      this._mySeat = -1;
      this._messages = [];
      this._notice = '';
      this._maxLength = 240;
      this._open = false;
      this._unread = 0;
      this._hasSnapshot = false;
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = [
        '<style>',
        ':host{position:fixed;z-index:1000;right:max(14px,env(safe-area-inset-right,0px));bottom:max(14px,env(safe-area-inset-bottom,0px));color:#183b2c;font:500 14px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}',
        ':host([hidden]){display:none!important}*{box-sizing:border-box}button,input{font:inherit}button{cursor:pointer}',
        '.trigger{position:relative;display:flex;align-items:center;gap:9px;min-height:48px;padding:0 16px;border:1px solid #e5c96e;border-radius:999px;background:linear-gradient(135deg,#0d5a3e,#073c2c);color:#fff6dc;font-weight:800;box-shadow:0 8px 24px #001b1370}',
        '.trigger svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
        '.badge{position:absolute;top:-5px;right:-4px;display:grid;min-width:20px;height:20px;place-items:center;padding:0 5px;border:2px solid #fff8e7;border-radius:12px;background:#d77c1f;color:white;font-size:10px;font-weight:900}.badge[hidden]{display:none}',
        '.panel{position:absolute;right:0;bottom:60px;display:flex;width:min(360px,calc(100vw - 28px));height:min(470px,72dvh);min-height:300px;flex-direction:column;overflow:hidden;border:1px solid #d8bd69;border-radius:20px;background:#fffaf0;box-shadow:0 20px 60px #001b1370}.panel[hidden]{display:none}',
        '.head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 15px;border-bottom:1px solid #e7dcc1;background:linear-gradient(110deg,#06402d,#0c5a3e);color:#fff6df}',
        '.head small{display:block;color:#ebd382;font-size:9px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}.head strong{display:block;margin-top:2px;font-family:Georgia,"Times New Roman",serif;font-size:17px}',
        '.close{display:grid;width:34px;height:34px;place-items:center;border:1px solid #e5cf8a;border-radius:11px;background:#ffffff12;color:#fff4d5;font-size:21px}',
        '.hint{margin:0;padding:9px 15px;background:#f5edd9;color:#667366;font-size:11px}',
        '.messages{display:flex;flex:1;flex-direction:column;gap:8px;overflow:auto;margin:0;padding:12px 13px;list-style:none;overscroll-behavior:contain}.empty{margin:auto;color:#7a8475;text-align:center;font-size:12px}',
        '.message{max-width:88%;align-self:flex-start;padding:8px 10px;border:1px solid #e3d7bc;border-radius:13px 13px 13px 4px;background:#fff;color:#1c3d2e;overflow-wrap:anywhere}.message.mine{align-self:flex-end;border-color:#c1d4b3;border-radius:13px 13px 4px 13px;background:#eef4e8}',
        '.meta{display:flex;align-items:baseline;gap:8px;margin-bottom:2px;color:#71806f;font-size:10px}.meta b{color:#27513a;font-size:10px}.body{margin:0;white-space:pre-wrap}',
        '.compose{display:flex;align-items:center;gap:7px;padding:10px;border-top:1px solid #e7dcc1;background:#fffdf8}.input{min-width:0;flex:1;height:42px;padding:0 12px;border:1px solid #d8cba9;border-radius:12px;background:#fff;color:#183b2c;outline:none}.input:focus{border-color:#0e6947;box-shadow:0 0 0 3px #0e69471d}.input::placeholder{color:#879083}',
        '.send{height:42px;padding:0 13px;border:0;border-radius:12px;background:#d97918;color:white;font-weight:850}.send:disabled{opacity:.45;cursor:not-allowed}.status{min-height:17px;margin:0;padding:0 12px 6px;color:#9b4b36;font-size:10px}.count{padding:0 14px 9px;color:#849080;text-align:right;font-size:9px}',
        '@media(max-width:600px){:host{right:max(10px,env(safe-area-inset-right,0px));bottom:max(10px,env(safe-area-inset-bottom,0px))}.trigger{min-height:44px;padding:0 14px}.panel{right:0;bottom:54px;width:min(370px,calc(100vw - 20px));height:min(68dvh,500px);min-height:280px}}',
        '@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important}}',
        '</style>',
        '<button class="trigger" type="button" aria-label="Open room chat" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v11H9l-5 4z"/></svg><span>Chat</span><span class="badge" hidden></span></button>',
        '<section class="panel" role="dialog" aria-label="Room chat" hidden><header class="head"><div><small>Private room</small><strong class="title">Room chat</strong></div><button class="close" type="button" aria-label="Close chat">×</button></header>',
        '<p class="hint">Messages are visible to everyone in this room.</p><ol class="messages" role="log" aria-live="polite" aria-relevant="additions text"></ol><p class="status" role="status"></p>',
        '<form class="compose" autocomplete="off"><label hidden for="message">Message</label><input class="input" id="message" type="text" placeholder="Write a message…" maxlength="240" /><button class="send" type="submit">Send</button></form><div class="count">0 / 240</div></section>',
      ].join('');
      this._button = this.shadowRoot.querySelector('.trigger');
      this._panel = this.shadowRoot.querySelector('.panel');
      this._list = this.shadowRoot.querySelector('.messages');
      this._input = this.shadowRoot.querySelector('.input');
      this._status = this.shadowRoot.querySelector('.status');
      this._badge = this.shadowRoot.querySelector('.badge');
      this._send = this.shadowRoot.querySelector('.send');
      this._count = this.shadowRoot.querySelector('.count');
      this._button.addEventListener('click', () => this._toggle());
      this.shadowRoot.querySelector('.close').addEventListener('click', () => this._setOpen(false));
      this.shadowRoot.querySelector('.compose').addEventListener('submit', (event) => this._submit(event));
      this._input.addEventListener('input', () => this._updateCompose());
      this.hidden = true;
      this._renderMessages();
      this._updateCompose();
    }

    set enabled(value) { this._enabled = !!value; this.hidden = !this._enabled; }
    set game(value) {
      this._game = String(value || 'Room');
      this.shadowRoot.querySelector('.title').textContent = this._game + ' room chat';
    }
    set mySeat(value) { this._mySeat = Number.isInteger(Number(value)) ? Number(value) : -1; this._renderMessages(); }
    set maxLength(value) {
      const number = Number(value);
      this._maxLength = Number.isInteger(number) && number > 0 ? Math.min(number, 500) : 240;
      /* HTML maxlength counts UTF-16 code units; allow enough room for astral Unicode characters,
         then enforce the displayed code-point limit in _updateCompose and _submit. */
      this._input.maxLength = this._maxLength * 2;
      this._updateCompose();
    }
    set notice(value) {
      this._notice = String(value || '');
      this._status.textContent = this._notice;
    }
    set messages(value) {
      const next = Array.isArray(value) ? value.slice(-40) : [];
      if (this._hasSnapshot) {
        const known = new Set(this._messages.map((item) => String(item.id)));
        const arrived = next.filter((item) => item && Number(item.seat) !== this._mySeat && !known.has(String(item.id))).length;
        if (!this._open) this._unread += arrived;
      }
      this._messages = next;
      this._hasSnapshot = true;
      if (this._open) this._unread = 0;
      this._updateBadge();
      this._renderMessages();
    }

    _toggle() { this._setOpen(!this._open); }
    _setOpen(open) {
      this._open = !!open;
      this._panel.hidden = !this._open;
      this._button.setAttribute('aria-expanded', String(this._open));
      this._button.setAttribute('aria-label', this._open ? 'Close room chat' : 'Open room chat');
      if (this._open) {
        this._unread = 0;
        this._updateBadge();
        this._renderMessages();
        requestAnimationFrame(() => this._input.focus());
      }
    }
    _updateBadge() {
      this._badge.hidden = this._unread < 1;
      this._badge.textContent = this._unread > 9 ? '9+' : String(this._unread);
    }
    _updateCompose() {
      const length = [...this._input.value].length;
      this._count.textContent = length + ' / ' + this._maxLength;
      this._send.disabled = !this._input.value.trim() || length > this._maxLength;
    }
    _submit(event) {
      event.preventDefault();
      const text = this._input.value.trim();
      if (!text || [...text].length > this._maxLength) return;
      this._notice = '';
      this._status.textContent = '';
      this.dispatchEvent(new CustomEvent('am-room-chat-send', {
        detail: { text },
        bubbles: true,
        composed: true,
      }));
      this._input.value = '';
      this._updateCompose();
    }
    _renderMessages() {
      if (!this._list) return;
      const oldScroll = this._list.scrollTop;
      const wasNearBottom = this._list.scrollHeight - oldScroll - this._list.clientHeight < 40;
      this._list.replaceChildren();
      if (!this._messages.length) {
        const empty = document.createElement('li');
        empty.className = 'empty';
        empty.textContent = 'Start the conversation with your room.';
        this._list.appendChild(empty);
      }
      for (const item of this._messages) {
        if (!item || typeof item.text !== 'string') continue;
        const row = document.createElement('li');
        row.className = 'message' + (Number(item.seat) === this._mySeat ? ' mine' : '');
        const meta = document.createElement('div');
        meta.className = 'meta';
        const name = document.createElement('b');
        name.textContent = String(item.name || 'Player');
        const time = document.createElement('time');
        const date = new Date(Number(item.at) || Date.now());
        time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        time.dateTime = date.toISOString();
        meta.append(name, time);
        const body = document.createElement('p');
        body.className = 'body';
        body.textContent = item.text;
        row.append(meta, body);
        this._list.appendChild(row);
      }
      if (wasNearBottom || this._open) this._list.scrollTop = this._list.scrollHeight;
    }
  }

  window.customElements.define('ambaro-room-chat', AmbaroRoomChat);
})();
