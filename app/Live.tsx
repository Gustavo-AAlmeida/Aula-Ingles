import { createContext, useRef, useEffect, useState } from "react";
import { MousePointer2 } from "lucide-react";
import type { Live, Session } from "../lib/content";
import { request } from "./useRoom";
export const Sharing = createContext<{
  remote: Live | null;
  report: (v: Partial<Live>) => void;
}>({ remote: null, report: () => {} });
function empty(key: string): Live {
  return {
    key,
    area: "none",
    x: 0,
    y: 0,
    answers: [],
    draft: "",
    chat: "",
    done: false,
    step: 0,
  };
}
export function useLive(
  session: Session | undefined,
  key: string,
  chat: string,
  enabled: boolean,
) {
  const current = useRef(empty(key));
  if (current.current.key !== key) current.current = empty(key);
  current.current.chat = chat;
  const [latest, set] = useState<Live | null>(null);
  useEffect(() => {
    if (!session || !enabled) return;
    const { id, secret } = session;
    let closed = false,
      timer: ReturnType<typeof setTimeout>,
      last = "",
      sent = 0;
    function move(e: PointerEvent) {
      const el = (e.target as HTMLElement).closest(".screen,aside");
      const rect = (el || document.body).getBoundingClientRect();
      Object.assign(current.current, {
        area: el?.matches("aside") ? "chat" : el ? "screen" : "page",
        x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
        y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
      });
    }
    function hide() {
      current.current.area = "none";
    }
    async function sync() {
      try {
        if (secret) {
          const r = await request("watch", { id, secret });
          if (!closed) set(r.live);
        } else {
          const json = JSON.stringify(current.current);
          if (json !== last || Date.now() - sent > 2200) {
            await request("share", { id, live: current.current });
            last = json;
            sent = Date.now();
          }
        }
      } catch {
        if (!closed) set(null);
      }
      if (!closed) timer = setTimeout(sync, secret ? 180 : 95);
    }
    if (!secret) {
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerleave", hide);
    }
    sync();
    return () => {
      closed = true;
      clearTimeout(timer);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", hide);
    };
  }, [session, key, enabled]);
  return {
    remote: latest?.key === key ? latest : null,
    report: (data: Partial<Live>) => Object.assign(current.current, data),
  };
}
export function Pointer({
  data,
  area,
}: {
  data: Live | null;
  area: Live["area"];
}) {
  if (!data || data.area !== area) return null;
  return (
    <div
      className="lyCursor"
      style={{ left: data.x * 100 + "%", top: data.y * 100 + "%" }}
    >
      <MousePointer2 fill="#ff8dc5" />
      <b>Ly</b>
    </div>
  );
}
