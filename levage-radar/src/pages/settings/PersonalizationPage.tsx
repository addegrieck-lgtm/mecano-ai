import { Palette, Type, Rows3, PanelLeft, HardHat, ListChecks } from "lucide-react";
import { Card, CardHeader, PageHeader, Segmented } from "@/components/ui/surface";
import { Toggle } from "@/components/ui/field";
import { usePrefs } from "@/app/preferences";
import { cx } from "@/lib/util";

const ACCENTS = [
  { v: "#E87932", n: "Orange (défaut)" },
  { v: "#3C8DDC", n: "Bleu" },
  { v: "#28A66A", n: "Vert" },
  { v: "#C9A227", n: "Jaune sécurité" },
  { v: "#A26BD9", n: "Violet" },
];

export default function PersonalizationPage() {
  const { prefs, set } = usePrefs();
  return (
    <>
      <PageHeader title="Personnalisation" subtitle="Affichage adapté au terrain" />
      <div className="grid gap-5 max-w-3xl">
        <Card>
          <CardHeader title="Mode terrain" icon={HardHat} subtitle="Propre à cet appareil · aussi accessible par le casque en haut de l'écran" />
          <Toggle checked={prefs.fieldMode} onChange={(v) => set("fieldMode", v)} label="Grandes cibles tactiles et contraste renforcé (gants, plein soleil)" />
        </Card>
        <Card>
          <CardHeader title="Présentation de la checklist" icon={ListChecks} />
          <Segmented
            value={prefs.checklistView}
            onChange={(v) => set("checklistView", v)}
            options={[
              { id: "liste", label: "Liste complète" },
              { id: "point", label: "Un point à la fois" },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Couleur d'accent" icon={Palette} />
          <div className="flex flex-wrap gap-3">
            {ACCENTS.map((a) => (
              <button key={a.v} onClick={() => set("accent", a.v)} className={cx("flex items-center gap-2 rounded-lg border px-3 h-11 text-sm", prefs.accent.toLowerCase() === a.v.toLowerCase() ? "border-fg" : "border-line hover:border-fg-3")} aria-pressed={prefs.accent.toLowerCase() === a.v.toLowerCase()}>
                <span className="size-4 rounded-full" style={{ background: a.v }} />
                {a.n}
              </button>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Taille du texte" icon={Type} />
          <Segmented
            value={prefs.textSize}
            onChange={(v) => set("textSize", v)}
            options={[
              { id: "normal", label: "Normale" },
              { id: "grand", label: "Grande (gants, plein soleil)" },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Densité" icon={Rows3} />
          <Segmented
            value={prefs.density}
            onChange={(v) => set("density", v)}
            options={[
              { id: "confort", label: "Confortable" },
              { id: "compact", label: "Compacte" },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Menu latéral" icon={PanelLeft} />
          <Toggle checked={prefs.sidebarCollapsed} onChange={(v) => set("sidebarCollapsed", v)} label="Menu réduit sur ordinateur" />
        </Card>
      </div>
    </>
  );
}
