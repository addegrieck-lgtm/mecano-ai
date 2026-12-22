import { test, expect } from "@playwright/test";
import { unlock, trackErrors } from "./helpers";

test("smoke : déverrouillage et tableau de bord", async ({ page }) => {
  const errors = trackErrors(page);
  await unlock(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: "test-results/smoke.png" });
  expect(errors).toEqual([]);
});
