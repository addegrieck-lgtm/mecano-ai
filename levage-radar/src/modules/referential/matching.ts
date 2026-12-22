import type { DocKind } from "@/db/types";

/** Normalisation pour comparaisons : minuscules, sans accents ni séparateurs. */
export const key = (s: string | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

export const words = (s: string | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export interface NamedEntity {
  id: string;
  name: string;
  aliases?: string[];
}

/** Fabricant correspondant à un texte lu (plaque, saisie). Score 1 = identique au nom ou à un alias. */
export function matchManufacturer<T extends NamedEntity>(text: string | undefined, list: T[]): { item: T; score: number }[] {
  const k = key(text);
  if (k.length < 2) return [];
  const out: { item: T; score: number }[] = [];
  for (const item of list) {
    const names = [item.name, ...(item.aliases ?? [])].map(key).filter(Boolean);
    let score = 0;
    for (const n of names) {
      if (n === k) score = Math.max(score, 1);
      else if (n.length >= 3 && (k.startsWith(n) || n.startsWith(k)) && Math.min(n.length, k.length) >= 3) score = Math.max(score, 0.8);
      else if (n.length >= 5 && distance(n, k) <= 1) score = Math.max(score, 0.7);
    }
    if (score) out.push({ item, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Modèle correspondant : « exact » si la référence normalisée est identique (ex. « 450 AJ » = « 450AJ »),
 * « probable » si l'une prolonge l'autre (variante, série), sinon rien.
 */
export function matchModel<T extends NamedEntity>(text: string | undefined, list: T[]): { item: T; level: "exact" | "probable" }[] {
  const k = key(text);
  if (k.length < 2) return [];
  const out: { item: T; level: "exact" | "probable" }[] = [];
  for (const item of list) {
    const names = [item.name, ...(item.aliases ?? [])].map(key).filter(Boolean);
    if (names.includes(k)) out.push({ item, level: "exact" });
    else if (names.some((n) => n.length >= 3 && k.length >= 3 && (n.startsWith(k) || k.startsWith(n)))) out.push({ item, level: "probable" });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "exact" ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Documents trouvés en ligne
// ---------------------------------------------------------------------------

const KIND_RULES: [DocKind, RegExp][] = [
  ["pieces", /\b(parts? (manual|catalog|book|list)|catalogue de pieces|pieces detachees|ersatzteil)/],
  ["manuel_service", /\b(service (manual|handbook)|repair manual|workshop manual|manuel (de )?(service|reparation|atelier)|wartungshandbuch|service and maintenance)/],
  ["manuel_operateur", /\b(operator'?s? (manual|handbook)|operation (and safety )?manual|operating instructions|owner'?s manual|manuel (de l'?)?(operateur|utilisateur)|betriebsanleitung|bedienungsanleitung)/],
  ["notice_utilisation", /\b(notice (d'?)?(utilisation|instructions?)|mode d'?emploi|instructions? (for use|d'utilisation)|user (manual|guide))/],
  ["notice_maintenance", /\b(maintenance (manual|instructions)|notice (de )?maintenance|entretien)/],
  ["abaque", /\b(load (chart|table)|capacity chart|tableau de charges|abaque|diagramme de charge|traglast)/],
  ["schema_hydraulique", /\bhydraulic (schematic|diagram)|schema hydraulique/],
  ["schema_electrique", /\b(electrical|wiring) (schematic|diagram)|schema electrique/],
  ["bulletin", /\b(service bulletin|safety bulletin|technical bulletin|bulletin technique|note de service|safety notice|recall)/],
  ["fiche_technique", /\b(spec(ification)?s?( sheet)?|data ?sheet|fiche technique|technical data|caracteristiques techniques|datenblatt)/],
  ["certificat", /\b(declaration (of|de) conformit|certificat|ce declaration)/],
  ["catalogue_commercial", /\b(brochure|catalogue|product range|gamme)/],
];

export function guessKind(text: string): DocKind {
  const t = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  for (const [k, re] of KIND_RULES) if (re.test(t)) return k;
  return "autre";
}

export function guessLanguage(text: string): string | undefined {
  const w = words(text.slice(0, 20000));
  if (w.length < 30) return undefined;
  const count = (list: string[]) => w.filter((x) => list.includes(x)).length;
  const scores: [string, number][] = [
    ["fr", count(["le", "la", "les", "des", "et", "est", "pour", "une", "avec", "dans"])],
    ["en", count(["the", "and", "of", "to", "is", "for", "with", "be", "this", "that"])],
    ["de", count(["der", "die", "und", "das", "ist", "mit", "fur", "nicht", "zu", "den"])],
    ["it", count(["il", "di", "che", "e", "per", "della", "con", "sono", "gli", "nel"])],
    ["es", count(["el", "los", "las", "y", "del", "para", "con", "por", "una", "que"])],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] >= 5 ? scores[0][0] : undefined;
}

export function guessRevision(text: string): string | undefined {
  const m = text.slice(0, 8000).match(/\b(?:rev(?:ision)?\.?|r[ée]vision|edition|[ée]dition|ausgabe|version)\s*[:.]?\s*([A-Z0-9][A-Z0-9.\-/]{0,14})/i);
  return m?.[1];
}

export interface DocContext {
  manufacturer: string;
  aliases?: string[];
  website?: string;
  model: string;
  modelAliases?: string[];
}

export interface ScoredResult {
  score: number;
  level: "exact" | "gamme" | "incertain" | "non_pertinent";
  official: boolean;
  reasons: string[];
  kind: DocKind;
}

const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

/** Domaine racine approximatif (ex. « csapps.jlg.com » → « jlg.com »). */
export const rootDomain = (h: string) => h.split(".").slice(-2).join(".");

/**
 * Évalue un résultat de recherche. « exact » exige la référence du modèle comme mot entier dans le
 * titre, l'adresse ou le résumé ET le fabricant (nom, alias ou site officiel). Sans cela, le document
 * n'est jamais rattaché à l'équipement.
 */
export function scoreResult(r: { title: string; url: string; description: string }, ctx: DocContext): ScoredResult {
  const reasons: string[] = [];
  const hay = ` ${words(`${r.title} ${decodeURIComponent(r.url)} ${r.description}`).join(" ")} `;
  const compact = key(`${r.title} ${decodeURIComponent(r.url)} ${r.description}`);
  const host = hostOf(r.url);
  const official = !!ctx.website && rootDomain(host) === rootDomain(hostOf(ctx.website));
  if (official) reasons.push(`site officiel (${host})`);
  const makerNames = [ctx.manufacturer, ...(ctx.aliases ?? [])].map((n) => words(n).join(" ")).filter((n) => n.length >= 2);
  const maker = official || makerNames.some((n) => hay.includes(` ${n} `));
  if (maker && !official) reasons.push("fabricant cité");
  const models = [ctx.model, ...(ctx.modelAliases ?? [])].filter((m) => key(m).length >= 2);
  let modelExact = false;
  let modelLoose = false;
  for (const m of models) {
    const w = words(m).join(" ");
    const k = key(m);
    // mot entier (pas « 45 » dans « 450AJ ») ; la forme compacte gère « 450 AJ » / « 450-AJ »
    // Mot(s) entier(s) : « 45 » ne correspond pas à « 450AJ ». Forme compacte admise pour les
    // références alphanumériques assez longues (« 450 AJ » = « 450-AJ » = « 450AJ »).
    const compactRef = k.length >= 4 && /[a-z]/.test(k) && /[0-9]/.test(k);
    const tokens = hay.trim().split(" ");
    const joinedMatch = compactRef && tokens.some((_, i) => [1, 2, 3].some((n) => tokens.slice(i, i + n).join("") === k));
    if (hay.includes(` ${w} `) || joinedMatch) modelExact = true;
    else if (k.length >= 3 && compact.includes(k.slice(0, Math.max(3, k.length - 2)))) modelLoose = true;
  }
  if (modelExact) reasons.push(`référence « ${ctx.model} » présente`);
  else if (modelLoose) reasons.push("référence proche (gamme ou variante)");
  const kind = guessKind(`${r.title} ${r.url} ${r.description}`);
  if (kind !== "autre") reasons.push(`type probable : ${kind}`);
  let score = (official ? 0.35 : 0) + (maker ? 0.2 : 0) + (modelExact ? 0.35 : modelLoose ? 0.12 : 0) + (kind !== "autre" && kind !== "catalogue_commercial" ? 0.1 : 0);
  score = Math.min(1, Math.round(score * 100) / 100);
  const level = maker && modelExact ? "exact" : maker && modelLoose ? "gamme" : maker ? "incertain" : "non_pertinent";
  return { score, level, official, reasons, kind };
}

// ---------------------------------------------------------------------------
// Lecture des documents
// ---------------------------------------------------------------------------

const USEFUL: [string, RegExp][] = [
  ["Caractéristiques techniques", /(caracteristiques techniques|technical (data|specifications)|specifications|technische daten)/],
  ["Tableau de charges", /(tableau de charges|load chart|capacity chart|abaque|traglasttabelle|rated capacity)/],
  ["Inspection / contrôles", /(inspection|controle(s)? (periodique|quotidien)|verification|pre-?start|daily check|annual inspection|prufung)/],
  ["Maintenance", /(maintenance|entretien|lubrification|lubrication|wartung)/],
  ["Dispositifs de sécurité", /(dispositifs? de securite|safety devices?|limit switch|fin de course|limiteur|overload|load sensing)/],
  ["Critères d'usure / remplacement", /(critere(s)? de (rebut|remplacement)|discard|wear limit|replace(ment)? criteria|usure maximale)/],
  ["Essais", /(essai(s)? (de charge|statique|dynamique)|load test|test(s)? de charge)/],
  ["Réglages", /(reglage|adjustment|calibration|etalonnage)/],
];

/** Repère les pages utiles d'un document (au plus 3 pages par rubrique). */
export function detectUsefulPages(pages: string[]): { page: number; label: string; auto: true }[] {
  const out: { page: number; label: string; auto: true }[] = [];
  for (const [label, re] of USEFUL) {
    let n = 0;
    pages.forEach((txt, i) => {
      if (n >= 3) return;
      const t = txt
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      if (re.test(t)) {
        out.push({ page: i + 1, label, auto: true });
        n++;
      }
    });
  }
  return out.sort((a, b) => a.page - b.page);
}

/** Vérifie qu'un passage cité figure réellement sur la page (espaces et casse ignorés). */
export function quoteOnPage(pageText: string | undefined, quote: string): boolean {
  if (!pageText || quote.trim().length < 8) return false;
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[\s\u00a0]+/g, " ")
      .replace(/[“”«»"']/g, "")
      .trim();
  return norm(pageText).includes(norm(quote));
}
