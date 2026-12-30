import { Sharing } from "./Live";
import { useContext } from "react";
import { Exam } from "./Exam";
import { useState, useEffect, useRef } from "react";
import { Volume2, ArrowRight, Send, RotateCcw } from "lucide-react";
import type { Slide } from "../lib/content";
type Quiz = Extract<Slide, { type: "quiz" }>;
type Item = Quiz["questions"][number];
type Attempt = { value: string; ok: boolean; advice: string };
function clean(t: string) {
  return t
    .toLowerCase()
    .replace(/[’'‘´]/g, "")
    .replace(/[.,;:?!“”"…]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function check(q: Item, v: string): Attempt {
  const value = v.trim(),
    target = q.answers.find((t) => clean(t) === clean(value));
  if (!target)
    return {
      value,
      ok: false,
      advice:
        "Não reconheci essa resposta. Compare com o modelo e revise com o Gu.",
    };
  const advice = [];
  if (target.includes("’") && !/[’']/.test(value))
    advice.push("Na escrita, use o apóstrofo.");
  if (
    target.replace(/[’'.,!?]/g, "").replace(/\s+/g, " ") !==
    value.replace(/[’'.,!?]/g, "").replace(/\s+/g, " ")
  )
    advice.push("Confira as maiúsculas.");
  return {
    value,
    ok: true,
    advice: [
      clean(target) !== clean(q.answers[0])
        ? "Sua versão também funciona."
        : "",
      ...advice,
      advice.length ? "Escreva assim: " + target : "",
    ].join(" "),
  };
}
export function Written({
  slide,
  speak,
  reply,
  storeKey,
}: {
  slide: Quiz;
  speak: (s: string) => void;
  reply: (s: string) => void;
  storeKey: string;
}) {
  const [ownList, setList] = useState<Attempt[]>([]),
    [ownStep, setStep] = useState(0),
    [ownDraft, setDraft] = useState("");
  const { remote, report } = useContext(Sharing);
  useEffect(() => {
    if (!slide.exam)
      report({
        step: ownStep,
        draft: ownDraft,
        answers: ownList.map((a) => a.value),
      });
  }, [ownStep, ownDraft, ownList, slide]);
  const list = remote
    ? remote.answers
        .slice(0, slide.questions.length)
        .map((v, i) => check(slide.questions[i], v))
    : ownList;
  const step = remote ? Math.min(remote.step, list.length) : ownStep,
    draft = remote?.draft ?? ownDraft;
  const box = useRef<HTMLElement>(null);
  const { questions, exam } = slide,
    total = questions.length,
    q = questions[step],
    answer = list[step],
    score = list.filter((x) => x.ok).length;
  const storage =
    "lyglush:" + storeKey + ":" + JSON.stringify(questions.map((x) => x.task));
  function save(rows: Attempt[], i: number) {
    setList(rows);
    setStep(i);
    setDraft("");
    sessionStorage.setItem(storage, JSON.stringify({ rows, i }));
  }
  useEffect(() => {
    const raw = sessionStorage.getItem(storage);
    if (raw) {
      const { rows, i } = JSON.parse(raw);
      setList(rows);
      setStep(i);
    }
  }, [storage]);
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [step, answer]);
  function feedback(item: Item, a: Attempt) {
    return (
      <section className="review">
        <b className={a.ok ? "good" : "bad"}>
          {a.ok ? "Acertou!" : "Para revisar"}
        </b>{" "}
        Sua resposta foi “{a.value}”. {a.advice}
        <button className="model" onClick={() => speak(item.answers[0])}>
          <Volume2 />
          Modelo · {item.answers[0]}
        </button>
        <p>{item.why}</p>
        <details>
          <summary>3 outras formas e expressões</summary>
          {item.more.map((s) => (
            <button key={s} onClick={() => speak(s.split(" — ")[0])}>
              <Volume2 />
              {s}
            </button>
          ))}
        </details>
      </section>
    );
  }
  if (exam)
    return (
      <Exam
        storeKey={storage}
        questions={questions}
        speak={speak}
        reply={reply}
      />
    );
  return (
    <article inert={!!remote} className="inside written" ref={box}>
      {step === total ? (
        <div className="sheet">
          <span className="unit">{slide.title} concluída</span>
          <h1>
            {exam ? "Nota" : "Acertos"} · {score}/{total}
          </h1>
          <p>
            {score === total
              ? "Muito bem! Repita as frases sem ler o modelo."
              : "Releia as frases marcadas para revisão. Depois, tente dizê-las sem olhar."}
          </p>
          <div className="row">
            <button
              className="solid"
              onClick={() =>
                reply(
                  slide.title +
                    " • " +
                    score +
                    "/" +
                    total +
                    ". Quero revisar: " +
                    (list
                      .map((x, i) => (x.ok ? "" : i + 1))
                      .filter(Boolean)
                      .join(", ") || "a pronúncia"),
                )
              }
            >
              <Send />
              Compartilhar
            </button>
            <button className="line" onClick={() => save([], 0)}>
              <RotateCcw />
              Refazer
            </button>
          </div>
          {list.map((r, i) => (
            <div key={i}>
              <h3>
                {i + 1}. {questions[i].task}
              </h3>
              {feedback(questions[i], r)}
            </div>
          ))}
        </div>
      ) : (
        <div className="sheet" key={step}>
          <span className="unit">
            {slide.title} · {step + 1} de {total}
          </span>
          <h1>{q.task}</h1>
          {q.listen && (
            <button className="tool" onClick={() => speak(q.listen!)}>
              <Volume2 />
              Ouvir frase
            </button>
          )}
          {!answer ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) save([...list, check(q, draft)], step);
              }}
            >
              <input
                autoComplete="off"
                spellCheck={false}
                maxLength={180}
                placeholder="Escreva sua resposta em inglês…"
                aria-label="Sua resposta"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button className="solid" disabled={!draft.trim()}>
                Enviar resposta <Send />
              </button>
            </form>
          ) : (
            <div role="status">
              {feedback(q, answer)}
              <div className="row">
                <button className="solid" onClick={() => save(list, step + 1)}>
                  {step + 1 === total ? "Ver resultado" : "Próxima questão"}{" "}
                  <ArrowRight />
                </button>
                <button
                  className="tool"
                  onClick={() => reply(step + 1 + ". " + answer.value)}
                >
                  Levar ao chat
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
