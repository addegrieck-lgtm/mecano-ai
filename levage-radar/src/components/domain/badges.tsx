import { Badge, type Tone } from "@/components/ui/surface";
import { DATA_STATUSES, NATURES, type DataStatus, type Nature } from "@/modules/referential/model";
import { APPOINTMENT_STATUSES, INSPECTION_STATUSES, MISSION_STATUSES, POINT_STATES, SEVERITIES, type AppointmentStatus, type FieldStatus, type InspectionStatus, type MissionStatus, type PointState, type Severity } from "@/db/types";
import { STATUS_TONE } from "@/modules/planning";

const MISSION_TONE: Record<MissionStatus, Tone> = { preparation: "info", en_cours: "accent", suspendue: "warn", terminee: "ok", archivee: "neutral" };
export const MissionStatusBadge = ({ status }: { status: MissionStatus }) => (
  <Badge tone={MISSION_TONE[status]} dot>
    {MISSION_STATUSES[status]}
  </Badge>
);

export const AppointmentStatusBadge = ({ status }: { status: AppointmentStatus }) => (
  <Badge tone={STATUS_TONE[status]} dot>
    {APPOINTMENT_STATUSES[status]}
  </Badge>
);

const INSP_TONE: Record<InspectionStatus, Tone> = { a_faire: "neutral", en_cours: "accent", terminee: "ok" };
export const InspectionStatusBadge = ({ status }: { status: InspectionStatus }) => <Badge tone={INSP_TONE[status]}>{INSPECTION_STATUSES[status]}</Badge>;

export const POINT_TONE: Record<PointState, Tone> = { conforme: "ok", anomalie: "danger", na: "neutral", a_controler: "warn" };
export const PointStateBadge = ({ state }: { state: PointState }) => <Badge tone={POINT_TONE[state]}>{POINT_STATES[state]}</Badge>;

const SEV_TONE: Record<Severity, Tone> = { info: "info", attention: "warn", anomalie: "danger" };
export const SeverityBadge = ({ severity }: { severity: Severity }) => <Badge tone={SEV_TONE[severity]}>{SEVERITIES[severity]}</Badge>;

const FIELD_LABEL: Record<FieldStatus, [string, Tone]> = { confirme: ["Confirmé", "ok"], a_confirmer: ["À confirmer", "warn"], indisponible: ["Indisponible", "neutral"] };
export const FieldStatusBadge = ({ status }: { status: FieldStatus }) => <Badge tone={FIELD_LABEL[status][1]}>{FIELD_LABEL[status][0]}</Badge>;

export const DemoBadge = () => (
  <Badge tone="info" className="uppercase tracking-wide text-[10px]">
    Fictif
  </Badge>
);

const DATA_TONE: Record<DataStatus, Tone> = { officielle: "ok", fiable: "ok", validee: "ok", saisie: "info", a_confirmer: "warn", probable: "warn", non_disponible: "neutral", non_applicable: "neutral" };
const DATA_SHORT: Record<DataStatus, string> = {
  officielle: "Source officielle",
  fiable: "Source fiable",
  a_confirmer: "À confirmer",
  probable: "Correspondance probable",
  non_disponible: "Non disponible",
  non_applicable: "Non applicable",
  saisie: "Saisie manuelle",
  validee: "Validée",
};
export const DataStatusBadge = ({ status }: { status: DataStatus }) => (
  <Badge tone={DATA_TONE[status]} className="cursor-help">
    <span title={DATA_STATUSES[status]}>{DATA_SHORT[status]}</span>
  </Badge>
);

const NATURE_TONE: Record<Nature, Tone> = { reglementaire: "accent", constructeur: "info", complementaire: "neutral" };
export const NatureBadge = ({ nature }: { nature: Nature }) => <Badge tone={NATURE_TONE[nature]}>{NATURES[nature]}</Badge>;
