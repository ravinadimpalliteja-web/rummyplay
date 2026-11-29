import { useMemo, useState } from "react";

type Mode = "room" | "quick";
type Message = { name: string; text: string; time: string; mine?: boolean; sticker?: boolean };

const stickers = [
  ["🐘😂", "Laughing"], ["🐘❤️", "Love"], ["🐘👍", "Thumbs up"], ["🐘🙏", "Namaste"],
  ["🐘😮", "Surprised"], ["🐘🤔", "Thinking"], ["🐘😠", "Angry"], ["🐘😢", "Sad"],
  ["🐘💤", "Sleepy"], ["🐘🎉", "Celebration"], ["🐘🫶", "Hug"], ["🐘👋", "Waving"]
];
const quickMessages = ["Good game!", "Well played!", "Your turn!", "Good luck!", "Thanks!", "One more round?"];
const starter: Message[] = [
  { name: "Aarav", text: "That was a great move!", time: "2:41 PM" },
  { name: "You", text: "Thank you! Good luck 😊", time: "2:41 PM", mine: true },
  { name: "Meera", text: "Let's make this a close game 😄", time: "2:42 PM" }
];

export default function ChatPreview() {
  const [mode, setMode] = useState<Mode>("room");
  const [tab, setTab] = useState<"chat" | "stickers">("chat");
  const [text, setText] = useState("");
  const [messages, setMessages] = useState(starter);
  const [showPicker, setShowPicker] = useState(false);
  const [notice, setNotice] = useState("Preview only · Messages are local and are not sent to other players");
  const title = mode === "room" ? "Private room · RC 4821" : "Quick match · Public game";
  const displayed = useMemo(() => messages, [messages]);

  const send = (value: string, sticker = false) => {
    const clean = value.trim();
    if (!clean) return;
    setMessages(current => [...current, { name: "You", text: clean, time: "Now", mine: true, sticker }]);
    setText("");
    setShowPicker(false);
  };

  return <div className="ambaro-preview">
    <style>{styles}</style>
    <header className="ap-topbar">
      <div className="ap-brand"><div className="ap-mark">♟</div><div><b>AMBARO</b><small>PLAY TOGETHER</small></div></div>
      <nav><span>Games</span><span className="active">Play</span><span>How to play</span></nav>
      <div className="ap-user"><span className="ap-online-dot"/> Ravi <span className="ap-avatar">R</span></div>
    </header>
    <main className="ap-main">
      <div className="ap-crumb">GAMES <i>/</i> LUDO <i>/</i> <b>CHAT PREVIEW</b></div>
      <div className="ap-heading"><div><div className="ap-kicker">AMBARO SOCIAL PLAY</div><h1>Good games. <em>Great company.</em></h1><p>See how chat and reactions fit naturally into a game.</p></div><div className="ap-preview-pill"><span/> PRIVATE PREVIEW</div></div>
      <div className="ap-modebar"><span>Preview game mode</span><div><button className={mode==="room"?"selected":""} onClick={()=>{setMode("room");setNotice("Private room: free text chat and emojis are available.")}}>Private room</button><button className={mode==="quick"?"selected":""} onClick={()=>{setMode("quick");setNotice("Quick match: preset messages and emojis only.")}}>Quick match</button></div></div>
      <section className="ap-layout">
        <div className="ap-game">
          <div className="ap-game-head"><div><span className="ap-live"/><b>LUDO TABLE</b><small>{title}</small></div><button className="ap-invite">＋ Invite</button></div>
          <div className="ap-board-wrap">
            <div className="ap-board">
              <div className="ap-home red-home"><i/><i/><i/><i/></div><div className="ap-home green-home"><i/><i/><i/><i/></div>
              <div className="ap-home yellow-home"><i/><i/><i/><i/></div><div className="ap-home blue-home"><i/><i/><i/><i/></div>
              <div className="ap-path ap-path-h"/><div className="ap-path ap-path-v"/>
              <div className="ap-center"><span>AMBARO</span><b>✦</b></div>
              <div className="ap-token t1"/><div className="ap-token t2"/><div className="ap-token t3"/><div className="ap-token t4"/>
            </div>
          </div>
          <div className="ap-players">
            <div><span className="ap-player-icon p-red">A</span><b>Aarav</b><small>Playing</small></div>
            <div><span className="ap-player-icon p-green">M</span><b>Meera</b><small>Playing</small></div>
            <div><span className="ap-player-icon p-blue">R</span><b>You</b><small>Your turn</small></div>
            <div><span className="ap-player-icon p-yellow">K</span><b>Kabir</b><small>Playing</small></div>
          </div>
          <div className="ap-game-actions"><button>🎲 Roll dice</button><span>Waiting for your move…</span></div>
        </div>
        <aside className="ap-chat">
          <div className="ap-chat-head"><div><b>Player chat</b><small><span className="ap-online-dot"/> 4 players in this game</small></div><button aria-label="More options">•••</button></div>
          <div className="ap-chat-tabs"><button className={tab==="chat"?"on":""} onClick={()=>setTab("chat")}>Chat</button><button className={tab==="stickers"?"on":""} onClick={()=>setTab("stickers")}>🐘 AMBARO stickers</button></div>
          {tab==="chat" ? <>
            <div className="ap-notice">{mode==="room"?"🔒 Private room · Free text chat":"💬 Quick match · Preset messages only"}</div>
            <div className="ap-messages">{displayed.map((m,i)=><div className={`ap-message ${m.mine?"mine":""}`} key={i}><div className="ap-msg-meta">{m.mine?"You":m.name}<time>{m.time}</time></div><div className={m.sticker?"ap-sticker-msg":"ap-bubble"}>{m.text}</div></div>)}</div>
            {showPicker && <div className="ap-quick-picker">{(mode==="room"?["😀","😂","😍","😮","👏","🔥","🎉","👍","❤️","🙏","😢","😎"]:quickMessages).map(v=><button key={v} onClick={()=>send(v)}>{v}</button>)}</div>}
            <div className="ap-composer">
              <button className="ap-emoji-btn" onClick={()=>{setTab("stickers");setShowPicker(false)}} title="Open stickers">🐘</button>
              {mode==="room" ? <input value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send(text)} placeholder="Write a message…" maxLength={240}/> : <button className="ap-preset-btn" onClick={()=>setShowPicker(v=>!v)}>Choose a quick message</button>}
              <button className="ap-send" onClick={()=>mode==="room"?send(text):setShowPicker(v=>!v)}>{mode==="room"?"➤":"＋"}</button>
            </div>
          </> : <div className="ap-sticker-panel"><p>Tap a reaction to send it to the table.</p><div className="ap-sticker-grid">{stickers.map(([emoji,label])=><button key={label} onClick={()=>send(emoji+"  "+label,true)}><span>{emoji}</span><small>{label}</small></button>)}</div><div className="ap-art-note">Artwork preview: approved AMBARO elephant PNGs will replace these temporary reaction placeholders.</div></div>}
          <div className="ap-chat-foot">{notice}</div>
        </aside>
      </section>
      <div className="ap-rules"><span>✓ Free to use</span><span>✓ No paid chat features</span><span>✓ Mute controls planned</span><span>✓ Same interface across supported games</span></div>
      <div className="ap-disclaimer">This is an interactive design preview. Messages are stored only in this page session and are not connected to the live multiplayer server.</div>
    </main>
  </div>;
}

const styles = `
.ambaro-preview{min-height:100vh;background:radial-gradient(ellipse at 50% -15%,#1b523d 0,#0a2b20 46%,#071d16 100%);color:#f4eedc;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
.ap-topbar{height:76px;padding:0 clamp(18px,5vw,72px);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #d6bd7040;background:#061a14cc;backdrop-filter:blur(14px)}
.ap-brand{display:flex;align-items:center;gap:12px}.ap-mark{width:42px;height:42px;border:1px solid #d9b96f;border-radius:12px;display:grid;place-items:center;color:#e1c47c;font-size:24px}.ap-brand b{font:700 18px Georgia;letter-spacing:.16em;display:block;color:#f4e2b4}.ap-brand small{display:block;font-size:8px;letter-spacing:.25em;color:#c4aa6b;margin-top:3px}.ap-topbar nav{display:flex;gap:34px;color:#b9c9bf;font-size:13px}.ap-topbar nav .active{color:#f0d99d}.ap-user{display:flex;align-items:center;gap:9px;font-size:12px;color:#e4d9bc}.ap-online-dot,.ap-preview-pill span{width:7px;height:7px;border-radius:50%;background:#7bd69a;display:inline-block;box-shadow:0 0 10px #7bd69a77}.ap-avatar{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#c9a75d;color:#17271d;font-weight:800}
.ap-main{width:min(1320px,calc(100% - 40px));margin:auto;padding:27px 0 48px}.ap-crumb{font-size:9px;letter-spacing:.16em;color:#829b8e}.ap-crumb i{font-style:normal;color:#b4934f;padding:0 9px}.ap-crumb b{color:#d9bb70}.ap-heading{display:flex;align-items:flex-end;justify-content:space-between;margin:22px 0 24px}.ap-kicker{font-size:9px;letter-spacing:.24em;color:#d5b66c;font-weight:800}.ap-heading h1{font:600 clamp(30px,4vw,48px)/1.1 Georgia,serif;margin:10px 0 7px;letter-spacing:-.03em}.ap-heading h1 em{color:#e2c67e;font-weight:500}.ap-heading p{font-size:13px;color:#afc1b5;margin:0}.ap-preview-pill{font-size:9px;letter-spacing:.15em;color:#d6c18e;border:1px solid #c9a85a66;border-radius:30px;padding:9px 13px;white-space:nowrap}.ap-preview-pill span{margin-right:7px}
.ap-modebar{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border:1px solid #42624e;border-radius:12px;background:#0b2b20;margin-bottom:14px}.ap-modebar>span{font-size:11px;color:#c0d0c5}.ap-modebar>div{display:flex;gap:6px}.ap-modebar button{border:1px solid transparent;border-radius:8px;padding:8px 13px;background:transparent;color:#a9bdb1;font-size:11px}.ap-modebar button.selected{background:#d9b96f;color:#15261c;font-weight:800}
.ap-layout{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(320px,.8fr);gap:14px;align-items:stretch}.ap-game,.ap-chat{border:1px solid #46644f;border-radius:15px;background:linear-gradient(145deg,#103426,#09251b);overflow:hidden;box-shadow:0 16px 45px #0002}.ap-game-head{height:65px;padding:0 18px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ffffff16}.ap-game-head>div{display:grid;grid-template-columns:8px auto;align-items:center;column-gap:8px}.ap-game-head b{font-size:10px;letter-spacing:.15em;color:#e7d4a2}.ap-game-head small{grid-column:2;font-size:10px;color:#91aa9b;margin-top:3px}.ap-live{width:7px;height:7px;border-radius:50%;background:#72d795}.ap-invite{border:1px solid #a78b4d;border-radius:8px;background:#163d2d;color:#ecd9a5;padding:8px 12px;font-size:10px}
.ap-board-wrap{padding:26px 20px 14px;display:grid;place-items:center}.ap-board{width:min(100%,470px);aspect-ratio:1;position:relative;border:7px solid #d3b46b;border-radius:9px;background:#f1ead7;box-shadow:0 12px 30px #00170f66;overflow:hidden}.ap-home{position:absolute;width:40%;height:40%;border:7px solid #fff9;border-radius:8px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:10px;padding:11%;z-index:1}.ap-home i{border:4px solid #fff9;border-radius:50%;background:#ffffff30}.red-home{top:0;left:0;background:#d94c4c}.green-home{top:0;right:0;background:#319b67}.yellow-home{bottom:0;right:0;background:#e8bd4e}.blue-home{bottom:0;left:0;background:#4384d2}.ap-path{position:absolute;background:#e2dac4}.ap-path-h{width:20%;height:100%;left:40%;border-left:1px solid #c9bfa6;border-right:1px solid #c9bfa6}.ap-path-v{height:20%;width:100%;top:40%;border-top:1px solid #c9bfa6;border-bottom:1px solid #c9bfa6}.ap-center{position:absolute;z-index:2;left:40%;top:40%;width:20%;height:20%;display:grid;place-items:center;align-content:center;background:conic-gradient(#d94c4c 0 25%,#319b67 0 50%,#e8bd4e 0 75%,#4384d2 0);color:#fff;text-shadow:0 1px 4px #0008}.ap-center span{font:700 8px Georgia;letter-spacing:.1em}.ap-center b{font-size:24px}.ap-token{position:absolute;z-index:3;width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 5px #0006}.t1{left:19%;top:18%;background:#a92e31}.t2{right:18%;top:18%;background:#176a43}.t3{right:19%;bottom:18%;background:#b58a24}.t4{left:18%;bottom:18%;background:#285aa3}
.ap-players{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:0 18px 15px}.ap-players>div{display:grid;grid-template-columns:30px 1fr;align-items:center;column-gap:8px;padding:8px;border:1px solid #ffffff16;border-radius:9px;background:#061f18}.ap-player-icon{grid-row:span 2;width:29px;height:29px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:800;color:#fff}.p-red{background:#c84c4c}.p-green{background:#27845b}.p-blue{background:#3977bd}.p-yellow{background:#b38b2f}.ap-players b{font-size:10px}.ap-players small{font-size:9px;color:#94ac9d}.ap-game-actions{padding:13px 18px;border-top:1px solid #ffffff16;display:flex;align-items:center;justify-content:space-between}.ap-game-actions button{border:0;border-radius:9px;padding:11px 18px;background:linear-gradient(135deg,#f0d99d,#c69c4e);color:#17271d;font-weight:800;font-size:11px}.ap-game-actions span{font-size:10px;color:#9eb3a5}
.ap-chat{display:flex;flex-direction:column;min-height:650px}.ap-chat-head{height:65px;flex:0 0 65px;padding:0 17px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ffffff18}.ap-chat-head>div{display:flex;flex-direction:column;gap:5px}.ap-chat-head b{font:600 18px Georgia;color:#f1e3bf}.ap-chat-head small{font-size:9px;color:#9eb4a5}.ap-chat-head small .ap-online-dot{width:6px;height:6px;margin-right:5px}.ap-chat-head>button{border:0;background:none;color:#d6c18c}.ap-chat-tabs{display:flex;border-bottom:1px solid #ffffff18}.ap-chat-tabs button{flex:1;padding:13px 8px;border:0;border-bottom:2px solid transparent;background:transparent;color:#a8bbae;font-size:10px}.ap-chat-tabs button.on{border-bottom-color:#d8b96d;color:#f2d99d}.ap-notice{margin:12px 14px 0;padding:9px 10px;border-radius:8px;background:#183d2d;color:#d8c89e;font-size:9px}.ap-messages{padding:14px;display:flex;flex-direction:column;gap:13px;flex:1;min-height:260px;max-height:330px;overflow:auto}.ap-message{max-width:88%;align-self:flex-start}.ap-message.mine{align-self:flex-end}.ap-msg-meta{display:flex;gap:9px;align-items:center;margin:0 4px 5px;font-size:9px;color:#d5c18e}.ap-msg-meta time{color:#799284;font-size:8px}.ap-bubble{padding:10px 12px;border:1px solid #42624e;border-radius:4px 12px 12px 12px;background:#143b2c;color:#e5ebdf;font-size:11px;line-height:1.5}.mine .ap-bubble{border-color:#987c45;border-radius:12px 4px 12px 12px;background:#4a3b21;color:#f4e7c7}.ap-sticker-msg{font-size:24px;padding:5px}.ap-composer{display:flex;gap:7px;align-items:center;padding:12px;border-top:1px solid #ffffff18}.ap-emoji-btn,.ap-send{width:34px;height:34px;flex:0 0 34px;border:1px solid #496650;border-radius:9px;background:#153c2c;color:#f0d99d}.ap-composer input{min-width:0;flex:1;border:1px solid #47644f;border-radius:9px;padding:10px;background:#061d16;color:#f4eedc;font-size:10px;outline:none}.ap-composer input:focus{border-color:#d5b76b}.ap-send{background:#d9b96f;color:#17271d;border-color:#d9b96f;font-weight:900}.ap-preset-btn{min-width:0;flex:1;text-align:left;border:1px solid #47644f;border-radius:9px;padding:10px;background:#061d16;color:#aebfb3;font-size:10px}.ap-quick-picker{display:flex;flex-wrap:wrap;gap:6px;padding:0 13px 12px}.ap-quick-picker button{border:1px solid #4a654f;border-radius:20px;padding:7px 9px;background:#153a2b;color:#e6dfc9;font-size:10px}.ap-sticker-panel{padding:14px;flex:1}.ap-sticker-panel>p{font-size:10px;color:#a9bdb0;margin:0 0 12px}.ap-sticker-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.ap-sticker-grid button{min-height:83px;border:1px solid #45624d;border-radius:10px;background:#0a2a1f;color:#f4eedc;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px}.ap-sticker-grid button:hover{border-color:#d9b96f;background:#143b2b}.ap-sticker-grid span{font-size:23px}.ap-sticker-grid small{font-size:8px;color:#b8c9b9}.ap-art-note{margin-top:13px;padding:9px;border:1px dashed #9d814b66;border-radius:8px;color:#c4b27e;font-size:9px;line-height:1.5}.ap-chat-foot{padding:10px 13px;border-top:1px solid #ffffff14;color:#8da597;font-size:8px;line-height:1.5}.ap-rules{display:flex;flex-wrap:wrap;gap:9px;margin:15px 0 8px}.ap-rules span{padding:8px 10px;border:1px solid #355b47;border-radius:30px;background:#0b2b20;color:#c6d5c9;font-size:9px}.ap-rules span::first-letter{color:#a6d4a8}.ap-disclaimer{text-align:center;color:#789386;font-size:9px;margin-top:15px}
@media(max-width:900px){.ap-layout{grid-template-columns:minmax(0,1fr) minmax(300px,.8fr)}.ap-board-wrap{padding:20px 12px 12px}.ap-players{padding:0 10px 12px}.ap-players>div{padding:6px 4px;grid-template-columns:25px 1fr}.ap-player-icon{width:24px;height:24px}.ap-chat{min-height:610px}}
@media(max-width:700px){.ap-topbar{height:62px;padding:0 14px}.ap-topbar nav{display:none}.ap-brand b{font-size:15px}.ap-mark{width:36px;height:36px}.ap-main{width:calc(100% - 24px);padding-top:18px}.ap-heading{align-items:flex-start;gap:10px;flex-direction:column}.ap-heading h1{font-size:33px}.ap-preview-pill{align-self:flex-start}.ap-modebar{align-items:flex-start;gap:9px;flex-direction:column}.ap-modebar>div{width:100%}.ap-modebar button{flex:1;padding:9px 5px}.ap-layout{grid-template-columns:1fr}.ap-chat{min-height:570px}.ap-board-wrap{padding:16px 12px}.ap-players{padding:0 9px 10px;gap:4px}.ap-players>div{padding:5px 3px;grid-template-columns:22px 1fr;column-gap:5px}.ap-player-icon{width:22px;height:22px}.ap-players b{font-size:9px}.ap-players small{font-size:8px}.ap-game-actions{padding:10px 12px}.ap-chat{min-height:560px}.ap-messages{max-height:300px}.ap-rules{gap:6px}.ap-rules span{font-size:8px;padding:7px 8px}}
`;
