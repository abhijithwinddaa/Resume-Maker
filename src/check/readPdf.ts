/* Reads a PDF inside the browser. Loaded only once someone picks a file. This
   is the library's compatible build: many students have older phones. */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { layoutText, type TextPiece } from "./layout";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const MAX_PAGES = 6;

export interface PdfText {
  text: string;
  links: string[];
}

export async function readPdf(file: File): Promise<PdfText> {
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    const links = new Set<string>();
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
      const page = await pdf.getPage(number);
      const [left, , right] = page.view;
      const pieces: TextPiece[] = [];
      for (const item of (await page.getTextContent()).items) {
        if (!("str" in item)) continue;
        const [, , c, d, x, y] = item.transform as number[];
        pieces.push({ text: item.str, x: x - left, y, width: item.width, size: Math.hypot(c, d) || item.height || 10 });
      }
      pages.push(layoutText(pieces, right - left));
      for (const note of await page.getAnnotations().catch(() => [])) {
        if (note.subtype === "Link" && typeof note.url === "string") links.add(note.url);
      }
    }
    return { text: pages.join("\n"), links: [...links] };
  } finally {
    void task.destroy();
  }
}
