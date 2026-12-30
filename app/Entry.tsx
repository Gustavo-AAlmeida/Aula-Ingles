import {
  ArrowRight,
  ChevronLeft,
  LockKeyhole,
  Radio,
  History,
  PawPrint,
  Heart,
  Bone,
  Fish,
  Flower2,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { request, type Visit } from "./useRoom";
type Catalog = {
  active?: string;
  history: {
    date: number;
    id: string;
    title: string;
    lesson?: string;
    summary?: string;
    guide?: string;
  }[];
};
function Mascot({ cat, enabled }: { cat: boolean; enabled: boolean }) {
  const sheet = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const layer = sheet.current;
    const pet = layer?.parentElement;
    const panel = pet?.parentElement;
    if (!enabled || !layer || !pet || !panel) return;

    const rows = cat ? 10 : 8;
    const frames = Array.from({ length: rows * 8 }, (_, index) => ({
      backgroundPosition: ((index % 8) * 100) / 7 + "% " +
        (Math.floor(index / 8) * 100) / (rows - 1) + "%",
      easing: "steps(1, end)",
    }));
    const cycle = layer.animate([...frames, frames[0]], {
      duration: cat ? 2120 : 1344,
      fill: "both",
    });
    cycle.pause();
    let inside = false;

    function start(event: PointerEvent) {
      if (inside || event.pointerType === "touch") return;
      inside = true;
      pet?.classList.add("acting");
      cycle.playbackRate = 1;
      cycle.play();
    }
    function finish() {
      inside = false;
      // Lower the paw immediately if the wave has barely started.
      if (cat && Number(cycle.currentTime) < 800 && cycle.playState === "running") {
        cycle.reverse();
      }
    }
    cycle.onfinish = () => {
      if (inside) cycle.play();
      else pet.classList.remove("acting");
    };
    panel.addEventListener("pointerenter", start);
    panel.addEventListener("pointermove", start);
    panel.addEventListener("pointerleave", finish);
    panel.addEventListener("pointercancel", finish);
    return () => {
      panel.removeEventListener("pointerenter", start);
      panel.removeEventListener("pointermove", start);
      panel.removeEventListener("pointerleave", finish);
      panel.removeEventListener("pointercancel", finish);
      cycle.cancel();
      pet.classList.remove("acting");
    };
  }, [cat, enabled]);

  return (
    <span className="pet animal" aria-hidden="true">
      <span ref={sheet} className="gesture" />
    </span>
  );
}

export function Entry({
  enter,
  ly,
  library,
}: {
  enter: (v: Visit) => void;
  ly: boolean;
  library: (v: boolean) => void;
}) {
  const [teacher, ready] = useState<Visit>();
  const [auth, setAuth] = useState(false),
    [catalog, setCatalog] = useState<Catalog>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [anim, motion] = useState(true);
  useEffect(() => motion(localStorage.getItem("heylo-motion") !== "off"), []);
  useEffect(() => {
    if (!ly) return;
    let dead = false;
    async function refresh() {
      try {
        const r = await request("library", {});
        if (!dead) {
          setCatalog(r);
          setError("");
        }
      } catch (e) {
        if (!dead) setError((e as Error).message);
      }
    }
    refresh();
    const t = setInterval(refresh, 4500);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [ly]);
  function back() {
    ready(undefined);
    setAuth(false);
    library(false);
    setError("");
  }
  async function login(password: string) {
    try {
      setBusy(true);
      const r = await request("login", { password, setup: false });
      if (r.session) enter(r);
      else ready(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (ly || auth)
    return (
      <section
        className={
          "portal " + (auth ? "blue" : "pink") + (anim ? " motion" : "")
        }
      >
        <div className="portalBox">
          <button className="tool back" disabled={busy} onClick={back}>
            <ChevronLeft />
            Voltar ao menu
          </button>
          <img className="pet" src={auth ? "/gu.png" : "/ly.png"} alt="" />
          {teacher ? (
            <>
              <h1>Suas aulas</h1>
              <button className="startLesson" onClick={() => enter(teacher)}>
                <small>Aula 01 · A1 · 60 min</small>
                <strong>Primeiras frases em inglês</strong>
                <span>
                  Apresentações, to be, do e don’t, preferências e diálogos.
                </span>
                <b>
                  Abrir aula <ArrowRight />
                </b>
              </button>
            </>
          ) : auth ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                login(String(new FormData(e.currentTarget).get("password")));
              }}
            >
              <h1>Oi, Gu!</h1>
              <label>
                Senha do Gu
                <input
                  autoFocus
                  name="password"
                  autoComplete="current-password"
                  type="password"
                  required
                  maxLength={250}
                />
              </label>
              <button className="solid" disabled={busy}>
                <LockKeyhole />
                Entrar
              </button>
            </form>
          ) : (
            <>
              <h1>Oi, Ly!</h1>
              <h2>
                <Radio />
                Ao vivo
              </h2>
              {catalog?.active ? (
                <button
                  className="solid"
                  onClick={() => enter({ session: { id: catalog.active! } })}
                >
                  Entrar na aula do Gu <ArrowRight />
                </button>
              ) : (
                <p>
                  {catalog
                    ? "Quando o Gu abrir a sala, ela aparecerá aqui."
                    : "Buscando a sala…"}
                </p>
              )}
              <h2>
                <History />
                Histórico de aulas
              </h2>
              {!catalog?.history.length && (
                <p>As aulas concluídas ficam aqui para você treinar de novo.</p>
              )}
              {catalog?.history.map((row) => (
                <section className="historyItem" key={row.id}>
                  <small>
                    {row.lesson ||
                      (row.title === "Inglês do zero"
                        ? "Aula 01"
                        : "Aula concluída")}{" "}
                    · {new Date(row.date).toLocaleDateString("pt-BR")}
                  </small>
                  <h3>{row.title}</h3>
                  <p>
                    {row.summary ||
                      (row.title === "Inglês do zero"
                        ? "Apresentações, verbo to be, gostos e perguntas com do."
                        : "Revisão da apresentação")}
                  </p>
                  <div>
                    <button
                      className="archive"
                      disabled={busy}
                      key={row.id}
                      onClick={async () => {
                        try {
                          setBusy(true);
                          const { deck } = await request("archive", {
                            id: row.id,
                          });
                          enter({ archive: deck, archiveId: row.id });
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Revisar <ArrowRight />
                    </button>
                    {(row.guide === "aula-01" ||
                      row.title === "Inglês do zero") && (
                      <a
                        href={"/api/room?guide=" + row.id}
                        target="_blank"
                        rel="noopener"
                      >
                        Guia em PDF
                      </a>
                    )}
                  </div>
                </section>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </section>
    );
  return (
    <div className={"entry" + (anim ? " motion" : "")}>
      <div className="entryLogo">
        <img src="/margarida.png" alt="" />
        Lyglush
      </div>
      <h1>Vamos estudar?</h1>
      {["Gu", "Ly"].map((name, i) => (
        <button
          aria-label={name}
          className={"half " + (i ? "pink" : "blue")}
          key={name}
          onClick={() => (i ? library(true) : setAuth(true))}
        >
          <div className="pattern">
            {Array.from({ length: 24 }, (_, k) => {
              const Icon = [PawPrint, i ? Fish : Bone, i ? Heart : Flower2][
                k % 3
              ];
              return (
                <Icon
                  key={k}
                  style={{
                    left: (k % 4) * 26 + 3 + (k % 2) * 3 + "%",
                    top: Math.floor(k / 4) * 18 + 2 + "%",
                    rotate: (k % 2 ? 1 : -1) * ((k * 7) % 30) + "deg",
                  }}
                />
              );
            })}
          </div>
          <Mascot cat={i === 1} enabled={anim} />
          <strong>{name}</strong>
          <div className="join">
            Entrar <ArrowRight />
          </div>
        </button>
      ))}
    </div>
  );
}
