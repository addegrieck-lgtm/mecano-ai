// Génère les fichiers .rbxmx à importer dans Roblox Studio
// (clic droit sur un service > « Insert from File... »).
// Conventions identiques à Rojo :
//   dossier            -> Folder
//   Nom.server.luau    -> Script
//   Nom.client.luau    -> LocalScript
//   Nom.luau           -> ModuleScript
// Usage : node marche-des-brumes/tools/build.mjs

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = [
  { src: "src/shared", name: "Shared", out: "build/Shared.rbxmx" },
  { src: "src/server", name: "Server", out: "build/Server.rbxmx" },
  { src: "src/client", name: "Client", out: "build/Client.rbxmx" },
];

let referent = 0;

const escapeXml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// "]]>" ne peut pas apparaître dans un bloc CDATA : on le coupe en deux blocs
const cdata = (s) => `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;

function item(className, name, source) {
  const props = [`<string name="Name">${escapeXml(name)}</string>`];
  if (source !== undefined) props.push(`<ProtectedString name="Source">${cdata(source)}</ProtectedString>`);
  return { open: `<Item class="${className}" referent="RBX${referent++}"><Properties>${props.join("")}</Properties>`, close: "</Item>" };
}

function buildDir(dir, name) {
  const { open, close } = item("Folder", name);
  const children = readdirSync(dir)
    .sort()
    .map((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) return buildDir(path, entry);
      const source = readFileSync(path, "utf8");
      let m;
      if ((m = entry.match(/^(.+)\.server\.luau$/))) return wrap(item("Script", m[1], source));
      if ((m = entry.match(/^(.+)\.client\.luau$/))) return wrap(item("LocalScript", m[1], source));
      if ((m = entry.match(/^(.+)\.luau$/))) return wrap(item("ModuleScript", m[1], source));
      return "";
    });
  return open + children.join("") + close;
}

const wrap = ({ open, close }) => open + close;

for (const target of TARGETS) {
  const body = buildDir(join(root, target.src), target.name);
  const xml = `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">${body}</roblox>\n`;
  const out = join(root, target.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, xml);
  console.log(`${target.out} généré`);
}
