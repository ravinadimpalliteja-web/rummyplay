import { useEffect, useRef } from "react";

export type RoomTextMessage = { id: string; seat: number; name: string; text: string; at: number };
export type RoomTextChatState = { enabled: boolean; maxLength: number; messages: RoomTextMessage[] };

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
    dock.enabled = enabled;
    dock.game = game;
    dock.mySeat = mySeat;
    dock.maxLength = maxLength;
    dock.messages = messages;
    dock.notice = notice;
  }, [enabled, game, mySeat, maxLength, messages, notice]);

  return <div ref={host} aria-hidden={!enabled} />;
}
