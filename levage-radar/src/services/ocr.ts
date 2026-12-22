import type { OcrLine, PlateCandidate } from "@/modules/plate-parser";
import { parsePlate } from "@/modules/plate-parser";
import { resizeImage } from "./photos";

/**
 * Lecture de plaque signalétique par OCR local (Tesseract, exécuté dans le navigateur).
 * L'image n'est envoyée à aucun service : seuls le moteur et les dictionnaires (français, anglais)
 * sont téléchargés à la première utilisation, puis conservés pour un usage hors connexion.
 */

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  candidates: PlateCandidate[];
  meanConfidence: number;
}

export async function readPlate(image: Blob, onProgress?: (pct: number, step: string) => void): Promise<OcrResult> {
  const { createWorker } = await import("tesseract.js");
  const prepared = (await resizeImage(image, 2200, 0.92)).blob;
  let worker: Awaited<ReturnType<typeof createWorker>>;
  try {
    worker = await createWorker(["fra", "eng"], 1, {
      logger: (m: { status: string; progress: number }) => onProgress?.(Math.round(m.progress * 100), m.status),
    });
  } catch {
    throw new Error("Moteur de lecture indisponible : une connexion Internet est nécessaire à la première utilisation.");
  }
  try {
    const { data } = await worker.recognize(prepared, {}, { text: true, blocks: true });
    const lines: OcrLine[] = [];
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) lines.push({ text: l.text.trim(), confidence: l.confidence });
    const meanConfidence = lines.length ? Math.round(lines.reduce((s, l) => s + l.confidence, 0) / lines.length) : 0;
    return { text: data.text, lines: lines.filter((l) => l.text), candidates: parsePlate(lines), meanConfidence };
  } finally {
    await worker.terminate();
  }
}
