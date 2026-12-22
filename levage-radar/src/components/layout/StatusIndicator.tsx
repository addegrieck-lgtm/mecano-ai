import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, CloudOff, RefreshCw, AlertCircle, Cloud, WifiOff } from "lucide-react";
import { onSaved } from "@/db/repo";
import { db } from "@/db/db";
import { getSyncState, onSyncState, syncNow, type SyncState } from "@/services/sync";
import { cx, formatTime } from "@/lib/util";

/** Indicateurs de sauvegarde locale et de synchronisation, toujours visibles dans l'en-tête. */
export function StatusIndicator() {
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [sync, setSync] = useState<SyncState>(getSyncState());
  const [online, setOnline] = useState(navigator.onLine);
  const pending = useLiveQuery(() => db.outbox.count(), [], 0);

  useEffect(() => {
    const offSaved = onSaved((at) => {
      setSavedAt(at);
      setFlash(true);
      setTimeout(() => setFlash(false), 1200);
    });
    const offSync = onSyncState(setSync);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      offSaved();
      offSync();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  let icon = <Cloud className="size-4" />;
  let text = "Synchronisé";
  let tone = "text-fg-2";
  if (!online) {
    icon = <WifiOff className="size-4" />;
    text = pending ? `Hors connexion · ${pending} en attente` : "Hors connexion";
    tone = "text-warn";
  } else if (sync.kind === "running") {
    icon = <RefreshCw className="size-4 animate-spin" />;
    text = "Synchronisation…";
  } else if (sync.kind === "error") {
    icon = <AlertCircle className="size-4" />;
    text = "Synchronisation en échec";
    tone = "text-danger";
  } else if (sync.kind === "unavailable") {
    icon = <CloudOff className="size-4" />;
    text = "Local uniquement";
  } else if (pending) {
    icon = <RefreshCw className="size-4" />;
    text = `${pending} à synchroniser`;
  }

  return (
    <div className="flex items-center gap-1">
      <span className={cx("hidden sm:flex items-center gap-1.5 text-xs px-2 transition-colors", flash ? "text-ok" : "text-fg-3")} aria-live="polite">
        <Check className="size-3.5" />
        {savedAt ? `Enregistré ${formatTime(savedAt)}` : "Enregistrement automatique"}
      </span>
      <Link
        to="/parametres#synchronisation"
        onClick={() => online && sync.kind !== "running" && void syncNow()}
        className={cx("flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs hover:bg-card transition-colors", tone)}
        title={sync.kind === "error" ? sync.message : sync.kind === "unavailable" ? sync.reason : text}
      >
        {icon}
        <span className="hidden lg:inline">{text}</span>
      </Link>
    </div>
  );
}
