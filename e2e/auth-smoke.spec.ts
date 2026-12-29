import { test, expect } from "@playwright/test";

test("login and settings are served by the independent portal", async ({ page }) => {
  // No requests to live authentication, voice or other external services.
  await page.route("**/*", async route => {
    const requested = new URL(route.request().url());
    if (requested.origin === "http://127.0.0.1:3000") return route.continue();
    return route.abort();
  });
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/auth/login");
  await expect(page.locator("#email")).toBeVisible();
  await page.goto("/auth/settings");
  await expect(page.locator('a[href="/admin/settings"]')).toBeVisible();
  await expect(page.locator('a[href*="lovable"]')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
