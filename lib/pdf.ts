import { documentSchema, schema } from "./content";
export async function openPdf(url: string) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0));
  return pdf.getDocument({ data, stopAtErrors: true }).promise;
}
export async function readFile(file: File) {
  if (file.name.toLowerCase().endsWith(".pdf")) {
    if (file.size > 2999900) throw Error("O PDF deve ter até 2,9 MB.");
    const pdf = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () =>
        resolve(
          String(r.result).replace(
            /^data:[^,]*,/,
            "data:application/pdf;base64,",
          ),
        );
      r.onerror = () => reject(Error("Não consegui ler o arquivo."));
      r.readAsDataURL(file);
    });
    const doc = await openPdf(pdf).catch(() => {
      throw Error("Confira se o PDF está válido e sem senha.");
    });
    const pages = doc.numPages;
    await doc.loadingTask.destroy();
    if (pages > 100) throw Error("Escolha um PDF com até 100 páginas.");
    return documentSchema.parse({
      pdf,
      pages,
      title: file.name.slice(0, -4).trim().slice(0, 50) || "Apresentação",
    });
  }
  if (file.size > 256000) throw Error("O JSON deve ter até 250 KB.");
  const parsed = schema.safeParse(
    await file.text().then((t) => {
      try {
        return JSON.parse(t.replace(/^\uFEFF/, ""));
      } catch {
        return null;
      }
    }),
  );
  if (!parsed.success)
    throw Error("Formato inválido. Use a aula de exemplo como modelo de JSON.");
  return parsed.data;
}
