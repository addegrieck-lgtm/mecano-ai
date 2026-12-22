import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookMarked, Check, Wand2, Sparkles, Loader2, Star, Search, Save } from "lucide-react";
import { db } from "@/db/db";
import { create, update } from "@/db/repo";
import { SEVERITIES, type Family, type LibraryObservation, type Observation, type Severity } from "@/db/types";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Sheet, useToast } from "@/components/ui/overlay";
import { Badge } from "@/components/ui/surface";
import { DictationButton } from "./Dictation";
import { professionalize } from "@/modules/text";
import { aiStatus, reformulate } from "@/services/ai";
import { usePrefs } from "@/app/preferences";
import { cx, matches, nowIso } from "@/lib/util";

interface Target {
  missionId: string;
  inspectionId: string;
  equipmentId: string;
  family: Family;
  sectionId?: string;
  organ?: string;
  pointId?: string;
  pointLabel?: string;
}

/**
 * Rédaction d'une observation : saisie, dictée, bibliothèque, mise en forme locale ou IA.
 * Toute proposition automatique est montrée à côté du texte d'origine et doit être acceptée.
 * L'observation est enregistrée comme validée uniquement par l'action explicite de l'inspecteur.
 */
export function ObservationComposer({ target, onDone, initial }: { target: Target; onDone?: (o: Observation) => void; initial?: { text: string; severity: Severity } }) {
  const { prefs } = usePrefs();
  const toast = useToast();
  const [text, setText] = useState(initial?.text ?? "");
  const [severity, setSeverity] = useState<Severity>(initial?.severity ?? "anomalie");
  const [origin, setOrigin] = useState<Observation["origin"]>("saisie");
  const [proposal, setProposal] = useState<{ text: string; by: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);
  const ai = aiStatus(prefs, "texte");

  const local = () => {
    const out = professionalize(text);
    if (out === text) return toast("Le texte est déjà mis en forme.", "info");
    setProposal({ text: out, by: "Mise en forme locale" });
  };
  const withAi = async () => {
    setBusy(true);
    try {
      const out = await reformulate(prefs, text, [target.organ, target.pointLabel].filter(Boolean).join(" — "));
      setProposal({ text: out, by: ai.provider });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const save = async (alsoToLibrary = false) => {
    const clean = text.trim();
    if (!clean) return;
    const o = await create<Observation>(
      "observations",
      { missionId: target.missionId, inspectionId: target.inspectionId, equipmentId: target.equipmentId, sectionId: target.sectionId, organ: target.organ, pointId: target.pointId, text: clean, severity, origin, validated: true },
      "Observation enregistrée",
    );
    if (alsoToLibrary)
      await create<LibraryObservation>("library", { text: clean, family: target.family, organ: target.organ ?? "Général", anomalyType: "Personnel", nature: severity, useCount: 1, lastUsedAt: nowIso() }, "Formulation ajoutée à la bibliothèque");
    toast(alsoToLibrary ? "Observation enregistrée et ajoutée à la bibliothèque" : "Observation enregistrée");
    setText("");
    setProposal(null);
    setOrigin("saisie");
    onDone?.(o);
  };

  return (
    <div className="grid gap-3">
      {target.pointLabel && (
        <p className="text-xs text-fg-3">
          Point : <span className="text-fg-2">{target.pointLabel}</span>
          {target.organ ? ` · ${target.organ}` : ""}
        </p>
      )}
      <Textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setProposal(null);
        }}
        rows={3}
        placeholder="Décrivez le constat…"
        aria-label="Observation"
      />
      <DictationButton
        onText={(t) => {
          setText((cur) => (cur.trim() ? `${cur.trim()} ${t}` : t));
          setOrigin("dictee");
          setProposal(null);
        }}
      />
      {proposal && (
        <div className="rounded-xl border border-accent/40 bg-accent/8 p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-accent-strong">Proposition — {proposal.by}</span>
            <Badge tone="warn">À valider</Badge>
          </div>
          <p className="text-sm whitespace-pre-wrap">{proposal.text}</p>
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              variant="primary"
              icon={Check}
              onClick={() => {
                setText(proposal.text);
                setOrigin("reformulee");
                setProposal(null);
              }}
            >
              Utiliser
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setProposal(null)}>
              Garder mon texte
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={severity} onChange={(e) => setSeverity(e.target.value as Severity)} aria-label="Nature" className="w-44">
          {Object.entries(SEVERITIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Button size="sm" icon={BookMarked} onClick={() => setLibrary(true)}>
          Bibliothèque
        </Button>
        <Button size="sm" icon={Wand2} onClick={local} disabled={!text.trim()}>
          Mettre en forme
        </Button>
        <Button size="sm" icon={busy ? Loader2 : Sparkles} onClick={withAi} disabled={!text.trim() || !ai.available || busy} title={ai.available ? `Reformulation par ${ai.provider}${ai.external ? " (service externe)" : ""}` : ai.reason}>
          Reformuler (IA)
        </Button>
      </div>
      {!ai.available && <p className="text-[11px] text-fg-3">Reformulation IA : {ai.reason}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button icon={Save} onClick={() => save(true)} disabled={!text.trim()}>
          Valider + bibliothèque
        </Button>
        <Button variant="primary" icon={Check} onClick={() => save(false)} disabled={!text.trim()}>
          Valider l'observation
        </Button>
      </div>
      <LibraryPicker
        open={library}
        onClose={() => setLibrary(false)}
        family={target.family}
        organ={target.organ}
        onPick={(l) => {
          setText(l.text);
          setSeverity(l.nature);
          setOrigin("bibliotheque");
          setProposal(null);
          setLibrary(false);
          void update<LibraryObservation>("library", l.id, { useCount: (l.useCount ?? 0) + 1, lastUsedAt: nowIso() });
        }}
      />
    </div>
  );
}

export function LibraryPicker({ open, onClose, family, organ, onPick }: { open: boolean; onClose: () => void; family?: Family; organ?: string; onPick: (l: LibraryObservation) => void }) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"adaptees" | "favoris" | "recentes" | "toutes">("adaptees");
  const all = useLiveQuery(async () => (await db.library.toArray()).filter((l) => !l.deleted), [], []);
  const list = useMemo(() => {
    let rows = all ?? [];
    if (scope === "adaptees") rows = rows.filter((l) => l.family === "toutes" || l.family === family);
    if (scope === "favoris") rows = rows.filter((l) => l.favorite);
    if (scope === "recentes") rows = rows.filter((l) => l.lastUsedAt).sort((a, b) => b.lastUsedAt!.localeCompare(a.lastUsedAt!));
    rows = rows.filter((l) => matches([l.text, l.organ, l.anomalyType], q));
    if (scope !== "recentes") rows = [...rows].sort((a, b) => Number(b.organ === organ) - Number(a.organ === organ) || Number(!!b.favorite) - Number(!!a.favorite) || (b.useCount ?? 0) - (a.useCount ?? 0));
    return rows.slice(0, 80);
  }, [all, scope, q, family, organ]);

  return (
    <Sheet open={open} onClose={onClose} title="Bibliothèque d'observations">
      <div className="grid gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une formulation…" className="[&_input]:pl-9" aria-label="Rechercher" />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {(
            [
              ["adaptees", "Adaptées"],
              ["favoris", "Favoris"],
              ["recentes", "Récentes"],
              ["toutes", "Toutes"],
            ] as const
          ).map(([k, v]) => (
            <button key={k} onClick={() => setScope(k)} className={cx("h-8 px-3 rounded-full text-xs font-medium border", scope === k ? "bg-card-2 border-fg-3 text-fg" : "border-line text-fg-2")}>
              {v}
            </button>
          ))}
        </div>
        <ul className="grid gap-1.5">
          {list.map((l) => (
            <li key={l.id}>
              <button onClick={() => onPick(l)} className="w-full text-left rounded-lg border border-line px-3 py-2.5 hover:border-accent/60">
                <p className="text-sm">{l.text}</p>
                <p className="text-[11px] text-fg-3 mt-1 flex items-center gap-1.5">
                  {l.favorite && <Star className="size-3 text-warn" fill="currentColor" />}
                  {l.organ} · {l.anomalyType} · {SEVERITIES[l.nature]}
                  {!l.builtin && " · personnelle"}
                </p>
              </button>
            </li>
          ))}
          {list.length === 0 && <p className="text-sm text-fg-3 py-4">Aucune formulation.</p>}
        </ul>
      </div>
    </Sheet>
  );
}
