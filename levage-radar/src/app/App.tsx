import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import { OverlayProvider } from "@/components/ui/overlay";
import { PreferencesProvider } from "./preferences";
import { LockScreen } from "./LockScreen";
import { ErrorBoundary } from "./ErrorBoundary";
import { isUnlockedThisSession } from "@/services/lock";
import { startAutoSync } from "@/services/sync";
import { bootstrap } from "@/services/bootstrap";

const Dashboard = lazy(() => import("@/pages/DashboardPage"));
const Planning = lazy(() => import("@/pages/planning/PlanningPage"));
const Intervention = lazy(() => import("@/pages/planning/InterventionPage"));
const Tour = lazy(() => import("@/pages/planning/TourPage"));
const Missions = lazy(() => import("@/pages/missions/MissionsPage"));
const Mission = lazy(() => import("@/pages/missions/MissionPage"));
const Inspection = lazy(() => import("@/pages/missions/InspectionPage"));
const Companies = lazy(() => import("@/pages/companies/CompaniesPage"));
const Company = lazy(() => import("@/pages/companies/CompanyPage"));
const EquipmentList = lazy(() => import("@/pages/equipment/EquipmentListPage"));
const Equipment = lazy(() => import("@/pages/equipment/EquipmentPage"));
const Documentation = lazy(() => import("@/pages/DocumentationPage"));
const Observations = lazy(() => import("@/pages/ObservationsPage"));
const Assistant = lazy(() => import("@/pages/AssistantPage"));
const History = lazy(() => import("@/pages/HistoryPage"));
const Exports = lazy(() => import("@/pages/ExportsPage"));
const Settings = lazy(() => import("@/pages/settings/SettingsPage"));
const Personalization = lazy(() => import("@/pages/settings/PersonalizationPage"));
const Library = lazy(() => import("@/pages/settings/LibraryPage"));
const NotFound = lazy(() => import("@/pages/NotFoundPage"));

function PageLoader() {
  return (
    <div className="flex justify-center py-24">
      <Loader2 className="size-6 animate-spin text-fg-3" />
    </div>
  );
}

export function App() {
  const [unlocked, setUnlocked] = useState(isUnlockedThisSession());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void bootstrap().finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (unlocked) {
      startAutoSync();
      void import("@/services/automation").then((m) => m.startAutomation());
    }
  }, [unlocked]);

  if (!ready) return <PageLoader />;
  if (!unlocked) return <LockScreen onUnlocked={() => setUnlocked(true)} />;

  return (
    <ErrorBoundary>
      <PreferencesProvider>
        <OverlayProvider>
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route element={<Layout onLock={() => setUnlocked(false)} />}>
                  <Route index element={<Dashboard />} />
                  <Route path="planning" element={<Planning />} />
                  <Route path="planning/tournee" element={<Tour />} />
                  <Route path="planning/intervention/:id" element={<Intervention />} />
                  <Route path="missions" element={<Missions />} />
                  <Route path="missions/:id" element={<Mission />} />
                  <Route path="missions/:id/fiche/:inspectionId" element={<Inspection />} />
                  <Route path="entreprises" element={<Companies />} />
                  <Route path="entreprises/:id" element={<Company />} />
                  <Route path="equipements" element={<EquipmentList />} />
                  <Route path="equipements/:id" element={<Equipment />} />
                  <Route path="documentation" element={<Documentation />} />
                  <Route path="observations" element={<Observations />} />
                  <Route path="assistant" element={<Assistant />} />
                  <Route path="historique" element={<History />} />
                  <Route path="exports" element={<Exports />} />
                  <Route path="parametres" element={<Settings />} />
                  <Route path="personnalisation" element={<Personalization />} />
                  <Route path="bibliotheque" element={<Library />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </OverlayProvider>
      </PreferencesProvider>
    </ErrorBoundary>
  );
}
