import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import lesson from "../public/aula-01.json";
async function open(page: Page) {
  if (!process.env.GU_PASSWORD || !process.env.LYGLUSH_DATA_DIR)
    throw Error("Use o ambiente isolado para testes.");
  await page.goto("/");
  await page.getByRole("button", { name: "Gu", exact: true }).click();
  await page.getByLabel("Senha do Gu").fill(process.env.GU_PASSWORD!);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByText("Abrir aula", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hello!" })).toBeVisible();
  await expect(page.locator(".by time")).not.toBeEmpty();
}
test("Convite, chat, controle do slide, importação e acesso do aluno", async ({
  page,
  browser,
  request,
}) => {
  await open(page);
  await page.getByLabel("Abrir ao vivo").click();
  const link = page.getByLabel("Link da aula");
  await expect(link).toBeVisible();
  const url = await link.inputValue();
  await page.getByLabel("Fechar", { exact: true }).click();
  const student = await browser.newPage();
  await student.goto(url);
  await student.getByRole("button", { name: "Ly", exact: true }).click();
  await student.getByText("Entrar na aula do Gu").click();
  await expect(student.locator(".sync")).toBeVisible();
  await expect(student.getByLabel("Importar slides")).toHaveCount(0);
  await expect(page.getByText("2 online")).toBeVisible();
  await student
    .getByPlaceholder("Digite uma mensagem...")
    .fill("Hello, class!");
  await expect(page.locator(".liveDraft")).toContainText("Hello, class!");
  await student.locator(".screen").hover();
  await expect(page.locator(".screen .lyCursor")).toBeVisible();
  await expect(student.locator(".lyCursor")).toHaveCount(0);
  await student.getByLabel("Enviar mensagem").click();
  await expect(page.getByText("Hello, class!")).toBeVisible();
  await page.getByLabel("Enviar 👋").click();
  await expect(
    student.locator(".message p").getByText("👋", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Próximo slide").click();
  await expect(student.locator("h1")).toHaveText(lesson.slides[1].title);
  await page.getByLabel("Todos os slides").click();
  await page
    .locator(".list button")
    .filter({ hasText: "Treino de frases" })
    .click();
  await student.getByLabel("Sua resposta").fill("Hi Ly");
  await expect(page.locator(".written input")).toHaveValue("Hi Ly");
  await page.getByLabel("Todos os slides").click();
  await page.locator(".list button").filter({ hasText: "Prova final" }).click();
  await student
    .locator(".testQuestion")
    .first()
    .getByText("am", { exact: true })
    .click();
  await expect(page.locator(".testQuestion").first()).toContainText("I am Ly.");
  const id = new URL(url).searchParams.get("s");
  const r = await request.post("/api/room", {
    data: { action: "move", id, version: randomUUID(), index: 3 },
  });
  expect(r.status()).toBe(403);
  await page.getByLabel("Importar slides").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "nome.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ ...lesson, title: "Exemplo de aula" }),
    ),
  });
  await expect(student.getByText("Exemplo de aula")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Gu", exact: true }).click();
  await page.getByLabel("Senha do Gu").fill(process.env.GU_PASSWORD!);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Exemplo de aula")).toBeVisible();
  await expect(page.getByText("Hello, class!")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Confirmar aula encerrada").click();
  await expect(page.getByText("Vamos estudar?")).toBeVisible();
  await student.getByLabel("Voltar ao menu").click();
  await student.getByRole("button", { name: "Ly", exact: true }).click();
  const pdfLink = await student
    .getByText("Guia em PDF")
    .first()
    .getAttribute("href");
  expect((await request.get(pdfLink!)).headers()["content-type"]).toContain(
    "application/pdf",
  );
  await student.locator(".archive").first().click();
  await expect(student.getByText("Exemplo de aula")).toBeVisible();
  await expect(student.getByLabel("Próximo slide")).toBeVisible();
  await student.close();
});
test("Exercícios, gravação simulada e controle de animações", async ({
  page,
}) => {
  await open(page);
  await expect(page.locator(".star")).toHaveCSS(
    "animation-name",
    "jump, float",
  );
  await page.getByRole("switch").click();
  await expect(page.locator(".star")).toHaveCSS("animation-name", "none");
  await page.getByText("Treinar pronúncia").click();
  await page.getByText("Gravar minha voz").click();
  await expect(page.getByText("Parar gravação")).toBeVisible();
  await page.waitForTimeout(600);
  await page.getByText("Parar gravação").click();
  await expect(page.locator("audio")).toHaveAttribute("src", /^blob:/);
  await page.keyboard.press("Escape");
  await expect(page.locator("audio")).toHaveCount(0);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 840 });
    for (let i = 0; i < lesson.slides.length; i++) {
      const s = lesson.slides[i];
      if (s.exam) {
        await expect(page.locator(".testQuestion")).toHaveCount(10);
        for (const [idx, q] of s.questions!.entries()) {
          const section = page.locator(".testQuestion").nth(idx);
          if ("options" in q)
            await section
              .locator(".tiles")
              .getByText(q.answers[0], { exact: true })
              .click();
          else
            for (const w of q.answers[0].split(" "))
              await section
                .locator(".tiles")
                .getByText(w, { exact: true })
                .click();
        }
        await page.getByText("Enviar prova").click();
        await page.getByText("Conferir respostas").click();
        await page.getByText("Enviar prova").click();
        await page.getByText("Sim, enviar").click();
        await expect(page.getByText("Você acertou 10 de 10!")).toBeVisible();
        await page.locator("dialog").getByText("Ver resultados").click();
        await expect(page.locator(".testQuestion .good")).toHaveCount(10);
        page.once("dialog", (d) => d.accept());
        await page.getByText("Refazer").click();
        await page.getByLabel("Recomeçar").click();
        continue;
      }
      if (s.questions) {
        for (const [idx, q] of s.questions.entries()) {
          await page
            .getByLabel("Sua resposta")
            .fill(
              idx === 0
                ? "wrong"
                : q.answers[0].toLowerCase().replaceAll("’", ""),
            );
          await page.getByLabel("Sua resposta").press("Enter");
          await expect(
            page.getByText(idx === 0 ? "Para revisar" : "Acertou!", {
              exact: true,
            }),
          ).toBeVisible();
          await page
            .getByText(
              idx === s.questions.length - 1
                ? "Ver resultado"
                : "Próxima questão",
            )
            .click();
        }
        await expect(page.locator("h1")).toContainText(
          s.questions.length - 1 + "/" + s.questions.length,
        );
        await page.getByText("Refazer").click();
      } else await expect(page.locator("h1")).toHaveText(s.title);
      const overflow = await page
        .locator("article")
        .evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
        ]);
      expect(overflow[0]).toBeLessThan(3);
      expect(overflow[1]).toBeLessThan(3);
      if (process.env.CAPTURE)
        await page.locator(".screen").screenshot({
          path: "../tmp/page-" + width + "-" + (i + 1) + ".png",
        });
      await page
        .getByLabel(
          i === lesson.slides.length - 1 ? "Recomeçar" : "Próximo slide",
        )
        .click();
    }
  }
});
test("PDF e recuperação de JSON inválido", async ({ page }) => {
  await open(page);
  const pdf = await page.pdf({
    width: "1280px",
    height: "720px",
    printBackground: true,
  });
  await page.getByLabel("Importar slides").click();
  const file = page.locator("input[type=file]");
  await file.setInputFiles({
    name: "quebrado.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByText(/Formato inválido/)).toBeVisible();
  await file.setInputFiles({
    name: "Minha aula.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("canvas")).toHaveAttribute("width", /\d{3,}/);
  await page.getByLabel("Importar slides").click();
  await file.setInputFiles("public/aula-01.json");
  await expect(page.locator("h1")).toHaveText("Hello!");
});
