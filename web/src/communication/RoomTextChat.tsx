import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

export type RoomTextMessage = { id: string; seat: number; name: string; text: string; at: number };
export type RoomTextChatState = { enabled: boolean; scope?: string; maxLength: number; messages: RoomTextMessage[] };

type Props = {
  enabled: boolean;
  room?: boolean;
  game: string;
  mySeat: number;
  messages?: RoomTextMessage[];
  maxLength?: number;
  notice?: string;
  onSend: (text: string) => void;
};

export default function RoomTextChat({ enabled, room = false, game, mySeat, messages = [], maxLength = 240, notice = "", onSend }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const roomChatEnabled = room || enabled || mySeat >= 0;
  if (!roomChatEnabled) return null;

  const limit = Number.isInteger(maxLength) && maxLength > 0 ? maxLength : 240;
  const length = [...draft].length;
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || [...text].length > limit) return;
    onSend(text);
    setDraft("");
  };

  /* Mount at page level so the dock stays visible above Ludo and Snakes' clipped game shells. */
  return createPortal(<>
    <style>{`
      .am-room-chat{position:fixed;z-index:1200;right:max(14px,env(safe-area-inset-right,0px));bottom:max(14px,env(safe-area-inset-bottom,0px));color:#183b2c;font:500 14px/1.4 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
      .am-room-chat *{box-sizing:border-box}.am-room-chat button,.am-room-chat input{font:inherit}
      .am-room-chat-trigger{position:relative;display:flex;align-items:center;gap:9px;min-height:48px;padding:0 16px;border:1px solid #e5c96e;border-radius:999px;background:linear-gradient(135deg,#0d5a3e,#073c2c);color:#fff6dc;font-weight:800;box-shadow:0 8px 24px #001b1370;cursor:pointer}
      .am-room-chat-panel{position:absolute;right:0;bottom:60px;display:flex;width:min(360px,calc(100vw - 28px));height:min(470px,72dvh);min-height:300px;flex-direction:column;overflow:hidden;border:1px solid #d8bd69;border-radius:20px;background:#fffaf0;box-shadow:0 20px 60px #001b1370}
      .am-room-chat-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 15px;border-bottom:1px solid #e7dcc1;background:linear-gradient(110deg,#06402d,#0c5a3e);color:#fff6df}
      .am-room-chat-head small{display:block;color:#ebd382;font-size:9px;font-weight:900;letter-spacing:.16em;text-transform:uppercase}.am-room-chat-head strong{display:block;margin-top:2px;font-family:Georgia,"Times New Roman",serif;font-size:17px}
      .am-room-chat-close{width:34px;height:34px;border:1px solid #e5cf8a;border-radius:11px;background:#ffffff12;color:#fff4d5;font-size:21px;cursor:pointer}
      .am-room-chat-hint{margin:0;padding:9px 15px;background:#f5edd9;color:#667366;font-size:11px}
      .am-room-chat-messages{display:flex;flex:1;flex-direction:column;gap:8px;overflow:auto;margin:0;padding:12px 13px;list-style:none;overscroll-behavior:contain}.am-room-chat-empty{margin:auto;color:#7a8475;text-align:center;font-size:12px}
      .am-room-chat-message{max-width:88%;align-self:flex-start;padding:8px 10px;border:1px solid #e3d7bc;border-radius:13px 13px 13px 4px;background:#fff;color:#1c3d2e;overflow-wrap:anywhere}.am-room-chat-message.mine{align-self:flex-end;border-color:#c1d4b3;border-radius:13px 13px 4px 13px;background:#eef4e8}
      .am-room-chat-meta{display:flex;align-items:baseline;gap:8px;margin-bottom:2px;color:#71806f;font-size:10px}.am-room-chat-meta b{color:#27513a;font-size:10px}.am-room-chat-body{margin:0;white-space:pre-wrap}
      .am-room-chat-compose{display:flex;align-items:center;gap:7px;padding:10px;border-top:1px solid #e7dcc1;background:#fffdf8}.am-room-chat-input{min-width:0;flex:1;height:42px;padding:0 12px;border:1px solid #d8cba9;border-radius:12px;background:#fff;color:#183b2c;outline:none}.am-room-chat-input:focus{border-color:#0e6947;box-shadow:0 0 0 3px #0e69471d}.am-room-chat-input::placeholder{color:#879083}
      .am-room-chat-send{height:42px;padding:0 13px;border:0;border-radius:12px;background:#d97918;color:white;font-weight:850;cursor:pointer}.am-room-chat-send:disabled{opacity:.45;cursor:not-allowed}.am-room-chat-status{min-height:17px;margin:0;padding:0 12px 6px;color:#9b4b36;font-size:10px}.am-room-chat-count{padding:0 14px 9px;color:#849080;text-align:right;font-size:9px}
      @media(max-width:600px){.am-room-chat{right:max(10px,env(safe-area-inset-right,0px));bottom:max(10px,env(safe-area-inset-bottom,0px))}.am-room-chat-trigger{min-height:44px;padding:0 14px}.am-room-chat-panel{bottom:54px;width:min(370px,calc(100vw - 20px));height:min(68dvh,500px);min-height:280px}}
    `}</style>
    <div className="am-room-chat">
      <button className="am-room-chat-trigger" type="button" aria-label={open ? "Close room chat" : "Open room chat"} aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <span aria-hidden="true">▢</span><span>Chat</span>
      </button>
      {open && <section className="am-room-chat-panel" role="dialog" aria-label={`${game} room chat`}>
        <header className="am-room-chat-head"><div><small>Private room</small><strong>{game} room chat</strong></div><button className="am-room-chat-close" type="button" aria-label="Close chat" onClick={() => setOpen(false)}>×</button></header>
        <p className="am-room-chat-hint">Messages are visible to everyone in this room.</p>
        <ol className="am-room-chat-messages" role="log" aria-live="polite" aria-relevant="additions text">
          {messages.length === 0 ? <li className="am-room-chat-empty">Start the conversation with your room.</li> : messages.slice(-40).map(item => {
            const date = new Date(Number(item.at) || Date.now());
            return <li key={item.id} className={`am-room-chat-message${Number(item.seat) === mySeat ? " mine" : ""}`}>
              <div className="am-room-chat-meta"><b>{item.name || "Player"}</b><time dateTime={date.toISOString()}>{date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>
              <p className="am-room-chat-body">{item.text}</p>
            </li>;
          })}
        </ol>
        <p className="am-room-chat-status" role="status">{notice}</p>
        <form className="am-room-chat-compose" autoComplete="off" onSubmit={send}>
          <input className="am-room-chat-input" type="text" placeholder="Write a message…" maxLength={limit * 2} value={draft} onChange={event => setDraft(event.target.value)} aria-label="Message" />
          <button className="am-room-chat-send" type="submit" disabled={!draft.trim() || length > limit}>Send</button>
        </form>
        <div className="am-room-chat-count">{length} / {limit}</div>
      </section>}
    </div>
  </>, document.body);
}
