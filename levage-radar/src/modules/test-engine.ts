import type { Coefficient, Equipment, Family, MissionType, TestCalculation, TestKind } from "@/db/types";

export interface CapacityValue {
  value: number;
  unit: string;
  raw: string;
}

/**
 * Lit une capacité nominale saisie (« 5 t », « 1 250 kg », « 2,5 T »).
 * Retourne `null` si la valeur n'est pas exploitable sans interprétation.
 */
export function parseCapacity(raw?: string): CapacityValue | null {
  if (!raw) return null;
  const m = raw
    .replace(/\u00a0/g, " ")
    .trim()
    .match(/^(\d{1,3}(?: \d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(kg|t|tonnes?|daN|kN)\b\.?$/i);
  if (!m) return null;
  // « 1.250 » : séparateur de milliers ou décimal ? Ambigu, donc refusé plutôt qu'interprété.
  if (/^\d{1,3}\.\d{3}$/.test(m[1])) return null;
  const num = Number(m[1].replace(/ /g, "").replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) return null;
  let unit = m[2].toLowerCase();
  if (unit.startsWith("tonne")) unit = "t";
  if (unit === "dan") unit = "daN";
  if (unit === "kn") unit = "kN";
  return { value: num, unit, raw };
}

export type CalcBlocker =
  | "capacite_absente"
  | "capacite_non_confirmee"
  | "capacite_illisible"
  | "coefficient_absent"
  | "coefficient_non_verifie"
  | "coefficient_sans_source";

export const BLOCKER_LABELS: Record<CalcBlocker, string> = {
  capacite_absente: "Capacité nominale non renseignée.",
  capacite_non_confirmee: "Capacité nominale non confirmée : confirmez-la dans l'identification.",
  capacite_illisible: "Capacité nominale non exploitable (indiquez une valeur et une unité : kg, t, daN, kN).",
  coefficient_absent: "Aucun coefficient documenté pour cet essai dans la bibliothèque technique.",
  coefficient_non_verifie: "Le coefficient sélectionné n'est pas marqué comme vérifié.",
  coefficient_sans_source: "Le coefficient sélectionné n'a pas de source.",
};

/** Coefficients de la bibliothèque correspondant à l'équipement, au type de mission et d'essai. */
export function candidateCoefficients(all: Coefficient[], family: Family, missionType: MissionType, kind: TestKind): Coefficient[] {
  return all.filter(
    (c) => !c.deleted && c.testKind === kind && (c.family === "toutes" || c.family === family) && (!c.missionType || c.missionType === missionType),
  );
}

/**
 * Calcule la charge de référence = capacité nominale × coefficient applicable.
 * Le calcul n'est possible que si la capacité est confirmée et le coefficient vérifié et sourcé :
 * aucun coefficient n'est jamais choisi ou supposé par l'application.
 */
export function computeReferenceLoad(
  equipment: Pick<Equipment, "fields">,
  coefficient: Coefficient | undefined,
): { ok: true; calc: TestCalculation } | { ok: false; blockers: CalcBlocker[] } {
  const blockers: CalcBlocker[] = [];
  const cap = equipment.fields.capacity;
  let parsed: CapacityValue | null = null;
  if (!cap || !cap.value.trim() || cap.status === "indisponible") blockers.push("capacite_absente");
  else {
    if (cap.status !== "confirme") blockers.push("capacite_non_confirmee");
    parsed = parseCapacity(cap.value);
    if (!parsed) blockers.push("capacite_illisible");
  }
  if (!coefficient) blockers.push("coefficient_absent");
  else {
    if (coefficient.status !== "verifie") blockers.push("coefficient_non_verifie");
    if (!coefficient.source?.trim()) blockers.push("coefficient_sans_source");
  }
  if (blockers.length || !parsed || !coefficient) return { ok: false, blockers };
  const result = Math.round(parsed.value * coefficient.value * 1000) / 1000;
  return {
    ok: true,
    calc: {
      capacity: parsed.value,
      capacityUnit: parsed.unit,
      coefficientId: coefficient.id,
      coefficient: coefficient.value,
      formula: `Charge de référence = Capacité nominale × Coefficient = ${fmt(parsed.value)} ${parsed.unit} × ${fmt(coefficient.value)}`,
      result,
      unit: parsed.unit,
      source: [coefficient.source, coefficient.reference].filter(Boolean).join(" — "),
      referenceDate: coefficient.referenceDate,
      validation: "a_confirmer",
      computedAt: new Date().toISOString(),
    },
  };
}

const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
export const formatNumber = fmt;
