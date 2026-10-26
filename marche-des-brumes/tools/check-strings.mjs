// Vérifie que chaque id de Config a bien ses textes en français ET en anglais
// dans Strings.luau. Usage : node tools/check-strings.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = readFileSync(join(root, "src/shared/Config.luau"), "utf8");
const strings = readFileSync(join(root, "src/shared/Strings.luau"), "utf8");

// Récupère les clés de premier niveau d'une table « Config.<Nom> = { ... } »
function idsOf(table) {
  const start = config.indexOf(`Config.${table} = {`);
  if (start < 0) throw new Error(`Config.${table} introuvable`);
  const ids = [];
  let depth = 0;
  for (const line of config.slice(start).split("\n")) {
    if (depth === 1) {
      const m = line.match(/^\t(\w+) = /);
      if (m) ids.push(m[1]);
    }
    depth += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
    if (depth === 0) break;
  }
  return ids;
}

const expected = [
  ...idsOf("Rarities").map((id) => `Rarity.${id}`),
  ...idsOf("ResourceIslands").map((id) => `Island.${id}`),
  ...idsOf("Ingredients").map((id) => `Ingredient.${id}`),
  ...idsOf("Potions").flatMap((id) => [`Potion.${id}.Name`, `Potion.${id}.Desc`]),
  ...idsOf("GamePasses").map((id) => `GamePass.${id}`),
  ...idsOf("DevProducts").map((id) => `DevProduct.${id}`),
  ...idsOf("MysteryChests").filter((id) => id !== "OpenCooldown").map((id) => `Chest.${id}`),
];
// Les marchands sont imbriqués dans Config.Market
for (const m of config.matchAll(/^\t\t(\w+) = {\n\t\t\tPriceMultipliers/gm)) expected.push(`Merchant.${m[1]}`);

let missing = 0;
for (const lang of ["fr", "en"]) {
  const block = strings.split(`Strings.${lang} = {`)[1].split("\n}")[0];
  for (const key of expected) {
    if (!block.includes(`["${key}"]`)) {
      console.log(`Manquant (${lang}) : ${key}`);
      missing++;
    }
  }
}
console.log(missing === 0 ? `OK : ${expected.length} clés présentes en fr et en en` : `${missing} texte(s) manquant(s)`);
process.exit(missing === 0 ? 0 : 1);
