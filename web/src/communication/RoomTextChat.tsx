import { useLayoutEffect, useRef } from "react";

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
  const dockRef = useRef<DockElement | null>(null);
  const roomChatEnabled = enabled || mySeat >= 0;
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  useLayoutEffect(() => {
    const dock = document.createElement("ambaro-room-chat") as DockElement;
    const handleSend = (event: Event) => {
      const text = (event as CustomEvent<{ text?: unknown }>).detail?.text;
      if (typeof text === "string") onSendRef.current(text);
    };
    dock.addEventListener("am-room-chat-send", handleSend);
    /* Mount directly under body: the game shell clips its children on Ludo and Snakes. */
    document.body.appendChild(dock);
    dockRef.current = dock;
    return () => {
      dock.removeEventListener("am-room-chat-send", handleSend);
      dock.remove();
      dockRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const dock = dockRef.current;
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

  return null;
}
