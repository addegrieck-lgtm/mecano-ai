import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/db";
import { setSetting } from "@/db/repo";

export interface Preferences {
  inspectorName: string;
  accent: string;
  textSize: "normal" | "grand";
  density: "confort" | "compact";
  sidebarCollapsed: boolean;
  defaultDuration: number;
  defaultNav: "waze" | "google" | "apple" | "ask";
  mapEnabled: boolean;
  reminderMinutes: number;
  notificationsEnabled: boolean;
  aiProvider: "aucun" | "ollama" | "anthropic";
  ollamaUrl: string;
  ollamaModel: string;
  ollamaVisionModel: string;
  anthropicKey: string;
  anthropicModel: string;
  /** Consentement explicite à l'envoi de données à un fournisseur externe. */
  aiExternalConsent: boolean;
  speechLang: string;
  showDemo: boolean;
  /** Mode terrain : grandes cibles tactiles et contraste renforcé (propre à cet appareil). */
  fieldMode: boolean;
  /** Présentation de la checklist : liste complète ou un point à la fois. */
  checklistView: "liste" | "point";
  /** Bibliothèque technique automatique : rapprochement, recherche, téléchargement, lecture. */
  autoLibrary: boolean;
  /** Analyse automatique (par l'assistant IA configuré) des documentations publiques trouvées en ligne. */
  autoAnalyzeDocs: boolean;
}

export const DEFAULT_PREFS: Preferences = {
  inspectorName: "",
  accent: "#E87932",
  textSize: "normal",
  density: "confort",
  sidebarCollapsed: false,
  defaultDuration: 120,
  defaultNav: "ask",
  mapEnabled: false,
  reminderMinutes: 30,
  notificationsEnabled: false,
  aiProvider: "aucun",
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.1",
  ollamaVisionModel: "llava",
  anthropicKey: "",
  anthropicModel: "claude-opus-5-6",
  aiExternalConsent: false,
  speechLang: "fr-FR",
  showDemo: true,
  fieldMode: false,
  checklistView: "liste",
  autoLibrary: true,
  autoAnalyzeDocs: true,
};

/** Lecture des préférences hors composant React (moteur d'automatisation). */
export async function readPrefs(): Promise<Preferences> {
  return { ...DEFAULT_PREFS, ...(((await db.settings.get("prefs"))?.value as Partial<Preferences>) ?? {}) };
}

const Ctx = createContext<{ prefs: Preferences; set: <K extends keyof Preferences>(k: K, v: Preferences[K]) => Promise<void> }>({
  prefs: DEFAULT_PREFS,
  set: async () => {},
});

export const usePrefs = () => useContext(Ctx);

function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `#${[c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const stored = useLiveQuery(() => db.settings.get("prefs"), []);
  const prefs: Preferences = { ...DEFAULT_PREFS, ...((stored?.value as Partial<Preferences>) ?? {}) };

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", prefs.accent);
    root.style.setProperty("--accent-strong", shade(prefs.accent, 18));
    const base = prefs.textSize === "grand" ? 17.5 : 16;
    root.style.setProperty("--base-size", `${prefs.fieldMode ? base + 2 : base}px`);
    root.dataset.density = prefs.density;
    root.dataset.field = prefs.fieldMode ? "1" : "0";
  }, [prefs.accent, prefs.textSize, prefs.density, prefs.fieldMode]);

  const set = async <K extends keyof Preferences>(k: K, v: Preferences[K]) => {
    const cur = ((await db.settings.get("prefs"))?.value as Partial<Preferences>) ?? {};
    await setSetting("prefs", { ...cur, [k]: v });
  };

  return <Ctx.Provider value={{ prefs, set }}>{children}</Ctx.Provider>;
}
