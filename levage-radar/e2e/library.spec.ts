import { test, expect, type Page } from "@playwright/test";
import { unlock, trackErrors } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog");

async function companyAndMission(page: Page, name: string) {
  await page.goto("/entreprises");
  await page.getByRole("button", { name: "Nouvelle entreprise" }).first().click();
  await dialog(page).getByLabel("Raison sociale").fill(name);
  await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await newMission(page);
}
async function newMission(page: Page) {
  await page.getByRole("button", { name: "Nouvelle mission" }).first().click();
  await dialog(page).getByRole("button", { name: "Créer la mission" }).click();
  await expect(page).toHaveURL(/\/missions\/[^/]+$/);
}

test.describe("bibliothèque technique", () => {
  test("fiche adaptée au type, reprise par n° de série, recherche documentaire automatique et journal", async ({ page }, info) => {
    const sn = info.project.name === "mobile" ? "0458" : "0457";
    const errors = trackErrors(page);
    // Recherche Internet simulée (le serveur de test n'a pas de clé) : page officielle du bon modèle,
    // autre modèle de la marque, autre marque.
    await page.route("**/api/docsearch", (r) =>
      r.fulfill({
        json: {
          provider: "brave",
          results: [
            { title: "Verlinde EUROBLOC VT3 – documentation", url: "https://www.verlinde.com/produits/eurobloc-vt3", description: "Palan électrique à câble EUROBLOC VT3", isPdf: false, host: "www.verlinde.com", query: "q" },
            { title: "Verlinde EUROBLOC VT5 – documentation", url: "https://www.verlinde.com/produits/eurobloc-vt5", description: "", isPdf: false, host: "www.verlinde.com", query: "q" },
            { title: "Demag DR-Pro", url: "https://www.demagcranes.com/dr-pro", description: "", isPdf: false, host: "www.demagcranes.com", query: "q" },
          ],
        },
      }),
    );
    await unlock(page);
    await companyAndMission(page, "Société Biblio");

    await page.getByRole("button", { name: "Ajouter" }).first().click();
    await dialog(page).getByLabel("Type d'équipement").selectOption({ label: "Palan électrique à câble" });
    await dialog(page).getByLabel("Désignation").fill("Palan quai 1");
    await dialog(page).getByLabel("Fabricant").fill("Verlinde");
    await dialog(page).getByLabel("Modèle").fill("VT3");
    await dialog(page).getByLabel("N° de série").fill(`VT3-2020-${sn}`);
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("link", { name: /Palan quai 1/ }).first().click();

    // Fiche composée selon le type : câble présent, chaîne de levage écartée, radiocommande à confirmer.
    await expect(page.getByText(/Fiche adaptée — Palan électrique à câble/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Câble de levage/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Chaîne de levage/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Radiocommande.*À confirmer/ })).toBeVisible();
    await expect(page.getByText(/organes écartés.*Chaîne de levage/)).toBeVisible();

    // Identification : catalogue rapproché et documentation retenue automatiquement, sans confirmation.
    await page.getByRole("tab", { name: /Identification/ }).click();
    await expect(page.getByText("Type et configuration")).toBeVisible();
    await expect(page.getByText(/Modèle\s*VT3/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/1 document\(s\) trouvé\(s\) pour ce modèle/)).toBeVisible({ timeout: 20_000 });

    // Configuration confirmée : la radiocommande est retirée à la mise à jour de la fiche.
    await page.getByLabel("Commande", { exact: true }).selectOption({ label: "Boîte à boutons" });
    await page.getByRole("button", { name: "Adapter la fiche de cette mission" }).click();
    await expect(page.getByText(/Fiche mise à jour/)).toBeVisible();

    // Même n° de série sur une autre mission : la fiche permanente est proposée.
    await page.goto("/entreprises");
    await page.getByRole("link", { name: /Société Biblio/ }).first().click();
    await newMission(page);
    await page.getByRole("button", { name: "Ajouter" }).first().click();
    await dialog(page).getByLabel("N° de série").fill(`vt3 2020 ${sn}`);
    await expect(dialog(page).getByText("Équipement déjà connu avec ce n° de série")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Reprendre sa fiche" }).click();
    await expect(page.getByText(/Fiche adaptée — Palan électrique à câble/)).toBeVisible();

    // Bibliothèque : documents classés, journal, automatisation, couverture.
    await page.goto("/bibliotheque?onglet=documents");
    await expect(page.getByText("Verlinde EUROBLOC VT3 – documentation")).toBeVisible();
    await expect(page.getByText("Demag DR-Pro")).toHaveCount(0);

    // Ajout par lien, sans compte de recherche : traité automatiquement (ici, page protégée signalée).
    await page.route("**/api/docfetch", (r) => r.fulfill({ json: { access: "compte_requis", reason: "Accès refusé par le site (403) : document réservé ou protégé." } }));
    await page.getByLabel("Lien de la documentation").fill(`https://www.verlinde.com/docs/notice-vt3-${sn}.pdf`);
    await page.getByRole("button", { name: "Ajouter depuis un lien" }).click();
    await expect(page.getByText(`notice vt3 ${sn}.pdf`)).toBeVisible();
    await expect(page.getByText("Accès refusé par le site (403) : document réservé ou protégé.")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("tab", { name: /Journal/ }).click();
    await expect(page.getByText(/Documentation de Verlinde VT3 : 3 résultat\(s\), 1 retenu\(s\)/)).toBeVisible();
    await page.getByRole("tab", { name: /Automatisation/ }).click();
    await expect(page.getByText(/Recherche Internet : non configurée/)).toBeVisible();
    await page.getByRole("tab", { name: /Couverture/ }).click();
    await expect(page.getByText("Couverture du référentiel par famille")).toBeVisible();
    await page.getByRole("tab", { name: /Référentiel/ }).first().click();
    await page.getByLabel("Rechercher dans le référentiel").fill("ventouse");
    await expect(page.getByText("Ventouse de levage")).toBeVisible();
    await page.getByRole("tab", { name: /Fabricants/ }).click();
    await expect(page.getByText("JLG — manuels en ligne")).toBeVisible();
    await page.getByRole("tab", { name: /Réglementaire/ }).click();
    await expect(page.getByText(/Arrêté du 1er mars 2004/)).toBeVisible();
    expect(errors).toEqual([]);
  });
});
