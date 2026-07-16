import { config as loadEnv } from "dotenv";
import path from "node:path";
loadEnv({ path: path.resolve(__dirname, "../.env.test") });

import { test, expect } from "@playwright/test";

// Runs unauthenticated - global.storageState in playwright.config.ts is
// overridden per-file here, since this is the one spec that needs to
// exercise the login form itself rather than reuse global-setup's session.
test.use({ storageState: { cookies: [], origins: [] } });

test("signs in with valid credentials and lands on the Watch List", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.TEST_USER_EMAIL!);
  await page.getByLabel("Password").fill(process.env.TEST_USER_PASSWORD!);
  await page.getByRole("button", { name: "Sign In" }).click();

  await page.waitForURL("/");
  await expect(page.getByRole("button", { name: "Watch List" })).toBeVisible();
});

test("shows an error for an invalid password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.TEST_USER_EMAIL!);
  await page.getByLabel("Password").fill("definitely-wrong-password");
  await page.getByRole("button", { name: "Sign In" }).click();

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
