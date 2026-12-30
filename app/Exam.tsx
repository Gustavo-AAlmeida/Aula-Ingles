import { useState, useEffect, useRef } from "react";
import { Volume2, Check, RotateCcw, Send } from "lucide-react";
import type { Slide } from "../lib/content";
import { Sharing } from "./Live";
import { useContext } from "react";
import { check } from "./Written";
type Questions = Extract<Slide, { type: "quiz" }>["questions"];
export function Exam({
  questions,
  storeKey,
  speak,
  reply,
}: {
  questions: Questions;
  storeKey: string;
  speak: (s: string) => void;
  reply: (s: string) => void;
}) {
  const key = storeKey + "-test";
  const initial = { answers: questions.map(() => ""), done: false };
  const [state, set] = useState(initial),
    [popup, pop] = useState(""),
    [review, show] = useState(false);
  const { remote, report } = useContext(Sharing);
  useEffect(() => {
    report(state);
  }, [state]);
  const { answers, done } =
    remote && remote.answers.length === questions.length ? remote : state;
  const dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const saved = sessionStorage.getItem(key);
    if (saved) set(JSON.parse(saved));
  }, [key]);
  function save(data: typeof initial) {
    set(data);
    sessionStorage.setItem(key, JSON.stringify(data));
  }
  function change(i: number, value: string) {
    if (!done)
      save({ done, answers: answers.map((a, k) => (k === i ? value : a)) });
  }
  const results = questions.map((q, i) => check(q, answers[i]));
  const score = results.filter((r) => r.ok).length;
  const count = answers.filter((s) => s.trim()).length;
  useEffect(() => {
    if (!popup) return;
    dialog.current?.showModal();
    if (popup === "loading") {
      const timer = setTimeout(() => pop("score"), 1200);
      return () => clearTimeout(timer);
    }
  }, [popup]);
  function close(view = false) {
    show(view);
    pop("");
    top.current?.scrollIntoView({ block: "start" });
  }
  return (
    <div inert={!!remote} className="testList" ref={top}>
      <div className="testIntro">
        <span className="unit">Avaliação da aula</span>
        <h1>Prova final</h1>
        <p>
          {done
            ? "Nota · " + score + " de " + questions.length
            : count + " de " + questions.length + " respondidas"}
        </p>
        {done && (
          <div className="row">
            <button className="solid" onClick={() => show(!review)}>
              {review ? "Ocultar resultados" : "Ver resultados"}
            </button>
            <button
              className="line"
              onClick={() =>
                reply("Minha nota foi " + score + "/" + questions.length + ".")
              }
            >
              Compartilhar nota
            </button>
            <button
              className="tool"
              onClick={() => {
                if (confirm("Refazer a prova e apagar esta tentativa?")) {
                  save(initial);
                  show(false);
                }
              }}
            >
              <RotateCcw />
              Refazer
            </button>
          </div>
        )}
      </div>
      {questions.map((q, i) => {
        const words = answers[i].split(" ").filter(Boolean),
          result = results[i];
        const used = new Set<number>();
        for (const w of words) {
          const j = q.blocks?.findIndex((b, k) => b === w && !used.has(k));
          if (j !== undefined) used.add(j);
        }
        return (
          <section className="testQuestion" key={i}>
            <small>
              Questão {i + 1} de {questions.length}
            </small>
            <h2>{q.task}</h2>
            {q.blank && (
              <p lang="en">{q.blank.replace("___", answers[i] || "___")}</p>
            )}
            {q.listen && (
              <button className="tool" onClick={() => speak(q.listen!)}>
                <Volume2 />
                Ouvir frase
              </button>
            )}
            {q.blocks ? (
              <>
                <div className="slots">
                  {!words.length && "Toque nas palavras na ordem correta."}
                  {words.map((word, j) => (
                    <button
                      disabled={done}
                      key={j}
                      onClick={() =>
                        change(i, words.filter((_, k) => k !== j).join(" "))
                      }
                    >
                      {word}
                    </button>
                  ))}
                </div>
                <div className="tiles">
                  {q.blocks.map((w, j) => (
                    <button
                      disabled={done || used.has(j)}
                      key={j}
                      onClick={() => change(i, [...words, w].join(" "))}
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <small>Toque em um bloco da frase para devolvê-lo.</small>
              </>
            ) : q.options ? (
              <div className="tiles">
                {q.options.map((w) => (
                  <button
                    key={w}
                    aria-pressed={answers[i] === w}
                    disabled={done}
                    onClick={() => change(i, w)}
                  >
                    {w}
                  </button>
                ))}
              </div>
            ) : (
              <input
                disabled={done}
                aria-label={"Resposta " + (i + 1)}
                value={answers[i]}
                maxLength={180}
                onChange={(e) => change(i, e.target.value)}
              />
            )}
            {done && review && (
              <div className="review">
                <b className={result.ok ? "good" : "bad"}>
                  {result.ok ? "Acertou!" : "Para revisar"}
                </b>{" "}
                {result.advice}
                <button
                  onClick={() =>
                    speak(
                      q.blank
                        ? q.blank.replace("___", q.answers[0])
                        : q.answers[0],
                    )
                  }
                >
                  <Volume2 />
                  {q.blank
                    ? q.blank.replace("___", q.answers[0])
                    : q.answers[0]}
                </button>
                <p>{q.why}</p>
                <details>
                  <summary>Mais três exemplos</summary>
                  {q.more.map((s) => (
                    <button key={s} onClick={() => speak(s.split(" — ")[0])}>
                      {s}
                    </button>
                  ))}
                </details>
              </div>
            )}
          </section>
        );
      })}
      {!done ? (
        <button className="solid" onClick={() => pop("confirm")}>
          Enviar prova <Send />
        </button>
      ) : (
        <button className="line" onClick={() => close(true)}>
          Ver resultados
        </button>
      )}
      {popup && (
        <dialog
          ref={dialog}
          className="result"
          onCancel={(e) => {
            e.preventDefault();
            if (popup !== "loading") pop("");
          }}
        >
          <div className="pane">
            {popup === "confirm" ? (
              <>
                <h2>Tem certeza que acabou?</h2>
                <p>
                  {count === questions.length
                    ? "Quer conferir suas respostas antes de enviar?"
                    : "Ainda faltam " +
                      (questions.length - count) +
                      " respostas. Questões em branco não valem pontos."}
                </p>
                <button
                  className="solid"
                  onClick={() => {
                    save({ answers, done: true });
                    pop("loading");
                  }}
                >
                  Sim, enviar
                </button>
                <button className="line" onClick={() => pop("")}>
                  Conferir respostas
                </button>
              </>
            ) : popup === "loading" ? (
              <>
                <img className="pet" src="/margarida.png" alt="" />
                <h2>Conferindo suas respostas…</h2>
              </>
            ) : (
              <>
                <img className="pet" src="/margarida.png" alt="" />
                <h2>
                  Você acertou {score} de {questions.length}!
                </h2>
                <progress value={score} max={questions.length} />
                <button className="solid" onClick={() => close(true)}>
                  Ver resultados
                </button>
                <button className="line" onClick={() => pop("")}>
                  OK
                </button>
              </>
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}
