import { useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Calculator, AlertTriangle, CheckCircle2, Plus, Info, Trash2 } from "lucide-react";
import { db } from "@/db/db";
import { create, remove, update } from "@/db/repo";
import { TEST_KINDS, TEST_STATUSES, MISSION_TYPES, type Equipment, type Inspection, type Mission, type TestKind, type TestRecord, type TestStatus } from "@/db/types";
import { Badge, Card, CardHeader } from "@/components/ui/surface";
import { Button, IconButton } from "@/components/ui/button";
import { AutoField, Select } from "@/components/ui/field";
import { useConfirm } from "@/components/ui/overlay";
import { PhotoGallery } from "@/components/domain/photos";
import { BLOCKER_LABELS, candidateCoefficients, computeReferenceLoad, formatNumber } from "@/modules/test-engine";
import { nowIso } from "@/lib/util";

/**
 * Essais : l'applicabilité est décidée par l'inspecteur. Le moteur ne calcule une charge que
 * si la capacité est confirmée et le coefficient vérifié et sourcé dans la Bibliothèque technique.
 * Une VGP n'implique jamais automatiquement un essai de charge.
 */
export function TestsTab({ inspection, equipment, mission }: { inspection: Inspection; equipment: Equipment; mission: Mission }) {
  const confirm = useConfirm();
  const tests = useLiveQuery(async () => (await db.tests.where("inspectionId").equals(inspection.id).toArray()).filter((t) => !t.deleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [inspection.id]);
  const coefficients = useLiveQuery(async () => (await db.coefficients.toArray()).filter((c) => !c.deleted), [], []);
  const [kind, setKind] = useState<TestKind>("fonctionnement");

  const add = () =>
    create<TestRecord>("tests", { missionId: mission.id, inspectionId: inspection.id, equipmentId: equipment.id, kind, status: "a_determiner" }, `${TEST_KINDS[kind]} ajouté`);

  return (
    <div className="grid gap-5">
      <div className="flex gap-2.5 rounded-xl border border-info/30 bg-info/8 p-3.5 text-sm text-fg-2">
        <Info className="size-4 mt-0.5 shrink-0 text-info" />
        <p>
          Mission {MISSION_TYPES[mission.type]} : l'application ne déduit pas qu'un essai est obligatoire. Déterminez l'applicabilité selon le référentiel, la notice et le contexte. Les coefficients se déclarent, avec leur source, dans la{" "}
          <Link to="/bibliotheque?onglet=coefficients" className="text-accent underline">
            Bibliothèque technique
          </Link>
          .
        </p>
      </div>

      {tests?.map((t) => (
        <TestCard key={t.id} test={t} equipment={equipment} mission={mission} coefficients={coefficients ?? []} onDelete={async () => (await confirm({ title: "Supprimer cet essai ?", confirmLabel: "Supprimer", danger: true })) && remove("tests", t.id, "Essai supprimé")} />
      ))}

      <Card>
        <CardHeader title="Ajouter un essai ou un contrôle" />
        <div className="flex flex-col sm:flex-row gap-2">
          <Select value={kind} onChange={(e) => setKind(e.target.value as TestKind)} aria-label="Type d'essai" className="sm:w-72">
            {Object.entries(TEST_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Button variant="primary" icon={Plus} onClick={add}>
            Ajouter
          </Button>
        </div>
      </Card>
    </div>
  );
}

function TestCard({ test, equipment, mission, coefficients, onDelete }: { test: TestRecord; equipment: Equipment; mission: Mission; coefficients: import("@/db/types").Coefficient[]; onDelete: () => void }) {
  const [coefId, setCoefId] = useState<string>(test.calculation?.coefficientId ?? "");
  const candidates = candidateCoefficients(coefficients, equipment.family, mission.type, test.kind);
  const coef = coefficients.find((c) => c.id === coefId);
  const isLoad = test.kind === "statique" || test.kind === "dynamique";
  const attempt = isLoad ? computeReferenceLoad(equipment, coef) : null;
  const set = (patch: Partial<TestRecord>, summary?: string) => update<TestRecord>("tests", test.id, patch, summary ? { summary } : undefined);
  const capChangedSinceCalc = test.calculation && attempt?.ok && (attempt.calc.result !== test.calculation.result || attempt.calc.coefficientId !== test.calculation.coefficientId);

  return (
    <Card>
      <CardHeader
        title={TEST_KINDS[test.kind]}
        actions={<IconButton icon={Trash2} size="sm" label="Supprimer l'essai" onClick={onDelete} />}
      />
      <div className="grid gap-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Select label="Applicabilité / statut" value={test.status} onChange={(e) => set({ status: e.target.value as TestStatus }, `Essai : ${TEST_STATUSES[e.target.value as TestStatus]}`)}>
            {Object.entries(TEST_STATUSES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <AutoField label="Justification" optional value={test.applicabilityNote} onSave={(v) => set({ applicabilityNote: v })} placeholder="Référentiel, notice, demande client…" />
        </div>

        {isLoad && test.status !== "non_applicable" && (
          <div className="rounded-xl border border-line p-4 grid gap-3">
            <p className="text-sm font-semibold flex items-center gap-2">
              <Calculator className="size-4 text-accent" /> Charge de référence
            </p>
            <Select label="Coefficient" value={coefId} onChange={(e) => setCoefId(e.target.value)}>
              <option value="">— Choisir un coefficient déclaré —</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} — × {formatNumber(c.value)} {c.status === "verifie" ? "" : "(à confirmer)"}
                </option>
              ))}
            </Select>
            {candidates.length === 0 && <p className="text-xs text-fg-3">Aucun coefficient déclaré pour cette famille et cet essai. Ajoutez-en un, avec sa source, dans la Bibliothèque technique.</p>}
            {attempt && !attempt.ok && (
              <div className="rounded-lg bg-warn/10 border border-warn/30 p-3">
                <p className="text-sm font-medium text-[#f0c264] flex items-center gap-2">
                  <AlertTriangle className="size-4" /> Calcul impossible
                </p>
                <ul className="mt-1.5 text-xs text-fg-2 list-disc pl-5 grid gap-0.5">
                  {attempt.blockers.map((b) => (
                    <li key={b}>{BLOCKER_LABELS[b]}</li>
                  ))}
                </ul>
              </div>
            )}
            {attempt?.ok && (
              <div className="rounded-lg bg-bg-2 p-3 grid gap-1.5">
                <p className="text-xs text-fg-2">{attempt.calc.formula}</p>
                <p className="text-xl font-semibold tabular">
                  = {formatNumber(attempt.calc.result)} {attempt.calc.unit}
                </p>
                <p className="text-xs text-fg-3">
                  Source : {attempt.calc.source}
                  {attempt.calc.referenceDate ? ` (${attempt.calc.referenceDate})` : ""}
                </p>
                <div className="flex flex-wrap gap-2 mt-2">
                  <Button size="sm" onClick={() => set({ calculation: attempt.calc }, `Charge calculée : ${formatNumber(attempt.calc.result)} ${attempt.calc.unit} (à confirmer)`)}>
                    Enregistrer le calcul
                  </Button>
                </div>
              </div>
            )}
            {test.calculation && (
              <div className="rounded-lg border border-line-soft p-3 grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm">
                    Charge calculée : <strong className="tabular">{formatNumber(test.calculation.result)} {test.calculation.unit}</strong>
                  </span>
                  {test.calculation.validation === "valide" ? <Badge tone="ok">Validée par l'inspecteur</Badge> : <Badge tone="warn">À confirmer</Badge>}
                </div>
                {capChangedSinceCalc && <p className="text-xs text-[#f0c264]">Les données ont changé depuis ce calcul : recalculez avant validation.</p>}
                {test.calculation.validation !== "valide" && (
                  <Button size="sm" variant="ok" icon={CheckCircle2} onClick={() => set({ calculation: { ...test.calculation!, validation: "valide" } }, "Charge de référence validée")}>
                    Je confirme cette charge
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {test.status === "realise" || test.status === "applicable" ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <AutoField label="Charge réellement appliquée" optional value={test.appliedLoad} onSave={(v) => set({ appliedLoad: v })} placeholder="Ex. : 1 250 kg" />
            <AutoField label="Conditions de réalisation" optional value={test.conditions} onSave={(v) => set({ conditions: v })} />
            <AutoField label="Résultat observé" optional multiline rows={2} className="sm:col-span-2" value={test.observedResult} onSave={(v) => set({ observedResult: v, performedAt: test.performedAt ?? nowIso() })} />
            <AutoField label="Commentaires" optional multiline rows={2} className="sm:col-span-2" value={test.comments} onSave={(v) => set({ comments: v })} />
          </div>
        ) : null}
        {test.status === "non_realise" && <AutoField label="Motif de non-réalisation" multiline rows={2} value={test.comments} onSave={(v) => set({ comments: v })} />}
        {(test.status === "realise" || test.status === "applicable") && (
          <div>
            <p className="text-xs font-medium text-fg-2 mb-2">Photos de l'essai</p>
            <PhotoGallery link={{ equipmentId: equipment.id, missionId: mission.id, inspectionId: test.inspectionId, pointId: `test:${test.id}` }} emptyText="Aucune photo." />
          </div>
        )}
      </div>
    </Card>
  );
}
