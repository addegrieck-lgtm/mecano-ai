import type { IdFieldKey } from "@/db/types";

export interface OcrLine {
  text: string;
  /** Confiance du moteur OCR pour la ligne, 0–100. */
  confidence: number;
}

export interface PlateCandidate {
  key: IdFieldKey;
  value: string;
  confidence: number;
  /** Ligne de la plaque dont la valeur provient. */
  line: string;
}

/**
 * Libellés usuels des plaques signalétiques (FR / EN / DE). Seules les valeurs placées
 * explicitement après un libellé reconnu sont extraites : rien n'est déduit ni complété.
 */
const LABELS: { key: IdFieldKey; re: RegExp }[] = [
  { key: "manufacturer", re: /\b(fabricant|constructeur|manufacturer|manufactured by|hersteller|made by)\b/i },
  { key: "brand", re: /\b(marque|brand|marke)\b/i },
  { key: "model", re: /\b(mod[eè]le|model|modell)\b/i },
  { key: "type", re: /\b(type|typ)\b/i },
  { key: "serial", re: /\b(n[°ºo]\.?\s*(de\s*)?s[ée]rie|serial(\s*n[°ºo.]*)?|s\/n|sn|fabr\.?\s*n[°ºr]|serien?-?nr\.?|n[°º]\s*fab(rication)?)\b/i },
  { key: "year", re: /\b(ann[ée]e(\s+de\s+(fabrication|construction))?|year(\s+of\s+(manufacture|construction))?|baujahr|date\s+de\s+fabrication|mfg\.?\s*date)\b/i },
  { key: "capacity", re: /\b(cmu|c\.m\.u\.?|wll|swll?|charge\s+(maxi(male)?|nominale|utile)|capacit[ée](\s+nominale)?|capacity|rated\s+(load|capacity)|tragf[äa]higkeit|q\s*max)\b/i },
  { key: "voltage", re: /\b(tension|voltage|spannung)\b/i },
  { key: "power", re: /\b(puissance|power|leistung)\b/i },
  { key: "speed", re: /\b(vitesse|speed|geschwindigkeit)\b/i },
  { key: "liftHeight", re: /\b(hauteur\s+de\s+(levage|travail|plate-?forme)|course\s+du\s+crochet|lift(ing)?\s+height|working\s+height|hubh[öo]he|arbeitsh[öo]he)\b/i },
  { key: "span", re: /\b(port[ée]e(\s+maxi(male)?)?|span|outreach|reach|spannweite|ausladung)\b/i },
  { key: "mass", re: /\b(masse(\s+(totale|[àa]\s+vide))?|poids(\s+(total|[àa]\s+vide))?|weight|unladen\s+mass|eigengewicht|gewicht)\b/i },
];

const SEP = /^[\s:=.\-–—/]+/;

function cleanValue(v: string) {
  return v.replace(SEP, "").replace(/\s{2,}/g, " ").trim();
}

/** Valeurs avec unité caractéristique, reconnues même sans libellé (tension, puissance, vitesse). */
const UNIT_PATTERNS: { key: IdFieldKey; re: RegExp }[] = [
  { key: "voltage", re: /\b\d{2,3}(?:\s*\/\s*\d{2,3})?\s*V\b(?:\s*[~-]?\s*\d{2}\s*Hz)?/ },
  { key: "power", re: /\b\d+(?:[.,]\d+)?\s*kW\b/i },
  { key: "speed", re: /\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*m\/min\b/i },
];

export function parsePlate(lines: OcrLine[]): PlateCandidate[] {
  const out = new Map<IdFieldKey, PlateCandidate>();
  const keep = (c: PlateCandidate) => {
    const prev = out.get(c.key);
    if (!prev || c.confidence > prev.confidence) out.set(c.key, c);
  };

  for (const { text, confidence } of lines) {
    const line = text.trim();
    if (!line) continue;
    for (const { key, re } of LABELS) {
      const m = line.match(re);
      if (!m || m.index === undefined) continue;
      let value = cleanValue(line.slice(m.index + m[0].length));
      // Plusieurs libellés sur une même ligne : on coupe au libellé suivant.
      for (const other of LABELS) {
        if (other.key === key) continue;
        const n = value.match(other.re);
        if (n && n.index !== undefined && n.index > 0) value = value.slice(0, n.index).trim();
      }
      value = value.replace(/[;,|]+$/, "").trim();
      if (value.length < 1 || value.length > 60) continue;
      if (key === "year") {
        const y = value.match(/\b(19[5-9]\d|20[0-9]\d)\b/);
        if (!y) continue;
        value = y[1];
      }
      if (key === "capacity" && !/\d/.test(value)) continue;
      keep({ key, value, confidence: Math.round(confidence), line });
    }
    for (const { key, re } of UNIT_PATTERNS) {
      if (out.has(key)) continue;
      const m = line.match(re);
      // Confiance réduite : valeur reconnue par son unité, sans libellé explicite.
      if (m) keep({ key, value: m[0].replace(/\s+/g, " ").trim(), confidence: Math.round(confidence * 0.8), line });
    }
  }
  return [...out.values()];
}
