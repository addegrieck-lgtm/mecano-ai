import { useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Sparkles, ShieldCheck, ClipboardCheck, Wand2, Check, Loader2 } from "lucide-react";
import { db } from "@/db/db";
import { Card, CardHeader, PageHeader, Badge } from "@/components/ui/surface";
import { Button, LinkButton } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/overlay";
import { FindingsList, useMissionFindings } from "@/components/domain/AntiOubli";
import { DictationButton } from "@/components/domain/Dictation";
import { professionalize, preservesFigures } from "@/modules/text";
import { aiStatus, reformulate } from "@/services/ai";
import { usePrefs } from "@/app/preferences";

/** Assistant : vérification anti-oubli des missions et aide à la rédaction, toujours sous validation. */
export default function AssistantPage() {
  const { prefs } = usePrefs();
  const toast = useToast();
  const missions = useLiveQuery(async () => (await db.missions.toArray()).filter((m) => !m.deleted && m.status !== "archivee" && (prefs.showDemo || !m.demo)).sort((a, b) => b.date.localeCompare(a.date)), [prefs.showDemo]);
  const companies = useLiveQuery(async () => new Map((await db.companies.toArray()).map((c) => [c.id, c.name])), []);
  const [missionId, setMissionId] = useState<string>("");
  const selected = missionId || missions?.find((m) => m.status === "en_cours")?.id || missions?.[0]?.id || "";
  const findings = useMissionFindings(selected || undefined);
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<{ text: string; by: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ai = aiStatus(prefs, "texte");

  return (
    <>
      <PageHeader title="Assistant intelligent" subtitle="Aide à la vérification et à la rédaction — vous gardez toujours la décision" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Vérification anti-oubli" icon={ClipboardCheck} />
          {missions?.length ? (
            <>
              <Select value={selected} onChange={(e) => setMissionId(e.target.value)} aria-label="Mission" className="mb-4">
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ref} · {companies?.get(m.companyId) ?? ""} · {m.date}
                  </option>
                ))}
              </Select>
              {findings && <FindingsList findings={findings} missionId={selected} />}
              <LinkButton to={`/missions/${selected}`} size="sm" className="mt-4">
                Ouvrir la mission
              </LinkButton>
            </>
          ) : (
            <p className="text-sm text-fg-3">Aucune mission à vérifier.</p>
          )}
        </Card>
        <Card>
          <CardHeader title="Mise en forme d'un texte" icon={Wand2} />
          <div className="grid gap-3">
            <Textarea value={text} onChange={(e) => (setText(e.target.value), setProposal(null))} rows={5} placeholder="Collez ou dictez une note de terrain…" aria-label="Texte" />
            <DictationButton onText={(t) => setText((c) => (c ? `${c} ${t}` : t))} />
            <div className="flex flex-wrap gap-2">
              <Button icon={Wand2} disabled={!text.trim()} onClick={() => setProposal({ text: professionalize(text), by: "Mise en forme locale" })}>
                Mettre en forme
              </Button>
              <Button
                icon={busy ? Loader2 : Sparkles}
                disabled={!text.trim() || !ai.available || busy}
                title={ai.available ? ai.provider : ai.reason}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setProposal({ text: await reformulate(prefs, text), by: ai.provider });
                  } catch (e) {
                    toast((e as Error).message, "error");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Reformuler (IA)
              </Button>
            </div>
            {!ai.available && <p className="text-xs text-fg-3">IA : {ai.reason}</p>}
            {proposal && (
              <div className="rounded-xl border border-accent/40 bg-accent/8 p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-accent-strong">{proposal.by}</span>
                  {preservesFigures(text, proposal.text) ? <Badge tone="ok">Valeurs chiffrées conservées</Badge> : <Badge tone="danger">Valeurs modifiées</Badge>}
                </div>
                <p className="text-sm whitespace-pre-wrap">{proposal.text}</p>
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={Check}
                    onClick={() => {
                      void navigator.clipboard?.writeText(proposal.text);
                      toast("Texte copié");
                    }}
                  >
                    Copier
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => (setText(proposal.text), setProposal(null))}>
                    Remplacer mon texte
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Confidentialité" icon={ShieldCheck} />
          <ul className="grid gap-2 text-sm text-fg-2">
            <li>· La lecture de plaque (OCR), la mise en forme locale, la recherche documentaire et l'anti-oubli fonctionnent sur l'appareil, sans envoi de données.</li>
            <li>
              · Moteur IA actuel : <strong className="text-fg">{prefs.aiProvider === "aucun" ? "aucun" : prefs.aiProvider === "ollama" ? `Ollama local (${prefs.ollamaUrl})` : `Claude (Anthropic) — service externe${prefs.aiExternalConsent ? ", envoi autorisé" : ", envoi non autorisé"}`}</strong>.
            </li>
            <li>· Aucune donnée n'est envoyée automatiquement : chaque reformulation ou analyse d'image est déclenchée par vous et sa proposition doit être validée.</li>
            <li>· Les analyses de photos sont des hypothèses d'anomalies visibles, jamais des diagnostics.</li>
          </ul>
          <Link to="/parametres#ia" className="inline-block mt-3 text-sm text-accent underline">
            Configurer l'assistant IA
          </Link>
        </Card>
      </div>
    </>
  );
}
