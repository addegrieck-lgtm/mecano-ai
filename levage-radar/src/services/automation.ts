import { db } from "@/db/db";
import { create, update } from "@/db/repo";
import type { DocumentRef, Equipment, EquipmentModel, Extraction, IdFieldKey, Job, Manufacturer, RefPointCustom, SpecValue } from "@/db/types";
import { ID_FIELDS } from "@/db/types";
import { nowIso, uid } from "@/lib/util";
import { readPrefs } from "@/app/preferences";
import { MANUFACTURERS } from "@/modules/referential/manufacturers";
import { TYPE_BY_ID } from "@/modules/referential/catalog";
import { COMPONENT_BY_ID } from "@/modules/referential/components";
import { detectUsefulPages, guessKind, guessLanguage, guessRevision, key, matchManufacturer, matchModel, quoteOnPage, rootDomain, scoreResult } from "@/modules/referential/matching";
import type { DataStatus } from "@/modules/referential/model";
import { journal } from "./journal";

/**
 * Moteur d'automatisation de la bibliothèque technique.
 *
 * Il enchaîne seul : rapprochement fabricant / modèle → recherche documentaire → téléchargement des
 * documents publics → lecture, indexation, classement → analyse (si un assistant est configuré) →
 * enrichissement des fiches → veille des nouvelles versions.
 *
 * Principes :
 * - aucune confirmation demandée pour ces opérations ; chaque action est tracée dans le journal ;
 * - une information incertaine est enregistrée « à confirmer » et le reste continue ;
 * - rien n'est inventé ; un document n'est rattaché à un équipement que si la correspondance est exacte ;
 * - les valeurs existantes ne sont jamais écrasées ; les anciennes versions ne sont jamais supprimées ;
 * - les décisions d'inspection (conformité, résultats, essais, anomalies) ne sont jamais automatisées.
 */

const MAX_ATTEMPTS = 4;
const BACKOFF_MIN = [1, 10, 60, 360];
const VERSION_CHECK_DAYS = 30;
const DOCS_PER_SEARCH = 6;

// ---------------------------------------------------------------------------
// File de tâches
// ---------------------------------------------------------------------------

export async function enqueue(kind: Job["kind"], jobKey: string, payload: Record<string, unknown>, notBefore?: string) {
  const existing = await db.jobs.where("key").equals(jobKey).first();
  const now = nowIso();
  if (existing) {
    if (existing.status === "en_attente" || existing.status === "en_cours") return;
    await db.jobs.update(existing.id, { status: "en_attente", attempts: 0, payload, notBefore, updatedAt: now, error: undefined });
  } else await db.jobs.add({ id: uid(), kind, key: jobKey, payload, status: "en_attente", attempts: 0, notBefore, createdAt: now, updatedAt: now });
  kick();
}

let running = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

function kick(delay = 400) {
  if (!started) return;
  clearTimeout(timer);
  timer = setTimeout(() => void loop(), delay);
}

/** Démarre le moteur (après déverrouillage). Sans effet si déjà démarré. */
export function startAutomation() {
  if (started) return;
  started = true;
  window.addEventListener("online", () => kick());
  void backfill().finally(() => kick(1500));
}

/** Pour les tests et l'écran « Automatisation ». */
export async function runPendingJobs(limit = 50) {
  for (let i = 0; i < limit; i++) if (!(await step())) break;
}

async function loop() {
  if (running) return;
  running = true;
  try {
    while (await step()) {
      /* tâche suivante */
    }
  } finally {
    running = false;
  }
  const next = (await db.jobs.where("status").equals("en_attente").toArray()).map((j) => j.notBefore).filter(Boolean).sort()[0];
  if (next) kick(Math.max(2000, Math.min(3_600_000, Date.parse(next) - Date.now())));
}

async function step(): Promise<boolean> {
  const prefs = await readPrefs();
  if (!prefs.autoLibrary) return false;
  const now = nowIso();
  const job = (await db.jobs.where("status").equals("en_attente").toArray()).filter((j) => !j.notBefore || j.notBefore <= now).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!job) return false;
  const needsNet = job.kind !== "catalog_match" && job.kind !== "doc_text";
  if (needsNet && !navigator.onLine) {
    await db.jobs.update(job.id, { notBefore: new Date(Date.now() + 5 * 60_000).toISOString() });
    return true;
  }
  await db.jobs.update(job.id, { status: "en_cours", updatedAt: now });
  try {
    await HANDLERS[job.kind](job.payload);
    await db.jobs.update(job.id, { status: "termine", updatedAt: nowIso(), error: undefined });
  } catch (e) {
    const err = e as Error & { wait?: number; final?: boolean };
    const attempts = job.attempts + 1;
    const final = err.final || attempts >= MAX_ATTEMPTS;
    await db.jobs.update(job.id, {
      status: final ? "echec" : "en_attente",
      attempts,
      error: err.message,
      updatedAt: nowIso(),
      notBefore: final ? undefined : new Date(Date.now() + (err.wait ?? BACKOFF_MIN[attempts - 1] * 60_000)).toISOString(),
    });
    if (final) await journal("erreur", `${JOB_LABEL[job.kind]} : échec`, { detail: err.message, result: "echec", entityId: String(job.payload.id ?? "") });
  }
  return true;
}

export const JOB_LABEL: Record<Job["kind"], string> = {
  catalog_match: "Rapprochement catalogue",
  doc_search: "Recherche documentaire",
  doc_fetch: "Téléchargement",
  doc_text: "Lecture et indexation",
  doc_analyze: "Analyse du document",
  version_check: "Recherche de nouvelle version",
};

const HANDLERS: Record<Job["kind"], (p: Record<string, unknown>) => Promise<void>> = {
  catalog_match: (p) => catalogMatch(String(p.id)),
  doc_search: (p) => docSearch(String(p.id)),
  doc_fetch: (p) => docFetch(String(p.id)),
  doc_text: (p) => docText(String(p.id)),
  doc_analyze: (p) => docAnalyze(String(p.id)),
  version_check: (p) => versionCheck(String(p.id)),
};

/** À appeler quand l'identification d'un équipement change. */
export function identificationChanged(equipmentId: string, field?: IdFieldKey) {
  if (field && !["manufacturer", "brand", "model", "type"].includes(field)) return;
  void enqueue("catalog_match", `match:${equipmentId}`, { id: equipmentId });
}

/** Rattrapage au démarrage : équipements non rapprochés, documents non lus, veille des versions. */
async function backfill() {
  for (const e of await db.equipment.toArray()) {
    if (e.deleted || e.demo) continue;
    const hasId = e.fields.manufacturer?.value || e.fields.brand?.value;
    if (hasId && (!e.manufacturerId || (e.fields.model?.value && !e.modelId))) await enqueue("catalog_match", `match:${e.id}`, { id: e.id });
  }
  const limit = new Date(Date.now() - VERSION_CHECK_DAYS * 86_400_000).toISOString();
  for (const d of await db.documents.toArray()) {
    if (d.deleted || d.supersededBy) continue;
    if (d.file && !d.pagesText) await enqueue("doc_text", `text:${d.id}`, { id: d.id });
    if (d.autoFound && d.url && d.access === "enregistre" && (d.downloadedAt ?? "") < limit) await enqueue("version_check", `version:${d.id}`, { id: d.id });
  }
}

// ---------------------------------------------------------------------------
// Fabricants et modèles
// ---------------------------------------------------------------------------

export async function seedManufacturers() {
  const stamp = "2000-01-01T00:00:00.000Z";
  await db.transaction("rw", db.manufacturers, async () => {
    for (const m of MANUFACTURERS) {
      if (await db.manufacturers.get(`mfr-${m.id}`)) continue;
      await db.manufacturers.add({
        id: `mfr-${m.id}`,
        name: m.name,
        aliases: m.aliases ?? [],
        brands: m.brands ?? [],
        families: m.families,
        website: m.website,
        portals: m.portals,
        status: m.status,
        source: m.note,
        builtin: true,
        createdAt: stamp,
        updatedAt: stamp,
      });
    }
  });
}

const alive = <T extends { deleted?: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted);

async function catalogMatch(equipmentId: string) {
  const eq = await db.equipment.get(equipmentId);
  if (!eq || eq.deleted) return;
  const makerText = eq.fields.manufacturer?.value || eq.fields.brand?.value;
  const modelText = eq.fields.model?.value;
  if (!makerText) return;
  const makers = alive(await db.manufacturers.toArray());
  const found = matchManufacturer(makerText, makers);
  let maker: Manufacturer | undefined = found[0]?.score >= 0.8 ? found[0].item : undefined;
  const patch: Partial<Equipment> = {};
  if (!maker) {
    // Fabricant inconnu du catalogue : fiche créée « à confirmer », jamais fusionnée sur une simple ressemblance.
    maker = await create<Manufacturer>("manufacturers", { name: makerText.trim(), aliases: [], brands: [], families: [], status: "a_confirmer", source: `Lu ou saisi sur l'équipement « ${eq.label} »` });
    await journal("enrichissement", `Fabricant ajouté au catalogue : ${maker.name}`, { entity: "manufacturers", entityId: maker.id, result: "a_confirmer", detail: found[0] ? `Ressemblance avec ${found[0].item.name} non retenue (score ${found[0].score}).` : undefined });
  } else if (found[0].score < 1) {
    await journal("classement", `« ${makerText} » rapproché de ${maker.name}`, { entity: "equipment", entityId: eq.id, result: "a_confirmer", detail: `Correspondance approchée (score ${found[0].score}).` });
  }
  if (eq.manufacturerId !== maker.id) patch.manufacturerId = maker.id;

  if (modelText) {
    const models = alive(await db.models.where("manufacturerId").equals(maker.id).toArray());
    const hit = matchModel(modelText, models);
    let model: EquipmentModel | undefined;
    if (hit[0]?.level === "exact") {
      model = hit[0].item;
      patch.modelMatch = "exact";
    } else {
      model = await create<EquipmentModel>("models", {
        manufacturerId: maker.id,
        name: modelText.trim(),
        typeId: eq.typeId,
        specs: [],
        status: eq.fields.model?.status === "confirme" ? "saisie" : "a_confirmer",
        sources: [{ label: `Plaque / identification de « ${eq.label} »`, at: nowIso() }],
      });
      patch.modelMatch = eq.fields.model?.status === "confirme" ? "exact" : "a_confirmer";
      await journal("enrichissement", `Modèle ajouté : ${maker.name} ${model.name}`, {
        entity: "models",
        entityId: model.id,
        result: "a_confirmer",
        detail: hit.length ? `Modèles proches existants : ${hit.map((h) => h.item.name).join(", ")} — non fusionnés automatiquement.` : undefined,
      });
    }
    if (eq.modelId !== model.id) patch.modelId = model.id;
    await enrichModelFromEquipment(model, eq);
    await enqueue("doc_search", `search:${model.id}`, { id: model.id });
  }
  if (Object.keys(patch).length) await update<Equipment>("equipment", eq.id, patch, { summary: `Rapprochement catalogue : ${maker.name}${modelText ? ` ${modelText}` : ""}` });
}

const SPEC_KEYS: IdFieldKey[] = ["capacity", "span", "liftHeight", "mass", "voltage", "power", "speed"];

/** Les caractéristiques confirmées sur un équipement alimentent la fiche modèle (avec leur source). */
async function enrichModelFromEquipment(model: EquipmentModel, eq: Equipment) {
  const fresh = (await db.models.get(model.id)) ?? model;
  const specs = [...fresh.specs];
  let added = 0;
  for (const k of SPEC_KEYS) {
    const f = eq.fields[k];
    if (!f?.value || f.status === "indisponible") continue;
    if (specs.some((s) => s.key === k && key(s.value) === key(f.value))) continue;
    specs.push({ key: k, label: ID_FIELDS[k], value: f.value, source: `Équipement « ${eq.label} » (${f.source === "ocr" ? "lecture de plaque" : f.source})`, status: f.status === "confirme" ? "validee" : "a_confirmer", at: nowIso() });
    added++;
  }
  if (added) await update<EquipmentModel>("models", model.id, { specs });
}

// ---------------------------------------------------------------------------
// Recherche documentaire
// ---------------------------------------------------------------------------

interface SearchHit {
  title: string;
  url: string;
  description: string;
  isPdf: boolean;
  host: string;
  query: string;
}

async function api<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as T;
  return { status: r.status, data };
}

const PROVIDER_LABEL: Record<string, string> = { tavily: "Tavily", brave: "Brave Search" };

/**
 * Ajout d'une documentation à partir d'un lien collé par l'inspecteur (sans compte de recherche).
 * Le document suit ensuite la même chaîne automatique : téléchargement, lecture, classement, analyse.
 * Le rattachement à l'équipement est le choix de l'inspecteur ; la correspondance au modèle reste
 * évaluée et signalée « à confirmer » si le lien ne cite pas la référence.
 */
export async function addDocumentFromLink(rawUrl: string, ctx: { equipmentId?: string } = {}): Promise<DocumentRef> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error("Adresse invalide : collez un lien complet commençant par https://");
  }
  if (url.protocol !== "https:") throw new Error("Seuls les liens https:// sont acceptés.");
  const existing = alive(await db.documents.toArray()).find((d) => d.url === url.toString());
  const eq = ctx.equipmentId ? await db.equipment.get(ctx.equipmentId) : undefined;
  if (existing) {
    if (eq && !existing.equipmentIds.includes(eq.id)) await update<DocumentRef>("documents", existing.id, { equipmentIds: [...existing.equipmentIds, eq.id] }, { summary: `Document rattaché à ${eq.label}` });
    return existing;
  }
  const maker = eq?.manufacturerId ? await db.manufacturers.get(eq.manufacturerId) : undefined;
  const model = eq?.modelId ? await db.models.get(eq.modelId) : undefined;
  const title = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? url.hostname).replace(/[-_]+/g, " ");
  const s = maker && model ? scoreResult({ title, url: url.toString(), description: "" }, { manufacturer: maker.name, aliases: maker.aliases, website: maker.website, model: model.name }) : undefined;
  const exact = s?.level === "exact";
  const doc = await create<DocumentRef>("documents", {
    title: title || url.hostname,
    kind: guessKind(`${title} ${url}`),
    manufacturer: maker?.name ?? eq?.fields.manufacturer?.value,
    model: model?.name ?? eq?.fields.model?.value,
    manufacturerId: maker?.id,
    modelId: model?.id,
    equipmentIds: eq ? [eq.id] : [],
    source: s?.official ? "Site officiel du fabricant" : url.hostname,
    url: url.toString(),
    consultedAt: nowIso(),
    matchLevel: exact ? "exact" : eq ? "variante" : "incertain",
    variantNote: exact ? undefined : "Lien ajouté par l'inspecteur : correspondance au modèle à confirmer à la lecture.",
    access: "lien",
    autoFound: { query: "Lien ajouté par l'inspecteur", score: s?.score ?? 0, reasons: s?.reasons ?? ["lien fourni par l'inspecteur"], provider: "Lien ajouté", at: nowIso() },
  });
  await journal("telechargement", `Lien ajouté : ${doc.title}`, { entity: "documents", entityId: doc.id, url: doc.url, detail: eq ? `Rattaché à ${eq.label}.` : undefined });
  await enqueue("doc_fetch", `fetch:${doc.id}`, { id: doc.id });
  return doc;
}

export function buildQueries(maker: Pick<Manufacturer, "name" | "website">, model: string): string[] {
  const host = maker.website ? new URL(maker.website).hostname.replace(/^www\./, "") : "";
  return [`"${maker.name}" "${model}" operator manual pdf`, `"${maker.name}" "${model}" notice d'utilisation pdf`, `"${maker.name}" "${model}" service manual specifications`, ...(host ? [`site:${rootDomain(host)} ${model} manual`] : [])];
}

async function docSearch(modelId: string) {
  const model = await db.models.get(modelId);
  if (!model || model.deleted) return;
  const maker = await db.manufacturers.get(model.manufacturerId);
  if (!maker) return;
  const queries = buildQueries(maker, model.name);
  const { status, data } = await api<{ results?: SearchHit[]; provider?: string; error?: string; code?: string }>("/api/docsearch", { queries });
  if (status === 503) {
    await journal("recherche", `Recherche en ligne non configurée — ${maker.name} ${model.name}`, { result: "ignore", detail: data.error });
    throw Object.assign(new Error(data.error ?? "Recherche non configurée."), { final: true });
  }
  if (status === 401) throw Object.assign(new Error("Session expirée : la recherche reprendra après déverrouillage."), { wait: 30 * 60_000 });
  if (status === 429) throw Object.assign(new Error(data.error ?? "Quota atteint."), { wait: 60 * 60_000 });
  if (status !== 200) throw new Error(data.error ?? `Recherche indisponible (${status}).`);

  const ctx = { manufacturer: maker.name, aliases: maker.aliases, website: maker.website, model: model.name, modelAliases: model.aliases };
  const scored = (data.results ?? []).map((r) => ({ r, s: scoreResult(r, ctx) })).filter((x) => x.s.level === "exact" || x.s.level === "gamme");
  scored.sort((a, b) => b.s.score - a.s.score);
  const existing = alive(await db.documents.toArray());
  const known = new Set(existing.map((d) => d.url).filter(Boolean));
  const equipments = alive(await db.equipment.where("modelId").equals(model.id).toArray());
  let created = 0;
  for (const { r, s } of scored) {
    if (created >= DOCS_PER_SEARCH) break;
    if (known.has(r.url)) continue;
    if (!r.isPdf && !s.official) continue; // pages web tierces : non retenues
    const exact = s.level === "exact" && model.status !== "non_applicable";
    const doc = await create<DocumentRef>("documents", {
      title: r.title || r.url,
      kind: s.kind,
      manufacturer: maker.name,
      model: model.name,
      manufacturerId: maker.id,
      modelId: exact ? model.id : undefined,
      // Rattachement à l'équipement seulement si la correspondance est exacte et le modèle identifié.
      equipmentIds: exact ? equipments.filter((e) => e.modelMatch === "exact").map((e) => e.id) : [],
      source: s.official ? "Site officiel du fabricant" : r.host,
      url: r.url,
      consultedAt: nowIso(),
      matchLevel: s.level === "exact" ? "exact" : "gamme",
      variantNote: s.level === "exact" ? undefined : "Référence proche : gamme ou variante à confirmer.",
      access: "lien",
      autoFound: { query: r.query, score: s.score, reasons: s.reasons, provider: PROVIDER_LABEL[data.provider ?? ""] ?? data.provider ?? "Recherche", at: nowIso() },
    });
    created++;
    known.add(r.url);
    if (r.isPdf) await enqueue("doc_fetch", `fetch:${doc.id}`, { id: doc.id });
  }
  await update<EquipmentModel>("models", model.id, { docSearchAt: nowIso() });
  await journal("recherche", `Documentation de ${maker.name} ${model.name} : ${data.results?.length ?? 0} résultat(s), ${created} retenu(s)`, {
    entity: "models",
    entityId: model.id,
    result: created ? "ok" : "a_confirmer",
    detail: `Requêtes : ${queries.join(" | ")}${created ? "" : "\nAucun document suffisamment correspondant : la recherche pourra être relancée."}`,
  });
}

async function docFetch(docId: string) {
  const doc = await db.documents.get(docId);
  if (!doc || doc.deleted || !doc.url) return;
  const { status, data } = await api<{ access?: DocumentRef["access"]; reason?: string; base64?: string; sha256?: string; size?: number; finalUrl?: string; error?: string }>("/api/docfetch", { url: doc.url });
  if (status === 401) throw Object.assign(new Error("Session expirée."), { wait: 30 * 60_000 });
  if (status === 400) {
    await update<DocumentRef>("documents", doc.id, { access: "inaccessible", accessReason: data.error });
    return;
  }
  if (status !== 200) throw new Error(data.error ?? `Téléchargement impossible (${status}).`);
  if (data.access !== "enregistre" || !data.base64) {
    await update<DocumentRef>("documents", doc.id, { access: data.access ?? "inaccessible", accessReason: data.reason });
    await journal("telechargement", `Non téléchargé : ${doc.title}`, { entity: "documents", entityId: doc.id, url: doc.url, result: "ignore", detail: data.reason });
    return;
  }
  const bin = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
  const dup = alive(await db.documents.where("sha256").equals(data.sha256!).toArray()).find((d) => d.id !== doc.id);
  if (dup) {
    await update<DocumentRef>("documents", doc.id, { access: "lien", sha256: data.sha256, accessReason: `Doublon : fichier identique à « ${dup.title} ».`, notes: `Même fichier que « ${dup.title} » (empreinte identique).` });
    await journal("doublon", `Doublon détecté : ${doc.title}`, { entity: "documents", entityId: doc.id, url: doc.url, detail: `Identique à « ${dup.title} » — le fichier n'est pas enregistré deux fois.` });
    return;
  }
  const file = new Blob([bin], { type: "application/pdf" });
  await update<DocumentRef>("documents", doc.id, { file, fileName: decodeURIComponent((data.finalUrl ?? doc.url).split("/").pop()?.split("?")[0] || "document.pdf"), sha256: data.sha256, size: data.size, format: "PDF", access: "enregistre", accessReason: undefined, downloadedAt: nowIso(), versionGroup: doc.versionGroup ?? doc.id });
  await journal("telechargement", `Téléchargé : ${doc.title}`, { entity: "documents", entityId: doc.id, url: data.finalUrl ?? doc.url, detail: `${Math.round((data.size ?? 0) / 1024)} ko — SHA-256 ${data.sha256?.slice(0, 16)}…` });
  await enqueue("doc_text", `text:${doc.id}`, { id: doc.id });
}

// ---------------------------------------------------------------------------
// Lecture, indexation, classement
// ---------------------------------------------------------------------------

async function docText(docId: string) {
  const doc = await db.documents.get(docId);
  if (!doc?.file || doc.deleted) return;
  const { extractPdfText, ocrPdfPages } = await import("./documents");
  const { pages, pageCount } = await extractPdfText(doc.file);
  const empty = pages.map((t, i) => (t.replace(/\s/g, "").length < 20 ? i + 1 : 0)).filter(Boolean);
  let ocrPages: number[] | undefined;
  if (empty.length && navigator.onLine) {
    try {
      const read = await ocrPdfPages(doc.file, empty);
      for (const [n, t] of Object.entries(read)) pages[Number(n) - 1] = t;
      ocrPages = Object.keys(read).map(Number);
    } catch {
      /* OCR indisponible : pages signalées sans texte */
    }
  }
  const all = pages.join("\n");
  const kind = doc.kind === "autre" ? guessKind(`${doc.title}\n${all.slice(0, 3000)}`) : doc.kind;
  const patch: Partial<DocumentRef> = {
    pagesText: pages,
    pageCount,
    ocrPages,
    kind,
    language: doc.language ?? guessLanguage(all),
    revision: doc.revision ?? guessRevision(all),
    usefulPages: doc.usefulPages?.some((u) => !u.auto) ? doc.usefulPages : detectUsefulPages(pages),
  };
  await update<DocumentRef>("documents", doc.id, patch);
  await journal("classement", `Lu et indexé : ${doc.title}`, {
    entity: "documents",
    entityId: doc.id,
    detail: `${pageCount} page(s)${empty.length ? `, ${empty.length} sans texte${ocrPages ? ` (${ocrPages.length} lue(s) par OCR)` : ""}` : ""} — type : ${kind}${patch.language ? `, langue : ${patch.language}` : ""}${patch.revision ? `, révision : ${patch.revision}` : ""} — ${patch.usefulPages?.length ?? 0} page(s) utile(s) repérée(s).`,
  });
  await enqueue("doc_analyze", `analyze:${doc.id}`, { id: doc.id });
}

// ---------------------------------------------------------------------------
// Analyse et enrichissement
// ---------------------------------------------------------------------------

/** Statut d'une donnée extraite d'un document, selon la source et la vérification de la citation. */
export function extractionStatus(doc: Pick<DocumentRef, "source" | "matchLevel">, verified: boolean): DataStatus {
  if (!verified) return "a_confirmer";
  if (doc.source === "Site officiel du fabricant" && doc.matchLevel === "exact") return "officielle";
  return doc.matchLevel === "exact" ? "fiable" : "a_confirmer";
}

/** Analyse d'un document. `manual` : demandée par l'inspecteur (documents importés compris). */
export async function docAnalyze(docId: string, manual = false) {
  const doc = await db.documents.get(docId);
  if (!doc?.pagesText?.length || doc.deleted) return;
  const prefs = await readPrefs();
  // Automatiquement : seulement les documentations publiques trouvées en ligne, jamais un document importé.
  if (!manual && (!doc.autoFound || !prefs.autoAnalyzeDocs)) return;
  const { aiStatus, extractFromDocument } = await import("./ai");
  const st = aiStatus(prefs, "texte");
  if (!st.available) {
    if (manual) throw Object.assign(new Error(`Analyse indisponible : ${st.reason}`), { final: true });
    await journal("extraction", `Analyse non réalisée : ${doc.title}`, { entity: "documents", entityId: doc.id, result: "ignore", detail: `Assistant IA : ${st.reason} Le document reste lu et indexé (recherche plein texte).` });
    return;
  }
  const model = doc.modelId ? await db.models.get(doc.modelId) : undefined;
  const type = model?.typeId ? TYPE_BY_ID.get(model.typeId) : undefined;
  const components = (type?.components ?? []).map((id) => COMPONENT_BY_ID.get(id)).filter(Boolean).map((c) => ({ id: c!.id, label: c!.label }));
  // Pages utiles d'abord, puis les premières pages, dans la limite d'environ 60 000 caractères.
  const order = [...new Set([...(doc.usefulPages ?? []).map((u) => u.page), ...doc.pagesText.map((_, i) => i + 1)])];
  const pages: { page: number; text: string }[] = [];
  let size = 0;
  for (const n of order) {
    const text = doc.pagesText[n - 1];
    if (!text || text.length < 40) continue;
    if (size + text.length > 60_000) break;
    pages.push({ page: n, text });
    size += text.length;
  }
  if (!pages.length) return;
  const items = await extractFromDocument(prefs, { manufacturer: doc.manufacturer, model: doc.model, typeLabel: type?.label, components, pages });
  let kept = 0;
  let dropped = 0;
  const previous = alive(await db.extractions.where("documentId").equals(doc.id).toArray());
  const specs: SpecValue[] = [...(model?.specs ?? [])];
  for (const it of items) {
    const verified = quoteOnPage(doc.pagesText[it.page - 1], it.quote);
    if (!verified) {
      dropped++;
      continue; // citation introuvable à la page indiquée : écartée
    }
    if (previous.some((p) => p.page === it.page && key(p.quote) === key(it.quote))) continue;
    await create<Extraction>("extractions", {
      documentId: doc.id,
      modelId: doc.modelId,
      kind: it.kind,
      label: it.label.slice(0, 160),
      value: it.value || undefined,
      unit: it.unit || undefined,
      page: it.page,
      quote: it.quote.slice(0, 400),
      confidence: Math.max(0, Math.min(100, it.confidence)),
      status: "verifiee_texte",
      provider: st.provider,
    });
    kept++;
    const status = extractionStatus(doc, true);
    if (model && it.kind === "caracteristique" && it.value) {
      if (!specs.some((s) => key(s.label) === key(it.label) && key(s.value) === key(it.value)))
        specs.push({ key: key(it.label), label: it.label, value: it.value, unit: it.unit || undefined, source: doc.title, documentId: doc.id, page: it.page, quote: it.quote, status, at: nowIso() });
    }
    // Contrôles et critères du fabricant : ajoutés aux fiches de CE modèle, nature « constructeur », à confirmer.
    if (model && ["controle", "usure", "securite"].includes(it.kind) && it.component && COMPONENT_BY_ID.has(it.component) && doc.matchLevel === "exact") {
      await create<RefPointCustom>("refPoints", {
        modelId: model.id,
        typeId: model.typeId,
        componentId: it.component,
        label: it.label.slice(0, 160),
        method: it.kind === "usure" ? "mesure" : it.kind === "securite" ? "securite" : "visuel",
        nature: "constructeur",
        reference: `${doc.title}, p. ${it.page}`,
        documentId: doc.id,
        page: it.page,
        status: "a_confirmer",
      });
    }
  }
  if (model && specs.length !== model.specs.length) await update<EquipmentModel>("models", model.id, { specs });
  if (model) await fillEquipmentFromModel(model.id);
  await journal("extraction", `${doc.title} : ${kept} information(s) extraite(s)`, {
    entity: "documents",
    entityId: doc.id,
    result: kept ? "ok" : "a_confirmer",
    detail: `${st.provider} — ${dropped} proposition(s) écartée(s) faute de citation retrouvée à la page indiquée.`,
  });
}

const SPEC_TO_FIELD: [RegExp, IdFieldKey][] = [
  [/(charge|capacit|cmu|rated load|load capacity|traglast)/, "capacity"],
  [/(portee|outreach|reach|span)/, "span"],
  [/(hauteur de levage|lift(ing)? height|hauteur de travail|working height|platform height)/, "liftHeight"],
  [/(masse|poids|weight|gewicht)/, "mass"],
  [/(tension|voltage)/, "voltage"],
  [/(puissance|power)/, "power"],
];

/** Complète les caractéristiques VIDES des équipements de ce modèle (jamais d'écrasement), à confirmer. */
async function fillEquipmentFromModel(modelId: string) {
  const model = await db.models.get(modelId);
  if (!model) return;
  for (const eq of alive(await db.equipment.where("modelId").equals(modelId).toArray())) {
    if (eq.modelMatch !== "exact") continue;
    const fields = { ...eq.fields };
    const filled: string[] = [];
    for (const s of model.specs) {
      if (!s.documentId) continue;
      const label = s.label
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      const target = SPEC_TO_FIELD.find(([re]) => re.test(label))?.[1];
      if (!target || fields[target]?.value || fields[target]?.status === "indisponible") continue;
      fields[target] = { value: `${s.value}${s.unit ? ` ${s.unit}` : ""}`, source: "documentation", status: "a_confirmer", sourceRef: `doc:${s.documentId}#${s.page ?? 1}`, updatedAt: nowIso() };
      filled.push(ID_FIELDS[target]);
    }
    if (filled.length) {
      await update<Equipment>("equipment", eq.id, { fields }, { summary: `Complété depuis la documentation : ${filled.join(", ")} (à confirmer)` });
      await journal("enrichissement", `${eq.label} : ${filled.join(", ")} complété(s) depuis la documentation`, { entity: "equipment", entityId: eq.id, result: "a_confirmer" });
    }
  }
}

// ---------------------------------------------------------------------------
// Veille des versions
// ---------------------------------------------------------------------------

async function versionCheck(docId: string) {
  const doc = await db.documents.get(docId);
  if (!doc?.url || doc.deleted || doc.supersededBy) return;
  const { status, data } = await api<{ access?: DocumentRef["access"]; base64?: string; sha256?: string; size?: number; reason?: string }>("/api/docfetch", { url: doc.url });
  if (status !== 200) throw new Error(`Vérification impossible (${status}).`);
  if (data.access !== "enregistre" || !data.sha256) {
    await journal("version", `Vérification de version : ${doc.title} n'est plus accessible`, { entity: "documents", entityId: doc.id, url: doc.url, result: "a_confirmer", detail: data.reason });
    return;
  }
  if (data.sha256 === doc.sha256) {
    await update<DocumentRef>("documents", doc.id, { downloadedAt: nowIso() });
    return;
  }
  // Contenu différent à la même adresse : nouvelle version enregistrée, l'ancienne est conservée.
  const bin = Uint8Array.from(atob(data.base64!), (c) => c.charCodeAt(0));
  const next = await create<DocumentRef>("documents", {
    ...structuredCloneDoc(doc),
    file: new Blob([bin], { type: "application/pdf" }),
    sha256: data.sha256,
    size: data.size,
    downloadedAt: nowIso(),
    pagesText: undefined,
    usefulPages: undefined,
    revision: undefined,
    versionGroup: doc.versionGroup ?? doc.id,
    notes: `Nouvelle version détectée le ${new Date().toLocaleDateString("fr-FR")} (contenu modifié à la même adresse).`,
  });
  await update<DocumentRef>("documents", doc.id, { supersededBy: next.id }, { summary: `Nouvelle version disponible : ${doc.title}` });
  await journal("version", `Nouvelle version : ${doc.title}`, { entity: "documents", entityId: next.id, url: doc.url, detail: "L'ancienne version reste consultable." });
  await enqueue("doc_text", `text:${next.id}`, { id: next.id });
}

function structuredCloneDoc(d: DocumentRef): Omit<DocumentRef, "id" | "createdAt" | "updatedAt"> {
  const { id: _id, createdAt: _c, updatedAt: _u, file: _f, ...rest } = d;
  return rest;
}
