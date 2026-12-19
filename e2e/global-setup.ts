import path from "node:path";
import { execFileSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { chromium, type FullConfig } from "@playwright/test";

// .env.test isn't dotenv's default filename, so its path is passed
// explicitly. See AGENTS.md's "Test account" section for what this account
// is and how it's seeded.
loadEnv({ path: path.resolve(__dirname, "../.env.test") });

const AUTH_FILE = path.resolve(__dirname, ".auth/user.json");

// Logs in once via the real UI and saves the resulting session (Supabase
// persists it to localStorage, not cookies - see lib/supabase/client.ts) so
// every other spec file can reuse it via playwright.config.ts's
// use.storageState instead of re-running this flow per test.
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL as string;
  const email = process.env.TEST_USER_EMAIL;
  const password = process.env.TEST_USER_PASSWORD;
  if (!email || !password) {
    throw new Error("TEST_USER_EMAIL/TEST_USER_PASSWORD not set - check .env.test at the repo root.");
  }

  // Restores the seeded baseline before every run, regardless of whether the
  // last run's own self-cleaning steps completed - see reset-test-account.mjs's
  // header comment for why that can't always be trusted on its own. Run as a
  // subprocess (not imported directly): Playwright transpiles this file to
  // CommonJS, which can't import an ESM module that uses import.meta.
  execFileSync("node", [path.resolve(__dirname, "reset-test-account.mjs")], { stdio: "inherit" });

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${baseURL}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL(baseURL + "/");

  // The app saves the Watch List on-device after loading it (see
  // lib/state/watch-list-cache.ts) - whether that lands before the snapshot
  // below is a race. Clearing it keeps every spec starting from the same
  // state: no saved copy, unless a spec creates one itself. Waits for the
  // (debounced) save to actually happen first, so it can't land after the
  // clear and sneak into the snapshot anyway.
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith("tvtime:watch-list-cache:")), undefined, {
    timeout: 30_000,
  });
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("tvtime:watch-list-cache:")) localStorage.removeItem(key);
    }
  });

  await page.context().storageState({ path: AUTH_FILE });
  await browser.close();
}
