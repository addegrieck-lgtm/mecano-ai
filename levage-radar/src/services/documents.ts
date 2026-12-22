import type { DocumentRef, Equipment } from "@/db/types";
import { normalize } from "@/lib/util";

/** Extraction locale du texte d'un PDF (page par page), sans envoi à un service externe. */
export async function extractPdfText(file: Blob, onProgress?: (page: number, total: number) => void): Promise<{ pages: string[]; pageCount: number }> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
        .join("")
        .replace(/[ \t]+/g, " ")
        .trim(),
    );
    onProgress?.(i, doc.numPages);
  }
  await doc.destroy();
  return { pages, pageCount: pages.length };
}

export interface DocHit {
  doc: DocumentRef;
  page: number; // 1-based
  excerpt: string;
}

/** Recherche plein texte dans les documents importés (insensible aux accents et à la casse). */
export function searchDocuments(docs: DocumentRef[], query: string, limit = 60): DocHit[] {
  const terms = normalize(query).split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  const hits: DocHit[] = [];
  for (const d of docs) {
    d.pagesText?.forEach((txt, i) => {
      const n = normalize(txt);
      if (!terms.every((t) => n.includes(t))) return;
      const at = n.indexOf(terms[0]);
      const start = Math.max(0, at - 90);
      hits.push({ doc: d, page: i + 1, excerpt: (start > 0 ? "…" : "") + txt.slice(start, at + 180).replace(/\s+/g, " ") + "…" });
    });
    if (hits.length >= limit) break;
  }
  return hits.slice(0, limit);
}

/**
 * Propose un niveau de correspondance prudent entre un document et un équipement.
 * Le résultat n'est qu'une suggestion : l'inspecteur choisit le niveau retenu.
 */
export function suggestMatch(doc: Pick<DocumentRef, "manufacturer" | "model">, eq: Pick<Equipment, "fields">): DocumentRef["matchLevel"] {
  const dm = normalize(doc.model ?? "");
  const em = normalize(eq.fields.model?.value ?? "");
  const sameMaker = !!doc.manufacturer && normalize(doc.manufacturer) === normalize(eq.fields.manufacturer?.value ?? eq.fields.brand?.value ?? "");
  if (dm && em && dm === em && sameMaker) return "exact";
  if (dm && em && sameMaker && (dm.startsWith(em) || em.startsWith(dm))) return "variante";
  if (sameMaker) return "gamme";
  return "incertain";
}
