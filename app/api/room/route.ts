import { Redis } from "@upstash/redis";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  schema,
  documentSchema,
  original,
  liveSchema,
  type Live,
  lengthOf,
  type Deck,
  type State,
  type Message,
} from "../../../lib/content";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const db = url && token ? new Redis({ url, token }) : null;
const dir = process.env.LYGLUSH_DATA_DIR || join(homedir(), ".lyglush");
const file = (k: string) => join(dir, k + ".json");
function readLocal(k: string) {
  return existsSync(file(k)) ? JSON.parse(readFileSync(file(k), "utf8")) : null;
}
function storeLocal(k: string, value: unknown, exclusive = false) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(file(k), JSON.stringify(value), {
    flag: exclusive ? "wx" : "w",
    mode: 0o600,
  });
}
type HistoryRow = { id: string; title: string; date: number };
const localAuth = new Map<string, number>();
let failures = 0,
  windowStart = 0;
const ttl = 24 * 3600;
type Local = {
  secret: string;
  state: State;
  deck: Deck;
  messages: Message[];
  live?: Live & { at: number };
  members: Map<string, number>;
  expires: number;
};
const cache = globalThis as typeof globalThis & {
  lyglushRooms?: Map<string, Local>;
};
const rooms = (cache.lyglushRooms ??= new Map<string, Local>());
const room = z.object({ id: z.uuid(), secret: z.uuid().optional() });
const meta = room.extend({ author: z.uuid() });
const payload = z.discriminatedUnion("action", [
  room.extend({ action: z.literal("watch") }),
  room.extend({ action: z.literal("share"), live: liveSchema }),
  z.object({ action: z.literal("library") }),
  z.object({
    action: z.literal("login"),
    password: z.string().min(1).max(250),
    setup: z.boolean(),
  }),
  z.object({ action: z.literal("archive"), id: z.uuid() }),
  room.extend({ action: z.literal("finish") }),
  z.object({
    action: z.literal("create"),
    deck: z.union([schema, documentSchema]),
    index: z.int().min(0).max(99),
  }),
  meta.extend({
    action: z.literal("read"),
    version: z.uuid().optional(),
    beat: z.boolean(),
  }),
  meta.extend({
    action: z.literal("say"),
    text: z.string().trim().min(1).max(600),
    name: z.string().trim().min(1).max(28),
  }),
  room.extend({
    action: z.literal("move"),
    index: z.int().min(0).max(99),
    version: z.uuid(),
  }),
  room.extend({
    action: z.literal("replace"),
    deck: z.union([schema, documentSchema]),
  }),
]);
function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("guide");
  if (!id || !z.uuid().safeParse(id)) return fail(404, "Guia indisponível.");
  const deck = db ? await db.get<Deck>("ly:archive:" + id) : readLocal(id);
  if (!deck || (deck.guide !== "aula-01" && deck.title !== "Inglês do zero"))
    return fail(404, "Aula ainda não concluída.");
  return new Response(
    readFileSync(join(process.cwd(), "guides", "aula-01.pdf")),
    {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline; filename=Lyglush-Aula-01.pdf",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail(415, "Formato inválido.");
  if (Number(req.headers.get("content-length")) > 4250000)
    return fail(413, "Arquivo muito grande.");
  if (!db && process.env.VERCEL)
    return fail(
      503,
      "Para convidar a turma, conecte o Upstash Redis ao projeto na Vercel e faça um novo deploy.",
    );
  const body = payload.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "Confira os dados da aula.");
  const data = body.data;
  const now = Date.now();
  try {
    if (!db)
      for (const [id, row] of rooms) if (row.expires <= now) rooms.delete(id);

    const env = process.env.GU_PASSWORD;
    const localSetup =
      !env &&
      !process.env.VERCEL &&
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(req.url).hostname);
    const saved = localSetup ? readLocal("password") : null;
    const active = async () =>
      db ? await db.get<string>("ly:active") : [...rooms.keys()].at(-1);
    const history = async (): Promise<HistoryRow[]> =>
      db ? await db.lrange("ly:history", 0, -1) : readLocal("history") || [];
    if (data.action === "library")
      return Response.json({
        active: await active(),
        history: await history(),
        setup: localSetup && !saved,
      });
    if (data.action === "archive") {
      const deck = db
        ? await db.get("ly:archive:" + data.id)
        : readLocal(data.id);
      return deck ? Response.json({ deck }) : fail(404, "Aula indisponível.");
    }
    if (data.action === "login") {
      const key = "ly:login:" + Math.floor(now / 60000);
      if (db) {
        const [n] = await db
          .pipeline()
          .incr(key)
          .expire(key, 70)
          .exec<[number, number]>();
        if (n > 12) return fail(429, "Aguarde um minuto.");
      } else {
        if (now - windowStart > 60000) {
          failures = 0;
          windowStart = now;
        }
        if (++failures > 12) return fail(429, "Aguarde um minuto.");
      }
      if (!env && !saved) {
        return fail(403, "Defina GU_PASSWORD no servidor.");
      } else {
        const salt = env ? randomUUID() : saved.salt;
        if (
          !timingSafeEqual(
            scryptSync(data.password, salt, 32),
            env ? scryptSync(env, salt, 32) : Buffer.from(saved.hash, "hex"),
          )
        )
          return fail(403, "Senha incorreta.");
      }
      const auth = randomUUID();
      if (db) await db.set("ly:auth:" + auth, "ok", { ex: ttl });
      else localAuth.set(auth, now + ttl * 1000);
      const id = await active();
      const secret = id
        ? db
          ? await db.get(id)
          : rooms.get(id)?.secret
        : null;
      return Response.json({ auth, session: secret ? { id, secret } : null });
    }
    if (["create", "finish", "replace", "move"].includes(data.action)) {
      const auth = req.headers.get("x-gu") || "";
      if (
        !z.uuid().safeParse(auth).success ||
        !(db
          ? await db.get("ly:auth:" + auth)
          : (localAuth.get(auth) || 0) > now)
      )
        return fail(403, "Entre novamente como Gu.");
    }
    if (data.action === "create") {
      if (await active())
        return fail(
          409,
          "Já existe uma sala. Volte ao menu e entre novamente.",
        );
      const id = randomUUID(),
        secret = randomUUID(),
        version = randomUUID();
      const total = lengthOf(data.deck);
      const state = { version, total, index: Math.min(data.index, total - 1) };
      if (db) {
        const ip = req.headers.get("x-real-ip") ?? "local";
        const key = "create:" + ip + ":" + Math.floor(now / 60000);
        const [n] = await db
          .pipeline()
          .incr(key)
          .expire(key, 90)
          .exec<[number, number]>();
        if (n > 10)
          return fail(429, "Aguarde um minuto para criar outra sala.");
        await db
          .multi()
          .set("ly:active", id, { ex: ttl })
          .set(id, secret, { ex: ttl })
          .set(id + ":state", state, { ex: ttl })
          .set(id + ":deck", data.deck, { ex: ttl })
          .exec();
      } else {
        if (rooms.size >= 100)
          return fail(429, "Limite de salas locais atingido.");
        rooms.set(id, {
          secret,
          state,
          deck: data.deck,
          messages: [],
          members: new Map(),
          expires: now + ttl * 1000,
        });
      }
      return Response.json({ id, secret, ...state });
    }
    const { id, secret } = data;
    const local = rooms.get(id);
    const expired = () => fail(404, "Esta sala expirou ou não existe.");
    if (!db && !local) return expired();
    if (data.action === "share") {
      const state = db ? await db.get<State>(id + ":state") : local!.state;
      if (!state) return expired();
      if (data.live.key !== state.version + "-" + state.index)
        return fail(409, "Slide alterado.");
      const live = { ...data.live, at: now };
      if (db) await db.set(id + ":live", live, { ex: 6 });
      else local!.live = live;
      return Response.json({ ok: true });
    }
    if (data.action === "watch") {
      const owner = db ? await db.get<string>(id) : local!.secret;
      if (!owner || secret !== owner)
        return fail(403, "Acesso exclusivo do Gu.");
      const live = db
        ? await db.get<Live & { at: number }>(id + ":live")
        : local!.live;
      return Response.json({
        live: live && now - live.at < 6000 ? live : null,
      });
    }
    if (data.action === "read") {
      let state: State | null,
        online: number,
        messages: Message[],
        deck: Deck | undefined;
      if (db) {
        const p = db
          .pipeline()
          .get(id + ":state")
          .lrange(id + ":chat", 0, -1);
        if (data.beat)
          p.zadd(id + ":online", { score: now, member: data.author }).expire(
            id + ":online",
            60,
          );
        p.zcount(id + ":online", now - 30000, "+inf");
        const results = await p.exec();
        state = results[0] as State | null;
        if (!state) return expired();
        messages = results[1] as unknown as Message[];
        online = Number(results.at(-1));
        if (state.version !== data.version)
          deck = (await db.get<Deck>(id + ":deck")) ?? original;
      } else {
        state = local!.state;
        if (data.beat) local!.members.set(data.author, now);
        for (const [member, last] of local!.members)
          if (now - last > 30000) local!.members.delete(member);
        online = local!.members.size;
        messages = local!.messages;
        if (state.version !== data.version) deck = local!.deck;
      }
      return Response.json({ ...state, online, deck, messages });
    }
    const host = db ? await db.get<string>(id) : local!.secret;
    if (!host) return expired();
    const teacher = host === secret;
    if (data.action === "say") {
      const msg = {
        id: randomUUID(),
        at: now,
        name: data.name,
        text: data.text,
        author: data.author,
        teacher,
      };
      if (db) {
        const key = id + ":rate:" + Math.floor(now / 10000);
        const [n] = await db
          .pipeline()
          .incr(key)
          .expire(key, 15)
          .exec<[number, number]>();
        if (n > 80)
          return fail(429, "Muitas mensagens. Aguarde alguns segundos.");
        await db
          .multi()
          .rpush(id + ":chat", msg)
          .ltrim(id + ":chat", -100, -1)
          .expire(id + ":chat", ttl)
          .exec();
      } else {
        local!.messages = [...local!.messages.slice(-99), msg];
      }
      return Response.json(msg);
    }
    if (!teacher) return fail(403, "Só quem criou a sala pode mudar o slide.");

    if (data.action === "finish") {
      const deck = db ? await db.get<Deck>(id + ":deck") : local!.deck;
      if (!deck || (await active()) !== id) return expired();
      const row = {
        id,
        title: deck.title,
        date: now,
        ...("slides" in deck
          ? {
              lesson: deck.lesson,
              summary:
                deck.summary ||
                deck.slides
                  .slice(1, 5)
                  .map((s) => s.title)
                  .join(" · "),
              guide: deck.guide,
            }
          : {}),
      };
      if (db)
        await db
          .multi()
          .set("ly:archive:" + id, deck)
          .lpush("ly:history", row)
          .del(
            id + ":live",
            "ly:active",
            id,
            id + ":deck",
            id + ":state",
            id + ":online",
            id + ":chat",
          )
          .exec();
      else {
        storeLocal(id, deck);
        storeLocal("history", [row, ...(await history())]);
        rooms.delete(id);
      }
      return Response.json({ done: true });
    }
    if (data.action === "replace") {
      const state = {
        index: 0,
        total: lengthOf(data.deck),
        version: randomUUID(),
      };
      if (db) {
        const left = await db.ttl(id);
        if (left < 1) return expired();
        await db
          .multi()
          .set(id + ":deck", data.deck, { ex: left })
          .set(id + ":state", state, { ex: left })
          .exec();
      } else {
        local!.deck = data.deck;
        local!.state = state;
      }
      return Response.json(state);
    }
    const state = db ? await db.get<State>(id + ":state") : local!.state;
    if (!state) return expired();
    if (state.version !== data.version || data.index >= state.total)
      return fail(409, "A apresentação mudou. Tente novamente.");
    state.index = data.index;
    if (db) await db.set(id + ":state", state, { keepTtl: true, xx: true });
    else local!.state = state;
    return Response.json(state);
  } catch {
    return fail(
      503,
      "Não foi possível conectar à sala. Verifique a conexão e o Redis.",
    );
  }
}
