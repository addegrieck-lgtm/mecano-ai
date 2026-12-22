import type { ChecklistSection, RefPointCustom } from "@/db/types";
import { COMPONENT_GROUPS, type Condition, type EquipmentConfig, type RefComponent, type RefType } from "./model";
import { COMPONENT_BY_ID } from "./components";
import { OPTION_BY_ID } from "./catalog";

export type Presence = "present" | "uncertain" | "absent";

/** Valeur d'une option pour un équipement : imposée par le type, confirmée ou à confirmer. */
export function optionValue(type: RefType, config: EquipmentConfig | undefined, option: string): { value?: string; confirmed: boolean } {
  const fixed = type.fixed?.[option];
  if (fixed) return { value: fixed, confirmed: true };
  const c = config?.[option];
  return c ? { value: c.value, confirmed: c.status === "confirme" } : { confirmed: false };
}

/**
 * Présence d'un organe ou d'un point selon la configuration.
 * Un élément n'est écarté que si la configuration est CONFIRMÉE et l'exclut ;
 * toute incertitude le conserve, marqué « à confirmer ».
 */
export function presence(type: RefType, config: EquipmentConfig | undefined, conds?: Condition[]): Presence {
  if (!conds?.length) return "present";
  let uncertain = false;
  for (const c of conds) {
    const v = optionValue(type, config, c.option);
    const match = v.value !== undefined && c.in.includes(v.value);
    if (!v.confirmed) uncertain = true;
    else if (!match) return "absent";
  }
  return uncertain ? "uncertain" : "present";
}

export interface Composition {
  sections: ChecklistSection[];
  excluded: { id: string; label: string }[];
  uncertainCount: number;
}

/**
 * Compose la fiche de vérification d'un équipement : organes du type, filtrés par la configuration,
 * complétés par les points ajoutés par l'inspecteur. Aucun état n'est prérempli.
 */
export function composeChecklist(type: RefType, config: EquipmentConfig | undefined, custom: RefPointCustom[] = [], components: Map<string, RefComponent> = COMPONENT_BY_ID, modelId?: string): Composition {
  const sections: ChecklistSection[] = [];
  const excluded: Composition["excluded"] = [];
  let uncertainCount = 0;
  const ids = [...new Set(type.components)];
  for (const id of ids) {
    const comp = components.get(id);
    if (!comp) continue;
    const p = presence(type, config, comp.when);
    if (p === "absent") {
      excluded.push({ id: comp.id, label: comp.label });
      continue;
    }
    const points = comp.points
      .map((pt) => ({ pt, pr: presence(type, config, pt.when) }))
      .filter((x) => x.pr !== "absent")
      .map(({ pt, pr }) => ({
        id: `ref-${pt.id}`,
        refId: pt.id,
        label: pt.label,
        help: pt.description,
        method: pt.method,
        nature: pt.nature ?? "complementaire",
        anomalies: pt.anomalies,
        reference: pt.reference,
        uncertain: pr === "uncertain" || undefined,
      }));
    for (const c of custom.filter((c) => !c.deleted && c.componentId === comp.id && (!c.typeId || c.typeId === type.id) && (!c.modelId || c.modelId === modelId) && c.status !== "non_applicable"))
      points.push({ id: `perso-${c.id}`, refId: c.id, label: c.label, help: undefined, method: c.method, nature: c.nature, anomalies: c.anomalies, reference: c.reference, uncertain: c.status === "a_confirmer" || c.status === "probable" || undefined });
    if (!points.length) continue;
    if (p === "uncertain") uncertainCount++;
    sections.push({ id: `ref-${comp.id}`, title: comp.label, componentId: comp.id, group: comp.group, uncertain: p === "uncertain" || undefined, points });
  }
  const order = (g?: string) => COMPONENT_GROUPS.indexOf((g ?? "") as (typeof COMPONENT_GROUPS)[number]);
  sections.sort((a, b) => order(a.group) - order(b.group));
  return { sections, excluded, uncertainCount };
}

/** Options à renseigner pour un type (hors valeurs imposées), avec leur libellé. */
export function typeOptions(type: RefType) {
  return type.options.filter((o) => !type.fixed?.[o]).map((o) => OPTION_BY_ID.get(o)!).filter(Boolean);
}
