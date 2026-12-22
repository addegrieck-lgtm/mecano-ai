import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sheet, useToast } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { CompanySitePicker, MissionTypeSelect } from "@/components/domain/pickers";
import type { MissionType } from "@/db/types";
import { createMission } from "@/services/actions";
import { usePrefs } from "@/app/preferences";
import { isoDate } from "@/lib/util";

export function NewMissionSheet({ open, onClose, companyId: initialCompany, siteId: initialSite }: { open: boolean; onClose: () => void; companyId?: string; siteId?: string }) {
  const { prefs } = usePrefs();
  const nav = useNavigate();
  const toast = useToast();
  const [companyId, setCompanyId] = useState<string | undefined>(initialCompany);
  const [siteId, setSiteId] = useState<string | undefined>(initialSite);
  const [date, setDate] = useState(isoDate());
  const [type, setType] = useState<MissionType>("VGP");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!companyId) return;
    setBusy(true);
    try {
      const m = await createMission({ companyId, siteId, date, type, inspector: prefs.inspectorName || undefined, notes: notes || undefined });
      toast(`Mission ${m.ref} créée`);
      onClose();
      nav(`/missions/${m.id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nouvelle mission"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={submit} disabled={!companyId || busy}>
            Créer la mission
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <CompanySitePicker
          required
          autoSelectSingleSite
          companyId={companyId}
          siteId={siteId}
          onChange={(c, s) => {
            setCompanyId(c);
            setSiteId(s);
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <MissionTypeSelect value={type} onChange={setType} />
        </div>
        <Textarea label="Notes" optional value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        <p className="text-xs text-fg-3">Les équipements s'ajoutent ensuite depuis la mission (création, catalogue ou photo de plaque).</p>
      </div>
    </Sheet>
  );
}
