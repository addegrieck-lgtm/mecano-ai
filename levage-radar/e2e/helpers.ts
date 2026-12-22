import { expect, type Page } from "@playwright/test";
import { TEST_PIN } from "../playwright.config";

export async function unlock(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.getByText("Saisissez votre digicode")).toBeVisible();
  await page.keyboard.type(TEST_PIN);
  await expect(page.getByText("Saisissez votre digicode")).toBeHidden({ timeout: 20_000 });
}

/** Collecte les erreurs JavaScript de la page : un parcours doit se terminer sans erreur. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|tile\.openstreetmap|net::ERR/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768;
