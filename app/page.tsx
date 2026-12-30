"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  Upload,
  UserRoundPlus,
  ChevronDown,
  Sparkles,
  MessageCircle,
  PanelRightClose,
  Send,
  Smile,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Maximize,
  Minimize,
  X,
  Download,
  Check,
  Copy,
  Mic,
  Volume2,
  RotateCcw,
  BookOpen,
  AudioLines,
  ArrowRight,
  Turtle,
  MessagesSquare,
  FileUp,
} from "lucide-react";
import { lengthOf, original, type Deck } from "../lib/content";
import { readFile } from "../lib/pdf";
import { SlideContent, PdfPage, Recorder, useSpeech } from "./Slides";
import { Sharing, useLive, Pointer } from "./Live";
import { Entry } from "./Entry";
import { useRoom, request, type Visit } from "./useRoom";

function Dialog({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="pane">
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button aria-label="Fechar" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
const time = (n: number) =>
  new Date(n).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
const pad = (n: number) => String(n).padStart(2, "0");
const reactions = ["👋", "👏", "❤️", "😂", "🔥", "👍"];
const menu = {
  invite: "Convidar para a aula",
  import: "Importar slides",
  profile: "Seu perfil",
  notes: "Notas de aula",
  grid: "Todos os slides",
  voice: "Treino de pronúncia",
};
type Modal = keyof typeof menu;
export default function Page() {
  const [visit, set] = useState<Visit>();
  const [ly, library] = useState(false);
  function leave() {
    set(undefined);
    library(false);
    history.replaceState(null, "", "/");
    if (document.fullscreenElement) void document.exitFullscreen();
  }
  if (visit) return <Classroom visit={visit} leave={leave} />;
  return <Entry enter={set} ly={ly} library={library} />;
}
function Classroom({ visit, leave }: { visit: Visit; leave: () => void }) {
  const [toast, setToast] = useState(""),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function notify(s: string) {
    setToast(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4500);
  }
  const person = visit.auth ? "Gu" : "Ly";
  const room = useRoom(notify, visit);
  const {
    deck,
    index,
    guest,
    session,
    loading,
    issue,
    name,
    online,
    messages,
    move,
  } = room;
  const total = lengthOf(deck),
    slide = "slides" in deck ? deck.slides[index] : undefined;
  const [modal, setModal] = useState<Modal>(),
    [chat, setChat] = useState(true),
    [text, setText] = useState(""),
    [emoji, setEmoji] = useState(false);
  const [anim, setAnim] = useState(true),
    [full, setFull] = useState(false),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [copied, setCopied] = useState(false),
    [link, setLink] = useState("");
  const [clock, setClock] = useState(""),
    [slow, setSlow] = useState(false),
    [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null);
  const { speak, playing, stop, voices, selected, selectVoice } = useSpeech(
    (s) => (modal === "voice" ? setProblem(s) : notify(s)),
  );
  const key = room.version + "-" + index;
  const words =
    slide?.type === "lesson"
      ? slide.pairs.map((p) => p[0])
      : slide?.type === "cover"
        ? [slide.speech]
        : ["Hi! I’m Ly.", "What’s your name?"];
  useEffect(() => {
    setAnim(localStorage.getItem("heylo-motion") !== "off");
    setClock(time(Date.now()));
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.at(-1)?.id, chat, key]);
  useEffect(() => {
    stop();
    setModal((m) => (m === "voice" ? undefined : m));
  }, [key]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (
        !person ||
        modal ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === "Escape") {
        setEmoji(false);
        setFull(false);
      }
      if (guest || (slide?.type === "quiz" && slide.exam)) return;
      if (e.key === "ArrowRight") move(index + 1);
      if (e.key === "ArrowLeft") move(index - 1);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function show(m: Modal) {
    setEmoji(false);
    setModal(m);
    setProblem("");
    setCopied(false);
    if (m === "invite") void invite();
  }
  function close() {
    if (modal === "voice") stop();
    setModal(undefined);
    setProblem("");
  }
  async function invite() {
    setBusy(true);
    setLink("");
    setProblem("");
    try {
      const id = await room.invite();
      setLink(location.origin + "/?s=" + id);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(f?: File, reset = false) {
    if (!f && !reset) return;
    setBusy(true);
    setProblem("");
    try {
      const d: Deck = f ? await readFile(f) : original;
      await room.replace(d);
      close();
      notify(reset ? "Aula inicial restaurada." : "Slides importados.");
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  async function send(body: string, clear = false) {
    if (sending || !body.trim()) return;
    setSending(true);
    setEmoji(false);
    if ((await room.send(body)) && clear)
      setText((prev) => (prev === body ? "" : prev));
    setSending(false);
  }
  async function fullscreen() {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setFull(false);
    } else {
      setFull(true);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        /* viewport mode */
      }
    }
  }
  const sharing = useLive(session, key, text, !issue && !loading);
  const exam = slide?.type === "quiz" && slide.exam && !loading;
  async function finish() {
    if (
      !session ||
      !confirm(
        "A Ly terminou a atividade? Confirme para encerrar a aula e liberar os slides e o PDF no histórico.",
      )
    )
      return;
    try {
      setBusy(true);
      await request("finish", session, visit.auth);
      leave();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      data-person={person}
      className={"app" + (anim ? " motion" : "") + (full ? " full" : "")}
    >
      <Pointer data={sharing.remote} area="page" />
      <header>
        <div className="headerInner">
          <button
            className="tool back"
            onClick={leave}
            aria-label="Voltar ao menu"
          >
            <ChevronLeft />
            Menu
          </button>
          <div className="identity">
            <img src="/margarida.png" alt="" />
            Lyglush
          </div>
          <span className="vline" />
          <span className="room-title">Sala de aula</span>
          <div className="actions">
            {visit.auth && (
              <button
                className="line"
                disabled={loading || busy}
                onClick={() => show("import")}
                aria-label="Importar slides"
              >
                <Upload />
                <span>Importar slides</span>
              </button>
            )}
            {visit.auth && (
              <button
                className="solid"
                disabled={loading || busy}
                onClick={() => show("invite")}
                aria-label={session ? "Convidar" : "Abrir ao vivo"}
              >
                <UserRoundPlus />
                <span>{session ? "Convidar" : "Abrir ao vivo"}</span>
              </button>
            )}
            {visit.auth && session && (
              <button
                className="line complete"
                aria-label="Confirmar aula encerrada"
                disabled={loading || busy}
                onClick={finish}
              >
                <Check />
                <span className="endLabel">Confirmar aula encerrada</span>
              </button>
            )}
            <span className="vline" />
            <button
              className="profile"
              onClick={() => show("profile")}
              aria-label="Editar perfil"
            >
              <img
                className="avatar"
                src={visit.auth ? "/gu.png" : "/ly.png"}
                alt={person}
              />
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <div className="shareBar">
        {session && !guest && (
          <span>
            {sharing.remote ? "Acompanhando Ly ao vivo" : "Aguardando Ly"}
          </span>
        )}
        {visit.archiveId &&
          (("guide" in deck && deck.guide === "aula-01") ||
            deck.title === "Inglês do zero") && (
            <a
              target="_blank"
              rel="noopener"
              href={"/api/room?guide=" + visit.archiveId}
            >
              Guia de estudo em PDF ↗
            </a>
          )}
      </div>
      <main className={(chat ? "" : "hiddenChat") + (exam ? " examMode" : "")}>
        <section className="stage">
          <div className="stageTitle">
            <h2>{deck.title}</h2>
            {"level" in deck && deck.level && (
              <span className="level">
                {deck.level}
                {deck.level === "A1" && <span>Iniciante</span>}
              </span>
            )}
            <button
              className="motionBtn"
              role="switch"
              aria-checked={anim}
              aria-label="Animações"
              onClick={() => {
                localStorage.setItem("heylo-motion", anim ? "off" : "on");
                setAnim(!anim);
              }}
            >
              <Sparkles />
              <span>Animações</span>
              <i />
            </button>
            {!chat && (
              <button
                className="icon openChat"
                aria-label="Abrir chat"
                onClick={() => setChat(true)}
              >
                <MessagesSquare />
              </button>
            )}
          </div>
          <section className="player">
            <div className="screen">
              <Pointer area="screen" data={sharing.remote} />
              <Sharing.Provider value={sharing}>
                {loading ? (
                  <div className="center">{issue || "Conectando à sala…"}</div>
                ) : "pdf" in deck ? (
                  <PdfPage key={room.version} pdf={deck.pdf} index={index} />
                ) : (
                  slide && (
                    <SlideContent
                      storageKey={person + ":" + key}
                      key={key}
                      slide={slide}
                      lesson={deck.lesson}
                      playing={playing}
                      speak={(t) => speak(t, slow)}
                      reply={(t) => {
                        if (full) void fullscreen();
                        setChat(true);
                        setText(t);
                        setTimeout(() => input.current?.focus(), 40);
                      }}
                    />
                  )
                )}
              </Sharing.Provider>
            </div>
            <div
              className="progress"
              aria-label={`Slide ${index + 1} de ${total}`}
            >
              <i style={{ width: ((index + 1) / total) * 100 + "%" }} />
            </div>
            <div className="toolbar">
              <div className="leftTools">
                {!guest ? (
                  <button
                    className="tool"
                    onClick={() => show("grid")}
                    aria-label="Todos os slides"
                  >
                    <LayoutGrid />
                    <span>Slides</span>
                  </button>
                ) : (
                  <span className="sync">
                    <span className="dot" />
                    {loading || issue ? "Aguardando" : "Sincronizado"}
                  </span>
                )}
              </div>
              <div className="paging">
                {!guest && (
                  <button
                    aria-label="Slide anterior"
                    disabled={!index || loading}
                    onClick={() => move(index - 1)}
                  >
                    <ChevronLeft />
                  </button>
                )}
                <div aria-live="polite">
                  <b>{pad(index + 1)}</b>
                  <span>/</span>
                  {pad(total)}
                </div>
                {!guest &&
                  (index === total - 1 ? (
                    <button
                      className="next"
                      aria-label="Recomeçar"
                      onClick={() => move(0)}
                    >
                      <RotateCcw />
                    </button>
                  ) : (
                    <button
                      className="next"
                      aria-label="Próximo slide"
                      disabled={loading}
                      onClick={() => move(index + 1)}
                    >
                      <ChevronRight />
                    </button>
                  ))}
              </div>
              <div className="rightTools">
                {slide && visit.auth && (
                  <button
                    className="icon"
                    title="Notas de aula"
                    aria-label="Notas de aula"
                    onClick={() => show("notes")}
                  >
                    <NotebookPen />
                  </button>
                )}
                <button
                  className="icon"
                  title={full ? "Sair da tela cheia" : "Tela cheia"}
                  aria-label={full ? "Sair da tela cheia" : "Tela cheia"}
                  onClick={fullscreen}
                >
                  {full ? <Minimize /> : <Maximize />}
                </button>
              </div>
            </div>
          </section>
          {slide && (
            <div className="extras">
              <button
                onClick={() => {
                  stop();
                  show("voice");
                }}
              >
                <Mic /> Treinar pronúncia
              </button>
              <button
                aria-pressed={slow}
                className={slow ? "active" : ""}
                title="Alternar velocidade da pronúncia"
                onClick={() => {
                  stop();
                  setSlow(!slow);
                  if (playing) speak(playing, !slow);
                }}
              >
                {slow ? <Turtle /> : <AudioLines />}
                {slow ? "Áudio lento" : "Áudio normal"}
              </button>
              <select
                aria-label="Voz em inglês"
                value={selected}
                onChange={(e) => {
                  selectVoice(e.target.value);
                  stop();
                }}
              >
                <option value="">Voz automática</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              {!guest && (
                <span className="shortcut">
                  <kbd>←</kbd>
                  <kbd>→</kbd> para navegar
                </span>
              )}
            </div>
          )}
          {issue && <p role="alert">{issue}</p>}
        </section>
        {chat && (
          <aside>
            <Pointer data={sharing.remote} area="chat" />
            <div className="chatHead">
              <MessageCircle />
              <h2>Chat da aula</h2>
              <span className="online">
                <i className="dot" />
                {online} online
              </span>
              <button
                className="icon"
                aria-label="Fechar chat"
                onClick={() => setChat(false)}
              >
                <PanelRightClose />
              </button>
            </div>
            <div className="log" ref={log} role="log">
              <div className="date">Hoje</div>
              <div className="message guide">
                <img src="/margarida.png" alt="" />
                <div>
                  <div className="by">
                    <b>Lyglush</b>
                    <time>{clock}</time>
                  </div>
                  <p>Boas-vindas à aula de inglês! 💜</p>
                  <p>
                    Converse por aqui. Nos exercícios, escreva sua resposta no
                    próprio slide.
                  </p>
                </div>
              </div>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={
                    "message" +
                    (m.author === room.author.current ? " mine" : "")
                  }
                >
                  <span className="avatar">{m.name[0].toUpperCase()}</span>
                  <div>
                    <div className="by">
                      <b>
                        {m.author === room.author.current ? "Você" : m.name}
                      </b>
                      {m.teacher && <BookOpen size={14} />}
                      <time>{time(m.at)}</time>
                    </div>
                    <p>{m.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="compose">
              {guest && (
                <small className="sharedStatus">
                  Ao vivo com Gu · Cursor e digitação compartilhados
                </small>
              )}
              {sharing.remote?.chat && (
                <p className="liveDraft">
                  Ly está digitando · {sharing.remote.chat}
                </p>
              )}
              {slide && (
                <div className="prompt" key={key}>
                  <div>
                    <Sparkles /> Pratique no chat
                  </div>
                  <p>{slide.prompt}</p>
                </div>
              )}
              <div className="reactions">
                {reactions.map((e) => (
                  <button
                    disabled={sending || loading}
                    key={e}
                    onClick={() => send(e)}
                    aria-label={"Enviar " + e}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(text, true);
                }}
              >
                <input
                  ref={input}
                  aria-label="Mensagem"
                  placeholder="Digite uma mensagem..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={600}
                />
                <button
                  className="icon"
                  type="button"
                  aria-label="Emojis"
                  onClick={() => setEmoji(!emoji)}
                >
                  <Smile />
                </button>
                <button
                  className="send"
                  aria-label="Enviar mensagem"
                  disabled={loading || sending || !text.trim()}
                >
                  <Send />
                </button>
                {emoji && (
                  <div className="picker">
                    {[
                      "😊",
                      "😁",
                      "🥳",
                      "😍",
                      "🤔",
                      "😅",
                      "😮",
                      "🤩",
                      "🙋",
                      "💜",
                      "✨",
                      "💯",
                      "👌",
                      "🙏",
                      "🎉",
                      "✅",
                    ].map((icon) => (
                      <button
                        type="button"
                        key={icon}
                        onClick={() => {
                          setText((text + icon).slice(0, 600));
                          setEmoji(false);
                          input.current?.focus();
                        }}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                )}
              </form>
            </div>
          </aside>
        )}
      </main>
      {modal && (
        <Dialog title={menu[modal]} close={close}>
          {modal === "profile" && (
            <form
              className="nameForm"
              onSubmit={(e) => {
                e.preventDefault();
                const n = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                if (n) {
                  room.rename(n);
                  close();
                } else setProblem("Escreva seu nome.");
              }}
            >
              <button
                type="button"
                className="line"
                onClick={() => {
                  close();
                  leave();
                }}
              >
                Trocar perfil
              </button>
              <label>
                Seu nome no chat
                <input
                  name="name"
                  defaultValue={name}
                  maxLength={28}
                  required
                  autoFocus
                />
              </label>
              <button className="solid">
                Salvar <Check />
              </button>
            </form>
          )}
          {modal === "invite" && (
            <>
              <p>
                Quem abrir este link poderá acompanhar os slides e conversar
                pelo chat. O convite vale até a conclusão da aula ou por até 24
                horas.
              </p>
              {busy ? (
                <p>Preparando a sala…</p>
              ) : link ? (
                <>
                  <input
                    readOnly
                    value={link}
                    aria-label="Link da aula"
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    className="solid"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        setCopied(true);
                      } catch {
                        setProblem("Selecione o link e copie manualmente.");
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? "Copiado!" : "Copiar link"}
                  </button>
                  {!guest && (
                    <small>
                      A Ly já pode entrar pelo menu dela. O link também
                      funciona.
                    </small>
                  )}
                </>
              ) : (
                <button className="line" onClick={invite}>
                  Tentar novamente
                </button>
              )}
            </>
          )}
          {modal === "import" && (
            <>
              <p>
                Abra um PDF de até 2,9 MB ou uma aula interativa em JSON.{" "}
                {session
                  ? "A turma verá a nova apresentação."
                  : "Você pode convidar a turma depois de importar."}
              </p>
              <input
                hidden
                type="file"
                ref={file}
                accept=".pdf,.json"
                onChange={(e) => upload(e.target.files?.[0])}
              />
              <button
                disabled={busy}
                className="drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy) upload(e.dataTransfer.files[0]);
                }}
                onClick={() => file.current?.click()}
              >
                <FileUp />
                {busy ? "Abrindo…" : "Selecionar arquivo"}
                <small>ou arraste o arquivo aqui</small>
              </button>
              <a className="tool" href="/aula-01.json" download>
                <Download /> Baixar a aula 01 em JSON
              </a>
              <button
                disabled={busy}
                className="tool"
                onClick={() => upload(undefined, true)}
              >
                <RotateCcw /> Restaurar a aula inicial
              </button>
            </>
          )}
          {modal === "grid" && (
            <div className="list">
              {Array.from({ length: total }, (_, i) => (
                <button
                  className={index === i ? "selected" : ""}
                  key={i}
                  onClick={() => {
                    move(i);
                    close();
                  }}
                >
                  <b>{pad(i + 1)}</b>
                  {"slides" in deck
                    ? deck.slides[i].title
                    : "Página " + (i + 1)}
                  <ArrowRight />
                </button>
              ))}
            </div>
          )}
          {modal === "notes" && slide && (
            <>
              <h3>{slide.title}</h3>
              <p>{slide.tip}</p>
            </>
          )}
          {modal === "voice" && (
            <>
              <div className="samples">
                {words.map((word, i) => (
                  <button key={i} onClick={() => speak(word, slow)}>
                    <Volume2 />
                    {word}
                  </button>
                ))}
              </div>
              <button
                className="tool"
                onClick={() => {
                  stop();
                  setSlow(!slow);
                  if (playing) speak(playing, !slow);
                }}
              >
                <Turtle />
                {slow ? "Usar velocidade normal" : "Usar áudio lento"}
              </button>
              <Recorder notify={setProblem} />
            </>
          )}
          {problem && <p role="alert">{problem}</p>}
        </Dialog>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
