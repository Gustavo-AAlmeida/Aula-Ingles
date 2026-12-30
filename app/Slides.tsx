import { useState, useRef, useEffect } from "react";
import {
  Volume2,
  Lightbulb,
  Mic,
  Square,
  RotateCcw,
  AudioLines,
} from "lucide-react";
import { Written } from "./Written";
import type { Slide } from "../lib/content";
import { openPdf } from "../lib/pdf";

export function PdfPage({ pdf, index }: { pdf: string; index: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<Awaited<ReturnType<typeof openPdf>>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    const promise = openPdf(pdf);
    promise
      .then((d) => {
        if (!disposed) setDoc(d);
      })
      .catch(() => setError(true));
    return () => {
      disposed = true;
      promise.then((d) => d.loadingTask.destroy()).catch(() => {});
    };
  }, [pdf]);
  useEffect(() => {
    if (!doc) return;
    let disposed = false;
    let cancel = () => {};
    doc
      .getPage(index + 1)
      .then((page) => {
        if (disposed || !canvas.current) return;
        const viewport = page.getViewport({ scale: 1 });
        const view = page.getViewport({
          scale: Math.min(2304 / viewport.width, 1600 / viewport.height),
        });
        const el = canvas.current;
        el.width = view.width;
        el.height = view.height;
        const task = page.render({ canvas: el, viewport: view });
        cancel = () => task.cancel();
        return task.promise;
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
      cancel();
    };
  }, [index, doc]);
  return (
    <div className="pdf">
      {error ? (
        "Não foi possível mostrar esta página."
      ) : !doc ? (
        "Abrindo PDF…"
      ) : (
        <canvas key={index} ref={canvas} aria-label={`Página ${index + 1}`} />
      )}
    </div>
  );
}

export function Recorder({ notify }: { notify: (s: string) => void }) {
  const rec = useRef<MediaRecorder | null>(null);
  const [busy, setBusy] = useState(false),
    [url, setUrl] = useState(""),
    [recording, setRecording] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function toggle() {
    if (recording) {
      rec.current?.stop();
      return;
    }
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      window.speechSynthesis?.cancel();
      setUrl("");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      rec.current = recorder;
      recorder.ondataavailable = (e) => {
        if (alive.current && e.data.size) setUrl(URL.createObjectURL(e.data));
      };
      const timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 15000);
      recorder.onstop = () => {
        clearTimeout(timer);
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (alive.current) setRecording(false);
      };
      recorder.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      notify(
        "Permita o uso do microfone em um navegador com HTTPS ou localhost.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="recorder">
      <p>
        Ouça o exemplo e grave até 15 segundos. Compare sua voz com o modelo. A
        gravação fica neste aparelho e some ao fechar o treino.
      </p>
      <button
        className={recording ? "solid recording" : "solid"}
        disabled={busy}
        onClick={toggle}
      >
        {recording ? <Square /> : url ? <RotateCcw /> : <Mic />}
        {recording
          ? "Parar gravação"
          : busy
            ? "Aguardando permissão…"
            : url
              ? "Gravar de novo"
              : "Gravar minha voz"}
      </button>
      {url && <audio controls src={url} />}
    </div>
  );
}

export function useSpeech(notify: (s: string) => void) {
  const [playing, setPlaying] = useState("");
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]),
    [selected, setSelected] = useState("");
  const sequence = useRef(0);
  function selectVoice(id: string) {
    setSelected(id);
    localStorage.setItem("lyglush-voice", id);
  }
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    function load() {
      const all = synth.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
      setVoices(all);
      const saved = localStorage.getItem("lyglush-voice");
      setSelected(
        all.find((v) => v.voiceURI === saved)?.voiceURI ??
          (saved === ""
            ? ""
            : (all.find((v) => /zira|aria|jenny|samantha|female/i.test(v.name))
                ?.voiceURI ?? "")),
      );
    }
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, []);
  function speak(text: string, slow = false) {
    if (!window.speechSynthesis) {
      notify("Este navegador não oferece leitura em voz alta.");
      return;
    }
    const synth = window.speechSynthesis;
    const id = ++sequence.current;
    synth.cancel();
    const voice =
      voices.find((v) => v.voiceURI === selected) ??
      voices.find((v) => v.lang === "en-US") ??
      voices[0];
    const phrase = text
      .replaceAll("’", "'")
      .replace(/\bLy\b/g, "Lee")
      .replace(/\bGu\b/g, "Goo");
    setPlaying(text);
    function play() {
      const u = new SpeechSynthesisUtterance(phrase);
      active.current = u;
      if (voice) u.voice = voice;
      u.lang = voice?.lang || "en-US";
      u.rate = slow ? 0.68 : 0.87;
      u.onend = () => {
        if (sequence.current === id) setPlaying("");
      };
      u.onerror = (e) => {
        if (sequence.current === id) {
          setPlaying("");
          if (!["interrupted", "canceled"].includes(e.error))
            notify("Verifique a voz em inglês ou escolha outra opção.");
        }
      };
      synth.speak(u);
    }
    play();
  }
  function stop() {
    sequence.current++;
    window.speechSynthesis?.cancel();
    setPlaying("");
  }
  useEffect(
    () => () => {
      sequence.current++;
      window.speechSynthesis?.cancel();
    },
    [],
  );
  return { speak, playing, voices, selected, selectVoice, stop };
}
export function SlideContent({
  storageKey,
  slide: s,
  lesson,
  playing,
  speak,
  reply,
}: {
  storageKey: string;
  slide: Slide;
  lesson: string;
  playing: string;
  speak: (text: string) => void;
  reply: (text: string) => void;
}) {
  const sound = (word: string) =>
    playing === word ? <AudioLines className="wave" /> : <Volume2 />;
  if (s.type === "cover")
    return (
      <article className="cover">
        <svg viewBox="0 0 960 540" className="doodles" aria-hidden="true">
          <g
            fill="none"
            stroke="white"
            strokeWidth="5"
            strokeLinecap="round"
            opacity=".9"
          >
            <path d="M-14 447Q30 423 38 458T1 485Q-10 461 42 463T104 504 191 560" />
            <path d="M755 -12C733 48 776 57 823 26S897 18 887 43 851 47 868 22 941 13 978 52" />
            <path d="M446 131l9 -32m9 45 29 -22m-13 40 22 -4" />
          </g>
          <g fill="#fff">
            <path d="M531 400Q534 437 563 441Q533 444 531 478Q528 444 498 441Q526 437 531 400" />
            <path d="M910 338Q913 360 932 363Q913 365 910 389Q907 365 886 363Q906 360 910 338" />
          </g>
        </svg>
        <div className="intro">
          <span className="sticker">{lesson}</span>
          <h1
            lang="en"
            style={s.title.length > 7 ? { fontSize: "8cqw" } : undefined}
          >
            {s.title}
          </h1>
          <svg className="underline" viewBox="0 0 364 26" aria-hidden="true">
            <path
              d="M6 20Q138 -5 357 14Q240 11 187 22"
              stroke="#ffdc50"
              strokeWidth="10"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <h2>{s.subtitle}</h2>
          <small className="soundtip">
            {s.speech === "Hello!" ? "Som aproximado · he-LÔU" : ""}
          </small>
          <button className="listen" onClick={() => speak(s.speech)}>
            {sound(s.speech)} Ouvir pronúncia
          </button>
        </div>
        <img
          src="/margarida.png"
          className="star"
          alt="Gatinho no centro de uma margarida"
        />
      </article>
    );
  if (s.type === "quiz")
    return (
      <Written storeKey={storageKey} slide={s} speak={speak} reply={reply} />
    );
  return (
    <article className={"inside " + s.type}>
      <span className="unit">
        {s.type === "finish" ? "Prática oral" : lesson}
      </span>
      <h1>{s.title}</h1>
      <h2>{s.subtitle}</h2>
      <>
        <div className="examples">
          {s.pairs.map(([en, pt], i) => (
            <div
              className="pair"
              key={i}
              style={{ animationDelay: i * 75 + "ms" }}
            >
              {s.type === "lesson" ? (
                <button
                  lang="en"
                  onClick={() => speak(en)}
                  title="Ouvir em inglês"
                >
                  {sound(en)}
                  <span>
                    {en}
                    <small lang="pt-BR">{s.sounds?.[i]}</small>
                  </span>
                </button>
              ) : (
                <b>{en}</b>
              )}
              <span>{pt}</span>
            </div>
          ))}
        </div>
        <p className="hint">
          <Lightbulb />
          {s.note}
        </p>
      </>
    </article>
  );
}
