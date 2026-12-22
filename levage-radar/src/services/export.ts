import { db, SYNC_TABLES } from "@/db/db";
import { audit } from "@/db/repo";
import {
  FAMILIES,
  ID_FIELDS,
  MISSION_TYPES,
  MISSION_STATUSES,
  POINT_STATES,
  SEVERITIES,
  TEST_KINDS,
  TEST_STATUSES,
  MATCH_LEVELS,
  DOC_KINDS,
  type Company,
  type DocumentRef,
  type Equipment,
  type IdFieldKey,
  type Inspection,
  type Mission,
  type Observation,
  type Photo,
  type Site,
  type TestRecord,
} from "@/db/types";
import { inspectionProgress } from "@/modules/inspection";
import { formatNumber } from "@/modules/test-engine";
import { downloadBlob, formatDate, formatDateTime, safeFileName, siteAddress } from "@/lib/util";
import { resizeImage } from "./photos";

export type ExportFormat = "pdf" | "docx" | "xlsx" | "csv" | "zip";

/** Mention portée par chaque export : document de travail, jamais un rapport officiel. */
export const WORK_NOTICE = "Document de travail généré par MECHANICAL INSPECTOR — ne constitue pas un rapport officiel de vérification.";

const FIELD_STATUS = { confirme: "confirmé", a_confirmer: "à confirmer", indisponible: "indisponible" } as const;

export interface Bundle {
  mission: Mission;
  company?: Company;
  site?: Site;
  items: { inspection: Inspection; equipment: Equipment; observations: Observation[]; tests: TestRecord[]; photos: Photo[]; documents: DocumentRef[] }[];
}

export async function loadBundle(missionId: string): Promise<Bundle> {
  const mission = await db.missions.get(missionId);
  if (!mission) throw new Error("Mission introuvable.");
  const [company, site] = await Promise.all([db.companies.get(mission.companyId), mission.siteId ? db.sites.get(mission.siteId) : undefined]);
  const inspections = (await db.inspections.where("missionId").equals(missionId).toArray()).filter((i) => !i.deleted).sort((a, b) => a.order - b.order);
  const [obs, tests, photos] = await Promise.all([
    db.observations.where("missionId").equals(missionId).toArray(),
    db.tests.where("missionId").equals(missionId).toArray(),
    db.photos.where("missionId").equals(missionId).toArray(),
  ]);
  const items = [];
  for (const inspection of inspections) {
    const equipment = await db.equipment.get(inspection.equipmentId);
    if (!equipment) continue;
    const documents = (await db.documents.where("equipmentIds").equals(equipment.id).toArray()).filter((d) => !d.deleted);
    items.push({
      inspection,
      equipment,
      observations: obs.filter((o) => !o.deleted && o.inspectionId === inspection.id),
      tests: tests.filter((t) => !t.deleted && t.inspectionId === inspection.id),
      photos: photos.filter((p) => !p.deleted && p.inspectionId === inspection.id),
      documents,
    });
  }
  return { mission, company, site, items };
}

// ---------------------------------------------------------------------------
// Tableaux communs
// ---------------------------------------------------------------------------

const missionTitle = (b: Bundle) => `${b.company?.name ?? "Mission"} — ${b.mission.ref}`;
const missionType = (m: Mission) => (m.type === "AUTRE" && m.typeOther ? m.typeOther : MISSION_TYPES[m.type]);

export function equipmentRows(b: Bundle): string[][] {
  return b.items.map(({ equipment: e, inspection: i, observations }) => {
    const p = inspectionProgress(i);
    return [e.label, FAMILIES[e.family], fv(e, "manufacturer"), fv(e, "model"), fv(e, "serial"), fv(e, "capacity"), e.location ?? "", `${p.done}/${p.total}`, String(p.anomalies), String(observations.length)];
  });
}
export const EQUIPMENT_HEAD = ["Équipement", "Famille", "Fabricant", "Modèle", "N° de série", "Capacité", "Emplacement", "Points", "Anomalies", "Observations"];

function fv(e: Equipment, k: IdFieldKey) {
  const f = e.fields[k];
  if (!f) return "";
  if (f.status === "indisponible") return "indisponible";
  return f.value + (f.status === "a_confirmer" && f.value ? " (à confirmer)" : "");
}

export function pointRows(b: Bundle): string[][] {
  const out: string[][] = [];
  for (const { equipment, inspection } of b.items)
    for (const s of inspection.sections)
      for (const pt of s.points) {
        const r = inspection.results[pt.id];
        out.push([equipment.label, s.title, pt.label, r ? POINT_STATES[r.state] : "Non renseigné", r?.measure ?? "", r?.comment ?? ""]);
      }
  return out;
}
export const POINT_HEAD = ["Équipement", "Organe", "Point", "État", "Mesure", "Commentaire"];

export function observationRows(b: Bundle): string[][] {
  return b.items.flatMap(({ equipment, observations }) => observations.map((o) => [equipment.label, o.organ ?? "", SEVERITIES[o.severity], o.text, o.validated ? "oui" : "non"]));
}
export const OBS_HEAD = ["Équipement", "Organe", "Nature", "Observation", "Validée"];

export function testRows(b: Bundle): string[][] {
  return b.items.flatMap(({ equipment, tests }) =>
    tests.map((t) => [
      equipment.label,
      TEST_KINDS[t.kind],
      TEST_STATUSES[t.status],
      t.calculation ? `${formatNumber(t.calculation.result)} ${t.calculation.unit} (${t.calculation.validation === "valide" ? "validée" : "à confirmer"})` : "",
      t.calculation?.source ?? "",
      t.appliedLoad ?? "",
      t.observedResult ?? "",
    ]),
  );
}
export const TEST_HEAD = ["Équipement", "Essai", "Statut", "Charge calculée", "Source du coefficient", "Charge appliquée", "Résultat observé"];

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

/** jsPDF (polices standard) ne couvre que le jeu Latin-1 : on normalise la typographie. */
export function pdfText(s: string) {
  return s
    .replace(/[\u202f\u00a0\u2009]/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u203a/g, ">")
    .replace(/\u00d7/g, "x")
    .replace(/[^\x00-\xff]/g, "?");
}

async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}

export async function buildPdf(b: Bundle, withPhotos = true): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const t = (s: string) => pdfText(s);
  const accent: [number, number, number] = [232, 121, 50];
  let y = 18;

  doc.setFont("helvetica", "bold").setFontSize(16).text(t(missionTitle(b)), 14, y);
  y += 7;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(90);
  doc.text(t(`${missionType(b.mission)} · ${formatDate(b.mission.date)} · ${MISSION_STATUSES[b.mission.status]}`), 14, y);
  y += 5;
  const addr = siteAddress(b.site) || b.company?.address;
  if (b.site || addr) doc.text(t(`${b.site?.name ?? ""}${addr ? ` — ${addr}` : ""}`), 14, y), (y += 5);
  if (b.mission.inspector) doc.text(t(`Inspecteur : ${b.mission.inspector}`), 14, y), (y += 5);
  doc.setFontSize(8).setTextColor(160, 70, 20).text(t(WORK_NOTICE), 14, y + 2);
  doc.setTextColor(0);
  y += 8;

  autoTable(doc, { startY: y, head: [EQUIPMENT_HEAD.map(t)], body: equipmentRows(b).map((r) => r.map(t)), styles: { fontSize: 7.5 }, headStyles: { fillColor: [48, 54, 63] } });

  for (const it of b.items) {
    doc.addPage();
    y = 18;
    doc.setFont("helvetica", "bold").setFontSize(13).text(t(it.equipment.label), 14, y);
    y += 6;
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90).text(t(`${FAMILIES[it.equipment.family]}${it.equipment.location ? ` · ${it.equipment.location}` : ""}`), 14, y);
    doc.setTextColor(0);
    y += 4;
    autoTable(doc, {
      startY: y,
      head: [["Caractéristique", "Valeur", "Source", "Statut"]],
      body: (Object.keys(ID_FIELDS) as IdFieldKey[])
        .filter((k) => it.equipment.fields[k])
        .map((k) => {
          const f = it.equipment.fields[k]!;
          return [ID_FIELDS[k], f.status === "indisponible" ? "-" : f.value, f.source + (f.confidence !== undefined ? ` ${f.confidence} %` : ""), FIELD_STATUS[f.status]].map(t);
        }),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [48, 54, 63] },
    });
    autoTable(doc, {
      head: [["Organe", "Point", "État", "Mesure / commentaire"]],
      body: it.inspection.sections.flatMap((s) =>
        s.points.map((p) => {
          const r = it.inspection.results[p.id];
          return [s.title, p.label, r ? POINT_STATES[r.state] : "Non renseigné", [r?.measure, r?.comment].filter(Boolean).join(" — ")].map(t);
        }),
      ),
      styles: { fontSize: 7.5 },
      headStyles: { fillColor: [48, 54, 63] },
      didParseCell: (d) => {
        if (d.section === "body" && d.column.index === 2) {
          const v = String(d.cell.raw);
          if (v === "Anomalie") d.cell.styles.textColor = [200, 50, 50];
          else if (v === "Non renseigné" || v.startsWith("A contr") || v.startsWith("À contr")) d.cell.styles.textColor = accent;
        }
      },
    });
    if (it.observations.length)
      autoTable(doc, { head: [["Nature", "Organe", "Observation"]], body: it.observations.map((o) => [SEVERITIES[o.severity], o.organ ?? "", o.text].map(t)), styles: { fontSize: 8 }, headStyles: { fillColor: [48, 54, 63] } });
    if (it.tests.length)
      autoTable(doc, { head: [TEST_HEAD.slice(1).map(t)], body: testRows({ ...b, items: [it] }).map((r) => r.slice(1).map(t)), styles: { fontSize: 7.5 }, headStyles: { fillColor: [48, 54, 63] } });
    if (it.documents.length)
      autoTable(doc, {
        head: [["Document", "Type", "Correspondance", "Source", "Consulté le"]],
        body: it.documents.map((d) => [d.title, DOC_KINDS[d.kind], MATCH_LEVELS[d.matchLevel], d.source ?? "", formatDate(d.consultedAt)].map(t)),
        styles: { fontSize: 7.5 },
        headStyles: { fillColor: [48, 54, 63] },
      });
    if (withPhotos && it.photos.length) {
      let py = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
      let col = 0;
      const pw = (W - 28 - 6) / 2;
      for (const ph of it.photos.slice(0, 8)) {
        const img = await resizeImage(ph.annotated ?? ph.blob, 900, 0.75);
        const h = (pw * img.height) / img.width;
        if (py + h > 280) {
          doc.addPage();
          py = 18;
          col = 0;
        }
        doc.addImage(await blobToDataUrl(img.blob), "JPEG", 14 + col * (pw + 6), py, pw, h);
        if (ph.caption) doc.setFontSize(7).text(t(ph.caption).slice(0, 90), 14 + col * (pw + 6), py + h + 3.5);
        if (col === 1) py += h + 8;
        col = col === 0 ? 1 : 0;
      }
    }
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7).setTextColor(140).text(t(`${b.mission.ref} · Document de travail, non officiel · ${formatDateTime(new Date().toISOString())} · ${i}/${n}`), 14, 290);
  }
  return doc.output("blob");
}

// ---------------------------------------------------------------------------
// DOCX
// ---------------------------------------------------------------------------

export async function buildDocx(b: Bundle): Promise<Blob> {
  const d = await import("docx");
  const cell = (s: string, bold = false) => new d.TableCell({ children: [new d.Paragraph({ children: [new d.TextRun({ text: s, bold, size: 18 })] })] });
  const table = (head: string[], rows: string[][]) =>
    new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [new d.TableRow({ tableHeader: true, children: head.map((h) => cell(h, true)) }), ...rows.map((r) => new d.TableRow({ children: r.map((c) => cell(c)) }))] });
  const children: (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] = [
    new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(missionTitle(b))] }),
    new d.Paragraph({ children: [new d.TextRun({ text: `${missionType(b.mission)} · ${formatDate(b.mission.date)} · ${MISSION_STATUSES[b.mission.status]}`, color: "666666" })] }),
    new d.Paragraph({ children: [new d.TextRun({ text: WORK_NOTICE, italics: true, color: "B4501E", size: 18 })] }),
    new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun("Équipements")] }),
    table(EQUIPMENT_HEAD, equipmentRows(b)),
  ];
  for (const it of b.items) {
    const one = { ...b, items: [it] };
    children.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new d.TextRun(it.equipment.label)] }));
    children.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_2, children: [new d.TextRun("Contrôle")] }), table(POINT_HEAD.slice(1), pointRows(one).map((r) => r.slice(1))));
    if (it.observations.length) children.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_2, children: [new d.TextRun("Observations")] }), table(OBS_HEAD.slice(1), observationRows(one).map((r) => r.slice(1))));
    if (it.tests.length) children.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_2, children: [new d.TextRun("Essais")] }), table(TEST_HEAD.slice(1), testRows(one).map((r) => r.slice(1))));
  }
  return d.Packer.toBlob(new d.Document({ creator: "MECHANICAL INSPECTOR", title: missionTitle(b), sections: [{ children }] }));
}

// ---------------------------------------------------------------------------
// XLSX / CSV
// ---------------------------------------------------------------------------

export async function buildXlsx(b: Bundle): Promise<Blob> {
  const { default: writeXlsxFile } = await import("write-excel-file");
  const sheet = (head: string[], rows: string[][]) => [head.map((h) => ({ value: h, fontWeight: "bold" as const })), ...rows.map((r) => r.map((v) => ({ value: v })))];
  return writeXlsxFile(
    [sheet(EQUIPMENT_HEAD, equipmentRows(b)), sheet(POINT_HEAD, pointRows(b)), sheet(OBS_HEAD, observationRows(b)), sheet(TEST_HEAD, testRows(b)), [[{ value: WORK_NOTICE }]]],
    { sheets: ["Équipements", "Contrôle", "Observations", "Essais", "Mention"] },
  );
}

export function toCsv(head: string[], rows: string[][]): string {
  const esc = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "\ufeff" + [head, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}

// ---------------------------------------------------------------------------
// ZIP (dossier complet)
// ---------------------------------------------------------------------------

export async function buildZip(b: Bundle): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  const base = safeFileName(`${b.mission.ref}_${b.company?.name ?? ""}`);
  files[`${base}/dossier.pdf`] = new Uint8Array(await (await buildPdf(b, false)).arrayBuffer());
  files[`${base}/donnees.xlsx`] = new Uint8Array(await (await buildXlsx(b)).arrayBuffer());
  files[`${base}/observations.csv`] = strToU8(toCsv(OBS_HEAD, observationRows(b)));
  files[`${base}/controle.csv`] = strToU8(toCsv(POINT_HEAD, pointRows(b)));
  files[`${base}/LISEZ-MOI.txt`] = strToU8(`${WORK_NOTICE}\r\nGénéré le ${formatDateTime(new Date().toISOString())}.\r\n`);
  for (const it of b.items) {
    const dir = `${base}/photos/${safeFileName(it.equipment.label)}`;
    for (const [i, p] of it.photos.entries()) {
      files[`${dir}/${String(i + 1).padStart(2, "0")}_${p.kind}.jpg`] = new Uint8Array(await p.blob.arrayBuffer());
      if (p.annotated) files[`${dir}/${String(i + 1).padStart(2, "0")}_${p.kind}_annotee.jpg`] = new Uint8Array(await p.annotated.arrayBuffer());
    }
    for (const d of it.documents) if (d.file) files[`${base}/documentation/${safeFileName(d.fileName ?? d.title)}`] = new Uint8Array(await d.file.arrayBuffer());
  }
  return new Blob([zipSync(files, { level: 6 }) as BlobPart], { type: "application/zip" });
}

export async function exportMission(missionId: string, format: ExportFormat, csvKind: "observations" | "controle" | "equipements" = "observations") {
  const b = await loadBundle(missionId);
  const name = safeFileName(`${b.mission.ref}_${b.company?.name ?? "mission"}`);
  let blob: Blob;
  let ext: string = format;
  if (format === "pdf") blob = await buildPdf(b);
  else if (format === "docx") blob = await buildDocx(b);
  else if (format === "xlsx") blob = await buildXlsx(b);
  else if (format === "zip") blob = await buildZip(b);
  else {
    const [head, rows] = csvKind === "controle" ? [POINT_HEAD, pointRows(b)] : csvKind === "equipements" ? [EQUIPMENT_HEAD, equipmentRows(b)] : [OBS_HEAD, observationRows(b)];
    blob = new Blob([toCsv(head, rows)], { type: "text/csv;charset=utf-8" });
    ext = "csv";
  }
  downloadBlob(blob, `${name}${format === "csv" ? `_${csvKind}` : ""}.${ext}`);
  await audit("missions", missionId, "export", `Export ${format.toUpperCase()} de ${b.mission.ref}`);
}

// ---------------------------------------------------------------------------
// Sauvegarde complète et restauration
// ---------------------------------------------------------------------------

const BLOB_KEYS = ["blob", "thumb", "annotated", "file"] as const;

/** Construit l'archive de sauvegarde complète (données + fichiers). */
export async function buildBackup(): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  const data: Record<string, unknown[]> = {};
  for (const t of SYNC_TABLES) {
    const rows = await db.table(t).toArray();
    data[t] = [];
    for (const r of rows as Record<string, unknown>[]) {
      const copy: Record<string, unknown> = { ...r };
      for (const k of BLOB_KEYS) {
        const v = r[k];
        if (v instanceof Blob) {
          const path = `fichiers/${t}/${r.id}_${k}`;
          files[path] = new Uint8Array(await v.arrayBuffer());
          copy[k] = { __file: path, type: v.type };
        }
      }
      data[t].push(copy);
    }
  }
  files["donnees.json"] = strToU8(JSON.stringify({ app: "mechanical-inspector", version: db.verno, exportedAt: new Date().toISOString(), data }));
  return new Blob([zipSync(files) as BlobPart], { type: "application/zip" });
}

export async function exportBackup(): Promise<void> {
  downloadBlob(await buildBackup(), `sauvegarde_mechanical-inspector_${new Date().toISOString().slice(0, 10)}.zip`);
  await audit("application", "sauvegarde", "export", "Sauvegarde complète exportée");
}

/** Restaure une sauvegarde : fusion, la version la plus récente de chaque enregistrement est conservée. */
export async function importBackup(file: File): Promise<{ imported: number; skipped: number }> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  if (!files["donnees.json"]) throw new Error("Fichier de sauvegarde invalide.");
  const parsed = JSON.parse(strFromU8(files["donnees.json"])) as { app?: string; data: Record<string, Record<string, unknown>[]> };
  if (parsed.app !== "mechanical-inspector") throw new Error("Cette sauvegarde ne provient pas de MECHANICAL INSPECTOR.");
  let imported = 0;
  let skipped = 0;
  for (const t of SYNC_TABLES) {
    const rows = parsed.data[t] ?? [];
    for (const r of rows) {
      for (const k of BLOB_KEYS) {
        const v = r[k] as { __file?: string; type?: string } | undefined;
        if (v?.__file) r[k] = files[v.__file] ? new Blob([files[v.__file] as BlobPart], { type: v.type }) : undefined;
      }
      const cur = (await db.table(t).get(r.id as string)) as { updatedAt?: string } | undefined;
      if (cur?.updatedAt && cur.updatedAt >= (r.updatedAt as string)) {
        skipped++;
        continue;
      }
      await db.table(t).put(r);
      await db.outbox.put({ key: `${t}:${r.id}`, table: t as (typeof SYNC_TABLES)[number], id: r.id as string, at: new Date().toISOString() });
      imported++;
    }
  }
  await audit("application", "sauvegarde", "import", `Sauvegarde importée : ${imported} élément(s), ${skipped} déjà à jour`);
  return { imported, skipped };
}
