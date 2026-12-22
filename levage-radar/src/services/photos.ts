import { db } from "@/db/db";
import { create, update } from "@/db/repo";
import type { Photo } from "@/db/types";
import { nowIso } from "@/lib/util";

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
}

/** Réduit une image (copie) ; l'original n'est jamais modifié. */
export async function resizeImage(blob: Blob, maxSide: number, quality = 0.82): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await decode(blob);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const out = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Conversion d'image impossible."))), "image/jpeg", quality));
  return { blob: out, width: w, height: h };
}

export async function addPhoto(file: Blob, meta: Partial<Omit<Photo, "blob" | "thumb">> & { kind: Photo["kind"] }): Promise<Photo> {
  if (!file.type.startsWith("image/")) throw new Error("Le fichier choisi n'est pas une image.");
  const bmp = await decode(file);
  const width = bmp.width;
  const height = bmp.height;
  bmp.close();
  const thumb = await resizeImage(file, 480, 0.75);
  return create<Photo>("photos", { ...meta, blob: file, thumb: thumb.blob, width, height, takenAt: nowIso() } as Omit<Photo, "id" | "createdAt" | "updatedAt">, meta.kind === "plaque" ? "Photo de plaque ajoutée" : "Photo ajoutée");
}

export async function setAnnotated(photoId: string, annotated: Blob) {
  await update<Photo>("photos", photoId, { annotated }, { summary: "Annotation de photo" });
}

/** Limite par fichier envoyé à la synchronisation (au-delà, une copie réduite est transmise). */
export const SYNC_FILE_LIMIT = 1_500_000;

/**
 * Prépare un enregistrement pour l'envoi : les photos trop lourdes sont transmises en copie
 * haute définition réduite (l'original reste sur l'appareil qui l'a prise), les PDF trop lourds
 * ne transmettent que leurs métadonnées et leur texte extrait.
 */
export async function prepareForSync(table: string, rec: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (table === "photos") {
    const out = { ...rec };
    for (const k of ["blob", "annotated"] as const) {
      const b = rec[k];
      if (b instanceof Blob && b.size > SYNC_FILE_LIMIT) {
        let side = 2560;
        let r = await resizeImage(b, side, 0.85);
        while (r.blob.size > SYNC_FILE_LIMIT && side > 1024) {
          side = Math.round(side * 0.75);
          r = await resizeImage(b, side, 0.8);
        }
        out[k] = r.blob;
        out.syncReduced = true;
      }
    }
    return out;
  }
  if (table === "documents" && rec.file instanceof Blob && rec.file.size > SYNC_FILE_LIMIT) {
    const { file: _file, ...rest } = rec;
    void _file;
    return { ...rest, fileOnOtherDevice: true };
  }
  return rec;
}

/** À la réception : ne pas écraser un original local par une copie réduite. */
export function mergeIncoming(table: string, local: Record<string, unknown> | undefined, remote: Record<string, unknown>) {
  if (!local) return remote;
  if (table === "photos" && remote.syncReduced && local.blob instanceof Blob && !local.syncReduced) return { ...remote, blob: local.blob, syncReduced: false, annotated: remote.annotated ?? local.annotated };
  if (table === "documents" && remote.fileOnOtherDevice && local.file instanceof Blob) return { ...remote, file: local.file, fileOnOtherDevice: false };
  return remote;
}

export function photoUrl(p: Pick<Photo, "blob" | "annotated" | "thumb">, which: "thumb" | "full" | "annotated" = "thumb") {
  const b = which === "thumb" ? p.thumb : which === "annotated" ? (p.annotated ?? p.blob) : p.blob;
  return URL.createObjectURL(b);
}

export async function photosFor(filter: Partial<Pick<Photo, "equipmentId" | "inspectionId" | "missionId" | "observationId">>) {
  const [k, v] = Object.entries(filter)[0] ?? [];
  if (!k || !v) return [];
  return (await db.photos.where(k).equals(v).toArray()).filter((p) => !p.deleted);
}
