import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type RoomTextMessage = { id: string; seat: number; name: string; text: string; at: number };
export type RoomTextChatState = { enabled: boolean; scope?: string; maxLength: number; messages: RoomTextMessage[] };

type DockElement = HTMLElement & {
  enabled: boolean;
  game: string;
  mySeat: number;
  maxLength: number;
  messages: RoomTextMessage[];
  notice: string;
};

type Props = {
  enabled: boolean;
  game: string;
  mySeat: number;
  messages?: RoomTextMessage[];
  maxLength?: number;
  notice?: string;
  onSend: (text: string) => void;
};

export default function RoomTextChat({ enabled, game, mySeat, messages = [], maxLength = 240, notice = "", onSend }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const roomChatEnabled = enabled || mySeat >= 0;
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  useEffect(() => {
    const target = host.current;
    if (!target) return;
    const dock = document.createElement("ambaro-room-chat") as DockElement;
    const handleSend = (event: Event) => {
      const text = (event as CustomEvent<{ text?: unknown }>).detail?.text;
      if (typeof text === "string") onSendRef.current(text);
    };
    dock.addEventListener("am-room-chat-send", handleSend);
    target.appendChild(dock);
    return () => {
      dock.removeEventListener("am-room-chat-send", handleSend);
      dock.remove();
    };
  }, []);

  useEffect(() => {
    const dock = host.current?.firstElementChild as DockElement | null;
    if (!dock) return;
    dock.game = game;
    dock.mySeat = mySeat;
    dock.maxLength = maxLength;
    dock.messages = messages;
    dock.notice = notice;
    /* Private React room screens have a real seat even if they reconnect to an older view
       that predates the roomChat flag. Local games use -1 and keep the dock hidden. */
    dock.enabled = roomChatEnabled;
  }, [roomChatEnabled, game, mySeat, maxLength, messages, notice]);

  /* Ludo and Snakes use a clipped, full-screen game shell. Portal the fixed dock to body so that
     shell overflow and stacking contexts cannot hide it; the custom element remains shared. */
  return createPortal(<div ref={host} aria-hidden={!roomChatEnabled} />, document.body);
}
