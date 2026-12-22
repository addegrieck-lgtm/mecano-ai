import { useEffect, useRef, useState } from "react";
import { Mic, Square, WifiOff } from "lucide-react";
import { browserEngine, speechSupported, type SpeechEngine } from "@/services/speech";
import { punctuateDictation } from "@/modules/text";
import { usePrefs } from "@/app/preferences";
import { cx } from "@/lib/util";

/**
 * Bouton micro : appuyer, dicter, appuyer pour arrêter. Le texte transcrit (ponctuation vocale
 * appliquée) est transmis au formulaire, qui le présente pour validation manuelle.
 */
export function DictationButton({ onText, size = "lg" }: { onText: (text: string) => void; size?: "md" | "lg" }) {
  const { prefs } = usePrefs();
  const [active, setActive] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const engine = useRef<SpeechEngine | null>(null);
  const supported = speechSupported();
  const online = navigator.onLine;

  useEffect(() => () => engine.current?.stop(), []);

  const toggle = () => {
    if (active) {
      engine.current?.stop();
      return;
    }
    setError(null);
    const e = browserEngine(prefs.speechLang);
    if (!e) return;
    engine.current = e;
    let last = "";
    setActive(true);
    e.start(
      (finalText, int) => {
        last = finalText;
        setInterim(int || finalText.slice(-80));
      },
      (err) => {
        setActive(false);
        setInterim("");
        if (err) setError(err);
        if (last.trim()) onText(punctuateDictation(last));
      },
    );
  };

  if (!supported)
    return <p className="text-xs text-fg-3">Dictée non disponible sur ce navigateur (utilisez Chrome, Edge ou Safari, ou le micro du clavier du téléphone).</p>;

  return (
    <div className="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={active}
        aria-label={active ? "Arrêter la dictée" : "Dicter"}
        className={cx(
          "shrink-0 rounded-full flex items-center justify-center transition-colors",
          size === "lg" ? "size-14" : "size-10",
          active ? "bg-danger text-white animate-pulse" : "bg-card-2 border border-line text-fg hover:border-accent hover:text-accent",
        )}
      >
        {active ? <Square className="size-5" fill="currentColor" /> : <Mic className={size === "lg" ? "size-6" : "size-5"} />}
      </button>
      <div className="min-w-0 text-xs">
        {active ? (
          <span className="text-fg-2 line-clamp-2">{interim || "Parlez… (dites « virgule », « point », « à la ligne »)"}</span>
        ) : error ? (
          <span className="text-[#ff8b8b]">{error}</span>
        ) : (
          <span className="text-fg-3 flex items-center gap-1.5">
            {!online && <WifiOff className="size-3.5" />}
            {online ? "Dictée : peut nécessiter Internet selon le navigateur." : "Hors connexion : la dictée du navigateur peut être indisponible."}
          </span>
        )}
      </div>
    </div>
  );
}
