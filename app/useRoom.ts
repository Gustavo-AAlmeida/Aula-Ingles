import { useEffect, useRef, useState } from "react";
import {
  original,
  lengthOf,
  type Session,
  type Snapshot,
  type Message,
  type Deck,
} from "../lib/content";

function generateId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (v, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function request(action: string, body: object, auth = "") {
  const r = await fetch("/api/room", {
    method: "POST",
    headers: { "x-gu": auth, "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await r
    .json()
    .catch(() => ({ error: "Não foi possível processar a solicitação." }));
  if (!r.ok) throw Object.assign(new Error(result.error), { status: r.status });
  return result;
}
export type Visit = {
  auth?: string;
  session?: Session;
  archive?: Deck;
  archiveId?: string;
};
export function useRoom(notify: (s: string) => void, visit: Visit) {
  const [deck, setDeck] = useState<Deck>(visit.archive ?? original),
    [index, setIndex] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]),
    [name, setName] = useState(visit.auth ? "Gu" : "Ly");
  const [session, setSession] = useState<Session | undefined>(visit.session),
    [online, setOnline] = useState(1);
  const [issue, setIssue] = useState(""),
    [loading, setLoading] = useState(false),
    [guest, setGuest] = useState(!visit.auth && !!visit.session);
  const [version, setVersion] = useState(visit.archiveId || "start");
  const author = useRef(""),
    revision = useRef<string | undefined>(undefined),
    last = useRef(0);
  const writes = useRef(Promise.resolve()),
    pending = useRef(0);
  useEffect(() => {
    const kind = visit.auth ? "teacher" : "guest";
    author.current =
      sessionStorage.getItem("heylo-author-" + kind) || generateId();
    sessionStorage.setItem("heylo-author-" + kind, author.current);
    setGuest(!visit.auth && !!visit.session);
    setLoading(!!visit.session);
  }, []);
  function rename(n: string) {
    setName(n);
    localStorage.setItem("heylo-name-" + (guest ? "guest" : "teacher"), n);
  }
  useEffect(() => {
    if (!session) return;
    let dead = false,
      timer: ReturnType<typeof setTimeout>,
      pulse = 0;
    async function poll() {
      if (dead) return;
      try {
        const started = last.current;
        const beat = Date.now() - pulse > 10000;
        const snap: Snapshot = await request("read", {
          ...session,
          version: revision.current,
          author: author.current,
          beat,
        });
        if (dead) return;
        if (beat) pulse = Date.now();
        if (started === last.current && !pending.current) {
          if (snap.deck) {
            setDeck(snap.deck);
            revision.current = snap.version;
            setVersion(snap.version);
          }
          setIndex(snap.index);
          setMessages(snap.messages);
        }
        setOnline(Math.max(1, snap.online));
        setIssue("");
        setLoading(false);
      } catch (e) {
        if (dead) return;
        if ([400, 404].includes((e as { status: number }).status)) {
          if (!session?.secret) {
            setIssue("Sala encerrada. Volte ao menu para acessar o histórico.");
            setLoading(true);
            return;
          }
          sessionStorage.removeItem("heylo-host");
          setSession(undefined);
          setLoading(false);
          setOnline(1);
          setIssue("");
          notify("A sala anterior expirou. Crie outro convite para continuar.");
          return;
        }
        setIssue("Tentando reconectar…");
      }
      timer = setTimeout(poll, document.hidden ? 5500 : 1650);
    }
    poll();
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [session]);
  async function invite() {
    if (session) return session.id;
    const { id, secret, version } = await request(
      "create",
      { deck, index },
      visit.auth,
    );
    const s = { id, secret };
    revision.current = version;
    setSession(s);
    setVersion(version);

    setMessages([]);
    return id as string;
  }
  async function replace(next: Deck) {
    if (guest) return;
    if (session) {
      pending.current++;
      try {
        await writes.current;
        const response = await request(
          "replace",
          { ...session, deck: next },
          visit.auth,
        );
        revision.current = response.version;
        setVersion(response.version);
      } finally {
        pending.current--;
        last.current++;
      }
    } else setVersion(generateId());
    setDeck(next);
    setIndex(0);
  }
  function move(to: number) {
    if (guest || loading || to < 0 || to >= lengthOf(deck)) return;
    setIndex(to);
    if (session) {
      pending.current++;
      writes.current = writes.current.then(async () => {
        try {
          await request(
            "move",
            {
              ...session,
              version: revision.current,
              index: to,
            },
            visit.auth,
          );
        } catch {
          notify("Não foi possível sincronizar o slide. Tente novamente.");
        } finally {
          pending.current--;
          last.current++;
        }
      });
    }
  }
  async function send(text: string) {
    text = text.trim();
    if (!text || loading) return false;
    const body = { author: author.current, name, text };
    try {
      const msg: Message = session
        ? await request("say", { ...session, ...body })
        : { ...body, id: generateId(), at: Date.now(), teacher: !!visit.auth };
      last.current++;
      setMessages((prev) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-99), msg],
      );
      return true;
    } catch (e) {
      notify((e as Error).message);
      return false;
    }
  }
  return {
    guest,
    online,
    issue,
    loading,
    name,
    rename,
    session,
    deck,
    index,
    messages,
    author,
    version,
    move,
    replace,
    invite,
    send,
  };
}
