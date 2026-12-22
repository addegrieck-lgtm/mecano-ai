import { Compass } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/surface";
import { LinkButton } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page introuvable" />
      <EmptyState icon={Compass} title="Ce lien ne mène nulle part" action={<LinkButton to="/" variant="primary">Retour au tableau de bord</LinkButton>}>
      Le lien suivi ne correspond à aucune page, ou l'élément a été supprimé.
      </EmptyState>
    </>
  );
}
