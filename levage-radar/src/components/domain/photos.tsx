import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, ImagePlus, Trash2, PenLine, Undo2, Save, Sparkles, Check, X, Loader2 } from "lucide-react";
import { db } from "@/db/db";
import { remove, update } from "@/db/repo";
import type { Photo, PhotoSuggestion } from "@/db/types";
import { addPhoto, setAnnotated } from "@/services/photos";
import { Button, IconButton } from "@/components/ui/button";
import { Sheet, useConfirm, useToast } from "@/components/ui/overlay";
import { AutoField } from "@/components/ui/field";
import { Badge } from "@/components/ui/surface";
import { cx, formatDateTime } from "@/lib/util";
import { analyzePhoto, aiStatus } from "@/services/ai";
import { usePrefs } from "@/app/preferences";

export function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function Thumb({ photo, onClick, className }: { photo: Photo; onClick?: () => void; className?: string }) {
  const url = useObjectUrl(photo.annotated ? photo.annotated : photo.thumb);
  return (
    <button onClick={onClick} className={cx("relative overflow-hidden rounded-lg border border-line bg-bg-2 aspect-square", className)} aria-label={photo.caption || "Ouvrir la photo"}>
      {url && <img src={url} alt={photo.caption ?? ""} className="size-full object-cover" loading="lazy" />}
      {photo.kind === "plaque" && <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">PLAQUE</span>}
      {photo.annotated && <PenLine className="absolute right-1 top-1 size-3.5 text-accent drop-shadow" />}
    </button>
  );
}

type Link = Partial<Pick<Photo, "equipmentId" | "missionId" | "inspectionId" | "observationId" | "pointId">>;

/** Bouton caméra / import : sur téléphone, ouvre directement l'appareil photo. */
export function PhotoInput({ link, kind = "constat", onAdded, compact }: { link: Link; kind?: Photo["kind"]; onAdded?: (p: Photo) => void; compact?: boolean }) {
  const cam = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const p = await addPhoto(f, { ...link, kind });
        onAdded?.(p);
      }
      toast(files.length > 1 ? `${files.length} photos enregistrées` : "Photo enregistrée");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
      if (cam.current) cam.current.value = "";
      if (file.current) file.current.value = "";
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void handle(e.target.files)} />
      <input ref={file} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void handle(e.target.files)} />
      <Button variant={compact ? "secondary" : "primary"} size={compact ? "sm" : "md"} icon={busy ? Loader2 : Camera} onClick={() => cam.current?.click()} disabled={busy}>
        {kind === "plaque" ? "Photographier la plaque" : "Photo"}
      </Button>
      <Button size={compact ? "sm" : "md"} icon={ImagePlus} onClick={() => file.current?.click()} disabled={busy}>
        Importer
      </Button>
    </div>
  );
}

/** Galerie de photos liées (équipement, fiche, point, observation) avec visionneuse. */
export function PhotoGallery({ link, kind, emptyText, showInput = true }: { link: Link; kind?: Photo["kind"]; emptyText?: string; showInput?: boolean }) {
  const photos = useLiveQuery(async () => {
    const entries = Object.entries(link).filter(([, v]) => v) as [keyof Link, string][];
    if (!entries.length) return [];
    const [k, v] = entries[0];
    const rows = await db.photos.where(k === "pointId" ? "inspectionId" : k).equals(k === "pointId" ? link.inspectionId! : v).toArray();
    return rows.filter((p) => !p.deleted && entries.every(([kk, vv]) => p[kk] === vv) && (!kind || p.kind === kind)).sort((a, b) => a.takenAt.localeCompare(b.takenAt));
  }, [JSON.stringify(link), kind]);
  const [open, setOpen] = useState<string | null>(null);
  const current = photos?.find((p) => p.id === open);

  return (
    <div>
      {showInput && (
        <div className="mb-3">
          <PhotoInput link={link} kind={kind ?? "constat"} compact />
        </div>
      )}
      {photos && photos.length === 0 && <p className="text-sm text-fg-3">{emptyText ?? "Aucune photo."}</p>}
      {photos && photos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {photos.map((p) => (
            <Thumb key={p.id} photo={p} onClick={() => setOpen(p.id)} />
          ))}
        </div>
      )}
      {current && <PhotoViewer photo={current} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function PhotoViewer({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const [mode, setMode] = useState<"view" | "annotate">("view");
  const [showOriginal, setShowOriginal] = useState(false);
  const url = useObjectUrl(showOriginal || !photo.annotated ? photo.blob : photo.annotated);
  const confirm = useConfirm();
  const toast = useToast();
  const { prefs } = usePrefs();
  const ai = aiStatus(prefs, "vision");
  const [analyzing, setAnalyzing] = useState(false);

  const del = async () => {
    if (await confirm({ title: "Supprimer cette photo ?", message: "La photo originale et ses annotations seront supprimées.", confirmLabel: "Supprimer", danger: true })) {
      await remove("photos", photo.id, "Photo supprimée");
      onClose();
    }
  };

  const analyze = async () => {
    setAnalyzing(true);
    try {
      const s = await analyzePhoto(prefs, photo.blob);
      await update<Photo>("photos", photo.id, { suggestions: [...(photo.suggestions ?? []).filter((x) => x.status !== "proposee"), ...s] }, { summary: "Analyse photo (hypothèses à valider)" });
      toast(s.length ? `${s.length} hypothèse(s) à valider` : "Aucune anomalie apparente proposée", "info");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const setSuggestion = async (i: number, status: PhotoSuggestion["status"]) => {
    const list = [...(photo.suggestions ?? [])];
    list[i] = { ...list[i], status };
    await update<Photo>("photos", photo.id, { suggestions: list });
  };

  return (
    <Sheet open onClose={onClose} title={photo.kind === "plaque" ? "Plaque signalétique" : "Photo"} wide>
      {mode === "annotate" ? (
        <Annotator photo={photo} onDone={() => setMode("view")} />
      ) : (
        <div className="grid gap-4">
          <div className="rounded-xl overflow-hidden border border-line bg-black">{url && <img src={url} alt={photo.caption ?? ""} className="w-full max-h-[55vh] object-contain" />}</div>
          <div className="flex flex-wrap gap-2">
            <Button icon={PenLine} onClick={() => setMode("annotate")}>
              {photo.annotated ? "Modifier l'annotation" : "Annoter"}
            </Button>
            {photo.annotated && (
              <Button variant="ghost" onClick={() => setShowOriginal((v) => !v)}>
                {showOriginal ? "Voir l'annotation" : "Voir l'original"}
              </Button>
            )}
            {photo.kind !== "plaque" && (
              <Button icon={analyzing ? Loader2 : Sparkles} onClick={analyze} disabled={!ai.available || analyzing} title={ai.available ? undefined : ai.reason}>
                Analyse visuelle
              </Button>
            )}
            <Button variant="danger" icon={Trash2} onClick={del} className="ml-auto">
              Supprimer
            </Button>
          </div>
          {!ai.available && photo.kind !== "plaque" && <p className="text-xs text-fg-3">Analyse visuelle : {ai.reason}</p>}
          {photo.syncReduced && <p className="text-xs text-fg-3">Copie reçue par synchronisation ; l'original en pleine résolution est conservé sur l'appareil qui a pris la photo.</p>}
          <AutoField label="Légende" optional value={photo.caption} onSave={(v) => update<Photo>("photos", photo.id, { caption: v })} placeholder="Ex. : soudure du sommier côté est" />
          <p className="text-xs text-fg-3">
            Prise le {formatDateTime(photo.takenAt)} · {photo.width} × {photo.height} px · original conservé
          </p>
          {!!photo.suggestions?.length && (
            <div className="rounded-xl border border-line p-3">
              <p className="text-[13px] font-semibold mb-1">Hypothèses de l'assistant visuel</p>
              <p className="text-xs text-fg-3 mb-3">Propositions automatiques, sans valeur de diagnostic ni de décision de conformité. À valider ou rejeter par l'inspecteur.</p>
              <ul className="grid gap-2">
                {photo.suggestions.map((s, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-lg bg-bg-2 p-2.5">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{s.label}</span>
                        {s.confidence !== undefined && <span className="text-xs text-fg-3">confiance {s.confidence} %</span>}
                        <Badge tone={s.status === "validee" ? "ok" : s.status === "rejetee" ? "neutral" : "warn"}>{s.status === "validee" ? "Validée" : s.status === "rejetee" ? "Rejetée" : "À valider"}</Badge>
                      </div>
                      {s.detail && <p className="text-xs text-fg-2 mt-1">{s.detail}</p>}
                      <p className="text-[11px] text-fg-3 mt-1">Source : {s.provider}</p>
                    </div>
                    <IconButton icon={Check} label="Valider" size="sm" onClick={() => setSuggestion(i, "validee")} />
                    <IconButton icon={X} label="Rejeter" size="sm" onClick={() => setSuggestion(i, "rejetee")} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Annotation à main levée sur une copie : l'image originale n'est pas modifiée. */
function Annotator({ photo, onDone }: { photo: Photo; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState("#E87932");
  const strokes = useRef<{ color: string; w: number; pts: [number, number][] }[]>([]);
  const drawing = useRef(false);
  const img = useRef<ImageBitmap | null>(null);
  const toast = useToast();

  const redraw = () => {
    const c = canvas.current;
    if (!c || !img.current) return;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img.current, 0, 0, c.width, c.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of strokes.current) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.w;
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  };

  useEffect(() => {
    let alive = true;
    void createImageBitmap(photo.blob).then((bmp) => {
      if (!alive || !canvas.current) return;
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      canvas.current.width = Math.round(bmp.width * scale);
      canvas.current.height = Math.round(bmp.height * scale);
      img.current = bmp;
      redraw();
    });
    return () => {
      alive = false;
    };
  }, [photo.blob]);

  const pos = (e: React.PointerEvent) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height] as [number, number];
  };

  const save = async () => {
    const c = canvas.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
    if (!blob) return toast("Enregistrement de l'annotation impossible", "error");
    await setAnnotated(photo.id, blob);
    toast("Annotation enregistrée (original conservé)");
    onDone();
  };

  return (
    <div className="grid gap-3">
      <canvas
        ref={canvas}
        className="w-full rounded-xl border border-line touch-none bg-black"
        onPointerDown={(e) => {
          drawing.current = true;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          const w = Math.max(4, (canvas.current?.width ?? 1000) / 220);
          strokes.current.push({ color, w, pts: [pos(e)] });
          redraw();
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          strokes.current[strokes.current.length - 1].pts.push(pos(e));
          redraw();
        }}
        onPointerUp={() => (drawing.current = false)}
      />
      <div className="flex flex-wrap items-center gap-2">
        {["#E87932", "#DC5353", "#28A66A", "#F1F3F5", "#FFD23F"].map((c) => (
          <button key={c} onClick={() => setColor(c)} aria-label={`Couleur ${c}`} className={cx("size-8 rounded-full border-2", color === c ? "border-white" : "border-transparent")} style={{ background: c }} />
        ))}
        <Button
          icon={Undo2}
          onClick={() => {
            strokes.current.pop();
            redraw();
          }}
        >
          Annuler le trait
        </Button>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Fermer
          </Button>
          <Button variant="primary" icon={Save} onClick={save}>
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}
