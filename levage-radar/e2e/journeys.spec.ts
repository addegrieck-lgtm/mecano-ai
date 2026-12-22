import { test, expect, type Page } from "@playwright/test";
import { unlock, trackErrors } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog");

async function createCompanyWithSite(page: Page, name: string) {
  await page.goto("/entreprises");
  await page.getByRole("button", { name: "Nouvelle entreprise" }).first().click();
  await dialog(page).getByLabel("Raison sociale").fill(name);
  await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await page.getByRole("button", { name: "Ajouter" }).first().click();
  await dialog(page).getByLabel("Nom de l'établissement").fill("Usine Test");
  await dialog(page).getByLabel("Adresse", { exact: true }).fill("12 rue de l'Église");
  await dialog(page).getByLabel("Code postal").fill("75001");
  await dialog(page).getByLabel("Ville").fill("Paris");
  await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("12 rue de l'Église, 75001 Paris")).toBeVisible();
}

test.describe("parcours inspecteur", () => {
  test("digicode : code faux refusé, bon code accepté, verrouillage", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Saisissez votre digicode")).toBeVisible();
    await page.keyboard.type("000000");
    await expect(page.getByText(/Code incorrect/)).toBeVisible();
    await unlock(page);
    await page.goto("/parametres");
    await page.getByRole("button", { name: "Verrouiller maintenant" }).click();
    await expect(page.getByText("Saisissez votre digicode")).toBeVisible();
  });

  test("entreprise → établissement → mission → équipement → checklist → observation → anti-oubli", async ({ page }) => {
    const errors = trackErrors(page);
    await unlock(page);
    await createCompanyWithSite(page, "Société Essai");
    await page.getByRole("button", { name: "Nouvelle mission" }).first().click();
    await dialog(page).getByRole("button", { name: "Créer la mission" }).click();
    await expect(page).toHaveURL(/\/missions\//);
    await expect(page.getByText(/MI-\d{8}-\d{2}/).first()).toBeVisible();

    // Ajout d'un équipement : fiche individuelle avec checklist de la famille
    await page.getByRole("button", { name: "Ajouter" }).first().click();
    await dialog(page).getByLabel("Désignation").fill("Pont roulant hall A");
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("link", { name: /Pont roulant hall A/ }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pont roulant hall A");
    await expect(page.getByText(/0 \/ \d+ points renseignés/)).toBeVisible();

    // Un point conforme ; un point en anomalie ouvre directement la saisie (observation + photos)
    const radios = page.getByRole("radiogroup").first();
    await radios.getByRole("radio", { name: /Conforme/ }).click();
    await expect(radios.getByRole("radio", { name: /Conforme/ })).toHaveAttribute("aria-checked", "true");
    const second = page.getByRole("radiogroup").nth(1);
    await second.getByRole("radio", { name: /Anomalie/ }).click();
    await expect(dialog(page).getByText("Anomalie : observation et photos")).toBeVisible();
    await dialog(page).getByLabel("Observation").fill("usure du galet virgule à surveiller point");
    await dialog(page).getByRole("button", { name: "Mettre en forme" }).click();
    await expect(dialog(page).getByText(/Proposition/)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Utiliser" }).click();
    await dialog(page).getByRole("button", { name: "Valider l'observation" }).click();
    await expect(page.getByText(/2 \/ \d+ points renseignés/)).toBeVisible();

    // Onglet observations
    await page.getByRole("tab", { name: /Observations/ }).click();
    await expect(page.getByText(/^Usure du galet/)).toBeVisible();

    // Identification : saisie manuelle confirmée
    await page.getByRole("tab", { name: /Identification/ }).click();
    await page.getByRole("button", { name: /Non renseigné/ }).nth(4).click(); // n° de série
    await page.getByLabel("Valeur").fill("SN-TEST-01");
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByText("SN-TEST-01").first()).toBeVisible();

    // Retour mission : l'anti-oubli liste les points non renseignés
    await page.getByRole("link", { name: /MI-/ }).first().click();
    await expect(page.getByText(/point\(s\) à compléter/)).toBeVisible();
    await expect(page.getByText(/non renseigné/i).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("mode terrain et checklist point par point : avance automatique, annulation, anomalie", async ({ page }) => {
    const errors = trackErrors(page);
    await unlock(page);
    await createCompanyWithSite(page, "Société Terrain");
    await page.getByRole("button", { name: "Nouvelle mission" }).first().click();
    await dialog(page).getByRole("button", { name: "Créer la mission" }).click();
    await expect(page).toHaveURL(/\/missions\//);
    await page.getByRole("button", { name: "Ajouter" }).first().click();
    await dialog(page).getByLabel("Désignation").fill("Palan atelier");
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("link", { name: /Palan atelier/ }).first().click();

    // Mode terrain : interrupteur de l'en-tête, mémorisé
    await page.getByRole("button", { name: "Activer le mode terrain" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-field", "1");

    // Point par point : un choix fait passer au point suivant non renseigné
    await page.getByRole("button", { name: "Point par point" }).click();
    await expect(page.getByText(/^Point 1 \/ \d+$/)).toBeVisible();
    const group = page.getByRole("radiogroup");
    await group.getByRole("radio", { name: /Conforme/ }).click();
    await expect(page.getByText(/^Point 2 \/ \d+$/)).toBeVisible();
    await expect(page.getByText(/1 \/ \d+ points renseignés/)).toBeVisible();

    // Annulation immédiate : retour au point 1, de nouveau non renseigné
    await page.getByRole("button", { name: /Annuler « Conforme »/ }).click();
    await expect(page.getByText(/^Point 1 \/ \d+$/)).toBeVisible();
    await expect(page.getByText(/0 \/ \d+ points renseignés/)).toBeVisible();

    // Non applicable puis anomalie : la saisie d'anomalie s'ouvre
    await group.getByRole("radio", { name: /N\/A/ }).click();
    await expect(page.getByText(/^Point 2 \/ \d+$/)).toBeVisible();
    await page.getByRole("radiogroup").getByRole("radio", { name: /Anomalie/ }).click();
    await expect(dialog(page).getByText("Anomalie : observation et photos")).toBeVisible();
    await dialog(page).getByLabel("Observation").fill("Crochet déformé, linguet absent.");
    await dialog(page).getByRole("button", { name: "Valider l'observation" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText(/2 \/ \d+ points renseignés/)).toBeVisible();
    await expect(page.getByText("1 observation(s)")).toBeVisible();

    // Préférences conservées après rechargement
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-field", "1");
    await expect(page.getByText(/^Point \d+ \/ \d+$/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("planning : intervention, conflit, Y ALLER, arrivée, création et accès à la mission", async ({ page }) => {
    const errors = trackErrors(page);
    await unlock(page);
    await createCompanyWithSite(page, "Client Planning");
    await page.getByRole("button", { name: "Planifier" }).click();
    // Jour propre à ce test (le serveur de test partagé peut contenir d'autres interventions).
    const day = test.info().project.name === "mobile" ? "2031-03-12" : "2031-03-11";
    await dialog(page).getByLabel("Date").fill(day);
    await dialog(page).getByLabel("Début").fill("08:00");
    await expect(dialog(page).getByLabel("Adresse d'intervention")).toHaveValue("12 rue de l'Église, 75001 Paris");
    await dialog(page).getByRole("button", { name: "Planifier" }).click();
    await expect(page).toHaveURL(/\/planning\/intervention\//);

    // Y ALLER : liens officiels avec adresse encodée
    const encoded = encodeURIComponent("12 rue de l'Église, 75001 Paris");
    await page.getByRole("button", { name: /Y ALLER/ }).click();
    await expect(page.getByRole("menuitem", { name: /Waze/ })).toHaveAttribute("href", `https://waze.com/ul?q=${encoded}&navigate=yes`);
    await expect(page.getByRole("menuitem", { name: /Google Maps/ })).toHaveAttribute("href", new RegExp(encoded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "JE SUIS ARRIVÉ" }).click();
    await expect(page.getByText("Sur place").first()).toBeVisible();
    await page.getByRole("button", { name: "Démarrer l'inspection" }).click();
    await page.getByRole("button", { name: "CRÉER LA MISSION À PARTIR DE CETTE INTERVENTION" }).click();
    await expect(page).toHaveURL(/\/missions\//);
    await expect(page.getByText("Client Planning").first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("button", { name: "ACCÉDER À MA MISSION" })).toBeVisible();

    // Second rendez-vous en conflit : averti, jamais résolu silencieusement
    await page.goto("/planning?vue=liste");
    await page.getByRole("button", { name: "Nouvelle intervention" }).click();
    await dialog(page).getByLabel("Intitulé").fill("Autre visite");
    await dialog(page).getByLabel("Date").fill(day);
    await dialog(page).getByLabel("Début").fill("09:00");
    await expect(dialog(page).getByText(/Conflit horaire/)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Planifier" }).click();
    await expect(page.getByText("Conflit horaire").first()).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer malgré le conflit" }).click();
    await expect(page).toHaveURL(/\/planning\/intervention\//);
    expect(errors).toEqual([]);
  });

  test("essais : aucun calcul sans coefficient vérifié et sourcé", async ({ page }) => {
    await unlock(page);
    await createCompanyWithSite(page, "Client Essais");
    await page.getByRole("button", { name: "Nouvelle mission" }).first().click();
    await dialog(page).getByRole("button", { name: "Créer la mission" }).click();
    await page.getByRole("button", { name: "Ajouter" }).first().click();
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("link", { name: /Pont roulant/ }).first().click();
    await page.getByRole("tab", { name: /Essais/ }).click();
    await expect(page.getByText(/ne déduit pas qu'un essai est obligatoire/)).toBeVisible();
    await page.getByLabel("Type d'essai").selectOption("statique");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Calcul impossible")).toBeVisible();
    await expect(page.getByText(/Capacité nominale non renseignée|capacité/i).first()).toBeVisible();
    await expect(page.getByText(/coefficient/i).first()).toBeVisible();
  });

  test("démo, exports PDF / Excel / ZIP et sauvegarde", async ({ page }) => {
    const errors = trackErrors(page);
    await unlock(page);
    await page.goto("/parametres");
    // Le serveur de test est partagé : des données d'un autre test peuvent avoir été synchronisées.
    const purge = page.getByRole("button", { name: "Supprimer les données de démonstration" });
    const load = page.getByRole("button", { name: "Charger les données de démonstration" });
    await expect(purge.or(load)).toBeVisible();
    if (await purge.isVisible()) {
      await purge.click();
      await page.getByRole("button", { name: "Supprimer", exact: true }).click();
    }
    await load.click();
    await expect(page.getByText("Données de démonstration chargées")).toBeVisible();
    await page.goto("/");
    await expect(page.getByText("Atelier Fictif Durand (démo)").first()).toBeVisible();
    await expect(page.getByText("Démo").first()).toBeVisible();

    await page.goto("/exports");
    for (const name of ["PDF", "Excel (XLSX)", "Dossier ZIP", "Word (DOCX)"]) {
      const dl = page.waitForEvent("download");
      await page.getByRole("button", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).click();
      const file = await dl;
      expect(file.suggestedFilename()).toMatch(/\.(pdf|xlsx|zip|docx)$/);
      expect((await file.path()) && true).toBeTruthy();
    }
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Télécharger la sauvegarde" }).click();
    expect((await dl).suggestedFilename()).toMatch(/^sauvegarde_mechanical-inspector_.*\.zip$/);

    await page.goto("/parametres");
    await page.getByRole("button", { name: "Supprimer les données de démonstration" }).click();
    await page.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(page.getByRole("button", { name: "Charger les données de démonstration" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("toutes les pages s'affichent sans erreur", async ({ page }) => {
    const errors = trackErrors(page);
    await unlock(page);
    for (const path of ["/", "/planning", "/planning?vue=jour", "/planning?vue=mois", "/planning?vue=carte", "/planning/tournee", "/missions", "/entreprises", "/equipements", "/documentation", "/observations", "/assistant", "/historique", "/exports", "/parametres", "/personnalisation", "/bibliotheque", "/bibliotheque?onglet=coefficients", "/inexistant"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first(), `page ${path}`).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("synchronisation chiffrée : envoi au serveur sans donnée en clair", async ({ page }) => {
    const bodies: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/sync") && r.method() === "POST") bodies.push(r.postData() ?? "");
    });
    await unlock(page);
    await createCompanyWithSite(page, "Client Confidentiel");
    await page.goto("/parametres#synchronisation");
    await page.getByRole("button", { name: "Synchroniser maintenant" }).click();
    await expect(page.getByText("À jour")).toBeVisible();
    await expect.poll(() => bodies.some((b) => b.includes('"push":[{'))).toBe(true);
    for (const b of bodies) {
      expect(b).not.toContain("Client Confidentiel");
      expect(b).not.toContain("Église");
    }
    await expect(page.getByText(/0 modification\(s\) en attente/)).toBeVisible();
  });

});
