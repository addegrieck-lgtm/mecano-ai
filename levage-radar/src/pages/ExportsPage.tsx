import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, FileText, FileSpreadsheet, FileArchive, FileType, Table, DatabaseBackup, Upload, Loader2, Info } from "lucide-react";
import { db } from "@/db/db";
import { Card, CardHeader, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { useConfirm, useToast } from "@/components/ui/overlay";
import { exportBackup, exportMission, importBackup, WORK_NOTICE, type ExportFormat } from "@/services/export";
import { usePrefs } from "@/app/preferences";
import { MIGRATION_BACKUP_KEY } from "@/services/bootstrap";
import { downloadBlob, formatDateTime } from "@/lib/util";

const FORMATS: { id: ExportFormat; label: string; desc: string; icon: typeof FileText }[] = [
  { id: "pdf", label: "PDF", desc: "Dossier de travail lisible, avec photos", icon: FileText },
  { id: "docx", label: "Word (DOCX)", desc: "Texte modifiable pour votre propre rapport", icon: FileType },
  { id: "xlsx", label: "Excel (XLSX)", desc: "Équipements, points, observations, essais", icon: FileSpreadsheet },
  { id: "csv", label: "CSV", desc: "Données tabulaires (séparateur ;)", icon: Table },
  { id: "zip", label: "Dossier ZIP", desc: "PDF + Excel + CSV + photos + documentation", icon: FileArchive },
];

export default function ExportsPage() {
  const { prefs } = usePrefs();
  const snapshot = useLiveQuery(async () => (await db.settings.get(MIGRATION_BACKUP_KEY))?.value as { at: string; from: number; to: number; blob: Blob } | undefined, []);
  const [params] = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [missionId, setMissionId] = useState(params.get("mission") ?? "");
  const [csvKind, setCsvKind] = useState<"observations" | "controle" | "equipements">("observations");
  const [busy, setBusy] = useState<string | null>(null);
  const missions = useLiveQuery(async () => (await db.missions.toArray()).filter((m) => !m.deleted && (prefs.showDemo || !m.demo)).sort((a, b) => b.date.localeCompare(a.date)), [prefs.showDemo]);
  const companies = useLiveQuery(async () => new Map((await db.companies.toArray()).map((c) => [c.id, c.name])), []);
  const selected = missionId || missions?.[0]?.id || "";

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message || "Échec de l'export", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Exports" subtitle="Documents de travail et sauvegardes" />
      <div className="flex gap-2.5 rounded-xl border border-warn/30 bg-warn/8 p-3.5 text-sm text-fg-2 mb-5">
        <Info className="size-4 mt-0.5 shrink-0 text-warn" />
        <p>{WORK_NOTICE} Les exports servent de base à votre rédaction dans l'outil officiel de votre organisme.</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="Exporter une mission" icon={Download} />
          {missions?.length ? (
            <>
              <Select label="Mission" value={selected} onChange={(e) => setMissionId(e.target.value)}>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ref} · {companies?.get(m.companyId) ?? ""} · {m.date}
                    {m.demo ? " (fictif)" : ""}
                  </option>
                ))}
              </Select>
              <div className="grid sm:grid-cols-2 gap-3 mt-4">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    disabled={!!busy}
                    onClick={() => run(f.id, () => exportMission(selected, f.id, csvKind))}
                    className="flex items-start gap-3 rounded-xl border border-line p-4 text-left hover:border-accent/60 disabled:opacity-60"
                  >
                    {busy === f.id ? <Loader2 className="size-5 text-accent animate-spin" /> : <f.icon className="size-5 text-accent" />}
                    <span>
                      <span className="block text-sm font-semibold">{f.label}</span>
                      <span className="block text-xs text-fg-3 mt-0.5">{f.desc}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-4 sm:w-72">
                <Select label="Contenu du CSV" value={csvKind} onChange={(e) => setCsvKind(e.target.value as typeof csvKind)}>
                  <option value="observations">Observations</option>
                  <option value="controle">Points de contrôle</option>
                  <option value="equipements">Équipements</option>
                </Select>
              </div>
            </>
          ) : (
            <p className="text-sm text-fg-3">Aucune mission à exporter.</p>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader title="Sauvegarde complète" icon={DatabaseBackup} />
          <p className="text-sm text-fg-2 mb-4">Toutes vos données (photos et documents inclus) dans un fichier ZIP à conserver en lieu sûr. Ce fichier n'est pas chiffré.</p>
          <div className="grid gap-2">
            <Button icon={busy === "backup" ? Loader2 : Download} disabled={!!busy} onClick={() => run("backup", exportBackup)}>
              Télécharger la sauvegarde
            </Button>
            {snapshot && (
              <Button icon={Download} onClick={() => downloadBlob(snapshot.blob, `instantane_avant_version_${snapshot.to}_${snapshot.at.slice(0, 10)}.zip`)}>
                Instantané avant mise à jour ({formatDateTime(snapshot.at)})
              </Button>
            )}
            <label className="inline-flex">
              <span className="sr-only">Restaurer une sauvegarde</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="sr-only peer"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (!(await confirm({ title: "Restaurer cette sauvegarde ?", message: "Les éléments plus récents sur cet appareil sont conservés ; les autres sont remplacés par ceux de la sauvegarde.", confirmLabel: "Restaurer" }))) return;
                  await run("import", async () => {
                    const r = await importBackup(f);
                    toast(`${r.imported} élément(s) restauré(s), ${r.skipped} déjà à jour`);
                  });
                }}
              />
              <span className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg border border-line bg-card px-4 text-sm font-medium cursor-pointer hover:bg-card-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                {busy === "import" ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Restaurer une sauvegarde
              </span>
            </label>
          </div>
        </Card>
      </div>
    </>
  );
}
