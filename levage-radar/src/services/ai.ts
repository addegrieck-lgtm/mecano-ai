import type { Preferences } from "@/app/preferences";
import type { PhotoSuggestion } from "@/db/types";
import { preservesFigures } from "@/modules/text";
import { resizeImage } from "./photos";
import { toB64 } from "./crypto";

/**
 * Moteurs d'assistance facultatifs, interchangeables :
 * - « aucun » : fonctions locales sans IA (mise en forme, saisie manuelle) ;
 * - « ollama » : modèle exécuté sur un ordinateur de l'utilisateur (aucune donnée ne quitte son réseau) ;
 * - « anthropic » : service externe, utilisé uniquement avec la clé et le consentement explicite de l'utilisateur.
 * Rien n'est jamais envoyé automatiquement : chaque appel résulte d'une action de l'utilisateur.
 */

export type Capability = "texte" | "vision";

export function aiStatus(p: Preferences, cap: Capability): { available: boolean; reason: string; external: boolean; provider: string } {
  if (p.aiProvider === "aucun") return { available: false, reason: "aucun moteur IA configuré (Paramètres › Assistant IA).", external: false, provider: "aucun" };
  if (!navigator.onLine && p.aiProvider === "anthropic") return { available: false, reason: "nécessite une connexion Internet.", external: true, provider: "Claude (Anthropic)" };
  if (p.aiProvider === "ollama") {
    if (cap === "vision" && !p.ollamaVisionModel) return { available: false, reason: "aucun modèle de vision Ollama indiqué.", external: false, provider: "Ollama (local)" };
    return { available: true, reason: "", external: false, provider: `Ollama local (${cap === "vision" ? p.ollamaVisionModel : p.ollamaModel})` };
  }
  if (!p.anthropicKey) return { available: false, reason: "clé API Anthropic non renseignée.", external: true, provider: "Claude (Anthropic)" };
  if (!p.aiExternalConsent) return { available: false, reason: "envoi à un service externe non autorisé dans les paramètres.", external: true, provider: "Claude (Anthropic)" };
  return { available: true, reason: "", external: true, provider: `Claude (${p.anthropicModel})` };
}

const REWRITE_SYSTEM = `Tu reformules des observations d'inspection mécanique en français professionnel, sobre et factuel.
Règles impératives :
- Conserver exactement le sens technique, les éléments, localisations, valeurs, unités et nombres.
- Ne jamais ajouter de défaut, de cause, de risque, de conclusion, de conformité ou de recommandation qui ne figure pas dans le texte.
- Ne rien supprimer d'informatif. Corriger l'orthographe, la ponctuation et la syntaxe.
- Conserver tels quels les passages entre crochets.
Réponds uniquement par l'observation reformulée, sans commentaire.`;

const VISION_SYSTEM = `Tu assistes un inspecteur mécanique en signalant des anomalies POTENTIELLES visibles sur une photo (corrosion, déformation apparente, fissure visible, usure, fuite, dégradation, défaut apparent).
Ce ne sont que des hypothèses : jamais de diagnostic, de cause certaine ni de décision de conformité. Ne signale que ce qui est réellement visible ; si rien n'est visible, renvoie une liste vide.`;

async function anthropicClient(p: Preferences) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  return new Anthropic({ apiKey: p.anthropicKey, dangerouslyAllowBrowser: true });
}

async function ollamaChat(p: Preferences, model: string, system: string, user: string, images?: string[], json?: boolean): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${p.ollamaUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, stream: false, format: json ? "json" : undefined, messages: [{ role: "system", content: system }, { role: "user", content: user, images }] }),
    });
  } catch {
    throw new Error("Ollama injoignable : vérifiez qu'il est lancé et que OLLAMA_ORIGINS autorise cette application.");
  }
  if (!res.ok) throw new Error(`Ollama a répondu ${res.status}.`);
  const body = (await res.json()) as { message?: { content?: string } };
  return body.message?.content?.trim() ?? "";
}

/** Reformulation professionnelle. Refuse tout résultat qui modifierait les valeurs chiffrées. */
export async function reformulate(p: Preferences, text: string, context?: string): Promise<string> {
  const st = aiStatus(p, "texte");
  if (!st.available) throw new Error(`Reformulation IA indisponible : ${st.reason}`);
  const user = `${context ? `Contexte : ${context}\n` : ""}Observation : ${text}`;
  let out = "";
  if (p.aiProvider === "ollama") out = await ollamaChat(p, p.ollamaModel, REWRITE_SYSTEM, user);
  else {
    const client = await anthropicClient(p);
    const r = await client.beta.messages.create({
      model: p.anthropicModel,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: REWRITE_SYSTEM,
      messages: [{ role: "user", content: user }],
    } as Parameters<typeof client.beta.messages.create>[0]);
    if ("stop_reason" in r && r.stop_reason === "refusal") throw new Error("Le service a refusé de traiter cette demande.");
    out = ("content" in r ? r.content : [])
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
  }
  if (!out) throw new Error("Aucune proposition reçue.");
  if (!preservesFigures(text, out)) throw new Error("Proposition écartée : elle modifiait des valeurs chiffrées.");
  return out;
}

interface VisionResult {
  anomalies: { type: string; description: string; confiance: number }[];
}

/** Analyse visuelle : renvoie des hypothèses « proposées », à valider par l'inspecteur. */
export async function analyzePhoto(p: Preferences, blob: Blob): Promise<PhotoSuggestion[]> {
  const st = aiStatus(p, "vision");
  if (!st.available) throw new Error(`Analyse visuelle indisponible : ${st.reason}`);
  const small = await resizeImage(blob, 1568, 0.85);
  const b64 = toB64(await small.blob.arrayBuffer());
  const instruction = 'Liste les anomalies potentielles visibles. Réponds en JSON : {"anomalies":[{"type":"…","description":"…","confiance":0-100}]}';
  let parsed: VisionResult | null = null;
  if (p.aiProvider === "ollama") {
    const raw = await ollamaChat(p, p.ollamaVisionModel, VISION_SYSTEM, instruction, [b64], true);
    parsed = safeParse(raw);
  } else {
    const client = await anthropicClient(p);
    const r = await client.beta.messages.create({
      model: p.anthropicModel,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["anomalies"],
            properties: {
              anomalies: {
                type: "array",
                items: { type: "object", additionalProperties: false, required: ["type", "description", "confiance"], properties: { type: { type: "string" }, description: { type: "string" }, confiance: { type: "integer" } } },
              },
            },
          },
        },
      },
      system: VISION_SYSTEM,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } }, { type: "text", text: instruction }] }],
    } as Parameters<typeof client.beta.messages.create>[0]);
    const stop = "stop_reason" in r ? (r.stop_reason as string) : "";
    if (stop === "refusal") throw new Error("Le service a refusé d'analyser cette image.");
    if (stop === "schema_enforcement_failed") throw new Error("Réponse inexploitable, réessayez.");
    parsed = safeParse(("content" in r ? r.content : []).map((b) => (b.type === "text" ? b.text : "")).join(""));
  }
  if (!parsed) throw new Error("Réponse inexploitable, réessayez.");
  return parsed.anomalies.slice(0, 8).map((a) => ({
    label: String(a.type).slice(0, 60),
    detail: String(a.description).slice(0, 300),
    confidence: Math.max(0, Math.min(100, Math.round(Number(a.confiance) || 0))),
    status: "proposee" as const,
    provider: st.provider,
  }));
}

function safeParse(raw: string): VisionResult | null {
  try {
    const m = raw.match(/\{[\s\S]*\}/);
    const v = JSON.parse(m ? m[0] : raw) as VisionResult;
    return Array.isArray(v.anomalies) ? v : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Lecture des documentations constructeur
// ---------------------------------------------------------------------------

export interface DocExtractionItem {
  kind: "caracteristique" | "limite" | "securite" | "maintenance" | "controle" | "usure" | "essai" | "reglage" | "attention";
  label: string;
  value: string;
  unit: string;
  page: number;
  quote: string;
  confidence: number;
  component: string;
}

const DOC_SYSTEM = `Tu lis la documentation d'un fabricant de machines pour aider un inspecteur.
Tu extrais uniquement des informations écrites dans le texte fourni, chacune avec :
- la page exacte (numéro indiqué en tête de chaque page fournie) ;
- un passage cité MOT POUR MOT, copié depuis cette page (10 à 300 caractères), sans le traduire ni le reformuler.
Règles impératives : ne rien déduire, ne rien compléter, ne rien convertir. Si une valeur n'est pas écrite, ne l'extrais pas.
Ne formule aucune conclusion de conformité. Les libellés sont en français ; la citation reste dans la langue du document.`;

const DOC_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "label", "value", "unit", "page", "quote", "confidence", "component"],
        properties: {
          kind: { type: "string", enum: ["caracteristique", "limite", "securite", "maintenance", "controle", "usure", "essai", "reglage", "attention"] },
          label: { type: "string" },
          value: { type: "string" },
          unit: { type: "string" },
          page: { type: "integer" },
          quote: { type: "string" },
          confidence: { type: "integer" },
          component: { type: "string" },
        },
      },
    },
  },
} as const;

/**
 * Extraction structurée depuis le texte de pages d'une documentation publique.
 * Le résultat est ensuite vérifié localement : toute citation introuvable à la page indiquée est écartée.
 */
export async function extractFromDocument(
  p: Preferences,
  input: { manufacturer?: string; model?: string; typeLabel?: string; components: { id: string; label: string }[]; pages: { page: number; text: string }[] },
): Promise<DocExtractionItem[]> {
  const st = aiStatus(p, "texte");
  if (!st.available) throw new Error(`Analyse indisponible : ${st.reason}`);
  const corpus = input.pages.map((x) => `=== PAGE ${x.page} ===\n${x.text}`).join("\n\n");
  const user = `Équipement : ${input.manufacturer ?? "?"} ${input.model ?? ""}${input.typeLabel ? ` (${input.typeLabel})` : ""}.
Organes connus (champ "component" : identifiant de la liste, ou "" si aucun ne convient) :
${input.components.map((c) => `${c.id} = ${c.label}`).join("\n")}

Extrais : caractéristiques techniques (charge nominale, portée, hauteur, masse, vitesses, pression, énergie…), limites d'utilisation, dispositifs de sécurité, instructions de maintenance, contrôles recommandés par le fabricant (avec leur fréquence si écrite), critères d'usure ou de remplacement, conditions d'essai, instructions de réglage, points d'attention. 40 éléments au plus, les plus utiles à une vérification.
Réponds en JSON : {"items":[{"kind","label","value","unit","page","quote","confidence":0-100,"component"}]}

${corpus}`;
  let raw = "";
  if (p.aiProvider === "ollama") raw = await ollamaChat(p, p.ollamaModel, DOC_SYSTEM, user, undefined, true);
  else {
    const client = await anthropicClient(p);
    const r = await client.beta.messages.create({
      model: p.anthropicModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: DOC_SCHEMA } },
      system: DOC_SYSTEM,
      messages: [{ role: "user", content: user }],
    } as Parameters<typeof client.beta.messages.create>[0]);
    const stop = "stop_reason" in r ? (r.stop_reason as string) : "";
    if (stop === "refusal") throw new Error("Le service a refusé d'analyser ce document.");
    if (stop === "schema_enforcement_failed") throw Object.assign(new Error("Réponse inexploitable."), { retry: true });
    raw = ("content" in r ? r.content : []).map((b) => (b.type === "text" ? b.text : "")).join("");
  }
  try {
    const m = raw.match(/\{[\s\S]*\}/);
    const v = JSON.parse(m ? m[0] : raw) as { items?: DocExtractionItem[] };
    return Array.isArray(v.items) ? v.items.filter((x) => x && typeof x.quote === "string" && Number.isInteger(x.page)) : [];
  } catch {
    throw Object.assign(new Error("Réponse inexploitable."), { retry: true });
  }
}
