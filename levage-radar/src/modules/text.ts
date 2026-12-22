/**
 * Traitements de texte locaux (aucun service externe) : ponctuation de dictée et mise en forme
 * professionnelle. Ces transformations sont purement formelles : elles ne changent ni les mots
 * techniques, ni les valeurs, ni le sens du constat.
 */

const SPOKEN: [RegExp, string][] = [
  [/\s*\b(point à la ligne|à la ligne|nouvelle ligne)\b\s*/gi, ".\n"],
  [/\s*\b(point d'interrogation)\b\s*/gi, " ? "],
  [/\s*\b(point d'exclamation)\b\s*/gi, " ! "],
  [/\s*\b(points de suspension)\b\s*/gi, "… "],
  [/\s*\b(deux points)\b\s*/gi, " : "],
  [/\s*\b(point virgule)\b\s*/gi, " ; "],
  [/\s*\b(virgule)\b\s*/gi, ", "],
  [/\s*\b(ouvrez la parenthèse|ouvrir la parenthèse)\b\s*/gi, " ("],
  [/\s*\b(fermez la parenthèse|fermer la parenthèse)\b\s*/gi, ") "],
  [/\s*\b(point final|point)\b(?!\s*(de|d'|du|des|mort|haut|bas|fixe|chaud|dur)\b)\s*/gi, ". "],
];

/** Applique les commandes vocales de ponctuation et la typographie française. */
export function punctuateDictation(raw: string): string {
  let t = ` ${raw} `;
  for (const [re, rep] of SPOKEN) t = t.replace(re, rep);
  return typography(t);
}

/** Espaces, majuscules de début de phrase, ponctuation finale. */
export function typography(input: string): string {
  let t = input
    .replace(/[ \t]+/g, " ")
    .replace(/ +([,.…)])/g, "$1")
    .replace(/\( +/g, "(")
    .replace(/ *([;:!?]) */g, " $1 ")
    .replace(/([,.;:!?…])(?=[^\s\d\n),.])/g, "$1 ")
    .replace(/\.{2,}/g, ".")
    .replace(/ ?\n ?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  t = t.replace(/(^|[.!?…]\s+|\n)([a-zàâäéèêëîïôöûùüç])/g, (_, p, c: string) => p + c.toUpperCase());
  if (t && !/[.!?…:)]$/.test(t)) t += ".";
  return t.replace(/ +$/gm, "");
}

/** Hésitations orales supprimées (ne portent aucune information technique). */
const FILLERS = /\b(euh+|heu+|bah|ben|bon ben|du coup|en fait|voilà|genre|hein)\b[,]?\s*/gi;

const ABBREV: [RegExp, string][] = [
  [/\bpb\b/gi, "problème"],
  [/\bqq\b/gi, "quelques"],
];

/**
 * Formulation professionnelle locale : suppression des hésitations, développement des
 * abréviations courantes, typographie. Ne retire et n'ajoute aucun constat.
 */
export function professionalize(text: string): string {
  let t = text.replace(FILLERS, "");
  for (const [re, rep] of ABBREV) t = t.replace(re, rep);
  return typography(t);
}

/** Vérifie qu'une reformulation conserve tous les nombres et unités du texte d'origine. */
export function preservesFigures(original: string, rewritten: string): boolean {
  const figures = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(",", ".")).sort();
  const a = figures(original);
  const b = figures(rewritten);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
