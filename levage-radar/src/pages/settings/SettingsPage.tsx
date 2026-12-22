import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { User, Bell, Navigation, Map as MapIcon, Sparkles, RefreshCw, Lock, Database, Info, AlertTriangle, RotateCcw, HardDrive, Loader2 } from "lucide-react";
import { db } from "@/db/db";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Select, Toggle } from "@/components/ui/field";
import { useConfirm, useToast } from "@/components/ui/overlay";
import { usePrefs, type Preferences } from "@/app/preferences";
import { getSyncState, onSyncState, pendingCount, restoreConflict, syncNow, type SyncState } from "@/services/sync";
import { lockNow } from "@/services/lock";
import { hasDemo, loadDemo, purgeDemo } from "@/services/demo";
import { aiStatus } from "@/services/ai";
import { formatDateTime } from "@/lib/util";

export default function SettingsPage() {
  const { prefs, set } = usePrefs();
  const toast = useToast();
  const confirm = useConfirm();
  const [sync, setSync] = useState<SyncState>(getSyncState());
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useLiveQuery(() => pendingCount(), [], 0);
  const conflicts = useLiveQuery(() => db.conflicts.filter((c) => !c.resolved).reverse().sortBy("at"), [], []);
  const demo = useLiveQuery(() => hasDemo(), [], false);
  const health = useLiveQuery(async () => {
    try {
      const r = await fetch("/api/health", { cache: "no-store" });
      const b = (await r.json()) as { pinConfigured?: boolean; database?: string };
      return { pin: !!b.pinConfigured, db: b.database === "ok" };
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const off = onSyncState(setSync);
    return () => {
      off();
    };
  }, []);
  useEffect(() => {
    void (async () => {
      const est = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setStorage({ usage: est?.usage, quota: est?.quota, persisted });
    })();
  }, []);
  useEffect(() => {
    if (location.hash) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" }), 150);
  }, []);

  const p = <K extends keyof Preferences>(k: K) => (v: Preferences[K]) => void set(k, v);
  const mb = (n?: number) => (n === undefined ? "?" : `${(n / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`);
  const ai = aiStatus(prefs, "texte");

  return (
    <>
      <PageHeader title="Paramètres" />
      <div className="grid gap-5 max-w-3xl">
        <Card>
          <CardHeader title="Profil" icon={User} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Nom de l'inspecteur" value={prefs.inspectorName} onChange={(e) => set("inspectorName", e.target.value)} hint="repris dans les missions" />
            <Input label="Durée par défaut d'une intervention (min)" type="number" min={15} step={15} value={prefs.defaultDuration} onChange={(e) => set("defaultDuration", Math.max(15, Number(e.target.value) || 120))} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Rappels et notifications" icon={Bell} />
          <div className="grid gap-4">
            <Select label="Rappel avant une intervention" value={prefs.reminderMinutes} onChange={(e) => set("reminderMinutes", Number(e.target.value))}>
              {[15, 30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </Select>
            <Toggle
              checked={prefs.notificationsEnabled}
              onChange={async (v) => {
                if (v && "Notification" in window && Notification.permission !== "granted") {
                  const r = await Notification.requestPermission();
                  if (r !== "granted") return toast("Notifications refusées par le navigateur : les rappels s'afficheront dans l'application.", "info");
                }
                await set("notificationsEnabled", v);
              }}
              label="Notifications du système"
              description="Rappels, départ, retard, conflit. Fonctionnent lorsque l'application est ouverte ou en arrière-plan récent ; sinon, affichées à l'ouverture."
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Navigation" icon={Navigation} />
          <Select label="Bouton « Y ALLER »" value={prefs.defaultNav} onChange={(e) => set("defaultNav", e.target.value as Preferences["defaultNav"])}>
            <option value="ask">Demander à chaque fois</option>
            <option value="waze">Waze</option>
            <option value="google">Google Maps</option>
            <option value="apple">Plans (Apple)</option>
          </Select>
        </Card>

        <Card>
          <CardHeader title="Carte" icon={MapIcon} />
          <Toggle checked={prefs.mapEnabled} onChange={p("mapEnabled")} label="Activer la carte et la localisation des adresses" description="Fonds OpenStreetMap ; les adresses sont envoyées au service public Nominatim uniquement quand vous cliquez sur « Localiser »." />
        </Card>

        <Card>
          <div id="ia" className="scroll-mt-24" />
          <CardHeader title="Assistant IA" icon={Sparkles} subtitle={ai.available ? `Actif : ${ai.provider}` : `Inactif — ${ai.reason}`} />
          <div className="grid gap-4">
            <Select label="Moteur" value={prefs.aiProvider} onChange={(e) => set("aiProvider", e.target.value as Preferences["aiProvider"])}>
              <option value="aucun">Aucun (fonctions locales uniquement)</option>
              <option value="ollama">Ollama — modèle local sur votre réseau</option>
              <option value="anthropic">Claude (Anthropic) — service externe, votre clé</option>
            </Select>
            {prefs.aiProvider === "ollama" && (
              <div className="grid sm:grid-cols-3 gap-3">
                <Input label="Adresse Ollama" value={prefs.ollamaUrl} onChange={(e) => set("ollamaUrl", e.target.value)} />
                <Input label="Modèle texte" value={prefs.ollamaModel} onChange={(e) => set("ollamaModel", e.target.value)} />
                <Input label="Modèle vision" optional value={prefs.ollamaVisionModel} onChange={(e) => set("ollamaVisionModel", e.target.value)} />
              </div>
            )}
            {prefs.aiProvider === "anthropic" && (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Clé API" type="password" autoComplete="off" value={prefs.anthropicKey} onChange={(e) => set("anthropicKey", e.target.value.trim())} hint="stockée sur cet appareil uniquement, jamais synchronisée" />
                  <Input label="Modèle" value={prefs.anthropicModel} onChange={(e) => set("anthropicModel", e.target.value.trim())} />
                </div>
                <Toggle
                  checked={prefs.aiExternalConsent}
                  onChange={p("aiExternalConsent")}
                  label="J'autorise l'envoi au service externe des textes et photos que je soumets explicitement"
                  description="Sans cette autorisation, aucune donnée n'est transmise. Vérifiez que cet usage est compatible avec les règles de confidentialité de vos clients."
                />
              </>
            )}
          </div>
        </Card>

        <Card>
          <div id="synchronisation" className="scroll-mt-24" />
          <CardHeader title="Synchronisation" icon={RefreshCw} subtitle="Chiffrée de bout en bout entre vos appareils" />
          <div className="grid gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-fg-2">État :</span>
              {sync.kind === "idle" && <Badge tone="ok">À jour</Badge>}
              {sync.kind === "running" && <Badge tone="info">En cours…</Badge>}
              {sync.kind === "offline" && <Badge tone="warn">Hors connexion</Badge>}
              {sync.kind === "error" && <Badge tone="danger">Erreur</Badge>}
              {sync.kind === "unavailable" && <Badge tone="neutral">Indisponible</Badge>}
              <span className="text-fg-3">
                {"lastAt" in sync && sync.lastAt ? `dernière synchronisation ${formatDateTime(sync.lastAt)}` : ""}
                {sync.kind === "error" ? sync.message : ""}
                {sync.kind === "unavailable" ? sync.reason : ""}
              </span>
            </div>
            <p className="text-fg-2">
              {pending} modification(s) en attente d'envoi.
              {health && !health.db && " Base de données du serveur non configurée : les données restent sur cet appareil."}
            </p>
            <div>
              <Button size="sm" icon={sync.kind === "running" ? Loader2 : RefreshCw} onClick={() => void syncNow()} disabled={sync.kind === "running"}>
                Synchroniser maintenant
              </Button>
            </div>
            {conflicts && conflicts.length > 0 && (
              <div className="rounded-lg border border-warn/40 bg-warn/8 p-3 mt-2">
                <p className="font-medium text-[#f0c264] flex items-center gap-2 mb-2">
                  <AlertTriangle className="size-4" /> Conflits ({conflicts.length})
                </p>
                <p className="text-xs text-fg-2 mb-2">Un élément modifié ici l'a aussi été sur un autre appareil ; la version la plus récente a été conservée. Vous pouvez rétablir la version de cet appareil.</p>
                <ul className="grid gap-1.5">
                  {conflicts.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 text-xs">
                      <span className="flex-1">
                        {c.table} · {formatDateTime(c.at)}
                      </span>
                      <Button size="sm" icon={RotateCcw} onClick={() => restoreConflict(c.id).then(() => toast("Version locale rétablie"))}>
                        Rétablir ma version
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => db.conflicts.update(c.id, { resolved: true })}>
                        Ignorer
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Sécurité" icon={Lock} />
          <div className="grid gap-3 text-sm text-fg-2">
            <p>L'accès est protégé par un code à 6 chiffres vérifié par le serveur (5 essais par quart d'heure), puis mémorisé sur cet appareil sous forme dérivée pour l'usage hors connexion. Le code est redemandé à chaque ouverture.</p>
            <p className="text-xs text-fg-3">
              Le code se définit dans la variable d'environnement <code className="text-fg-2">APP_PIN</code> du projet Vercel ; il n'est écrit nulle part dans le code source.
              {health && !health.pin && " — Variable non détectée sur le serveur."}
            </p>
            <div>
              <Button icon={Lock} onClick={lockNow}>
                Verrouiller maintenant
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Données" icon={Database} />
          <div className="grid gap-4">
            <Toggle checked={prefs.showDemo} onChange={p("showDemo")} label="Afficher les données de démonstration" description="Données fictives, signalées par le badge « Démo »." />
            <div className="flex flex-wrap gap-2">
              {!demo || busy === "demo" ? (
                <Button
                  disabled={!!busy}
                  icon={busy === "demo" ? Loader2 : Database}
                  onClick={async () => {
                    setBusy("demo");
                    await loadDemo();
                    await set("showDemo", true);
                    setBusy(null);
                    toast("Données de démonstration chargées");
                  }}
                >
                  Charger les données de démonstration
                </Button>
              ) : (
                <Button
                  variant="danger"
                  disabled={!!busy}
                  onClick={async () => {
                    if (!(await confirm({ title: "Supprimer les données de démonstration ?", message: "Seuls les éléments marqués « Démo » sont supprimés.", confirmLabel: "Supprimer", danger: true }))) return;
                    setBusy("purge");
                    await purgeDemo();
                    setBusy(null);
                    toast("Données de démonstration supprimées");
                  }}
                >
                  Supprimer les données de démonstration
                </Button>
              )}
            </div>
            <p className="flex items-center gap-2 text-xs text-fg-3">
              <HardDrive className="size-3.5" /> Stockage local : {mb(storage.usage)} utilisés sur {mb(storage.quota)} · {storage.persisted ? "stockage persistant accordé" : "stockage non persistant (le navigateur peut libérer l'espace si l'appareil manque de place — synchronisez ou sauvegardez régulièrement)"}
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="À propos" icon={Info} />
          <p className="text-sm text-fg-2">MECHANICAL INSPECTOR — outil personnel d'aide à l'inspection mécanique. Application indépendante, non affiliée à Bureau Veritas ni à aucun organisme de contrôle. Les documents générés sont des documents de travail et ne constituent pas des rapports officiels.</p>
        </Card>
      </div>
    </>
  );
}
