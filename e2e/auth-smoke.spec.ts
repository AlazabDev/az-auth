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

test("explicit signup and recovery are separate from login", async ({ page }) => {
  await page.route("**/*", async route => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:3000") return route.continue();
    return route.abort();
  });
  await page.goto("/auth/login");
  await page.locator('a[href="/signup/client"]').first().click();
  await expect(page).toHaveURL(/\/signup\/client$/);
  await expect(page.locator('a[href="/signup/company"]')).toBeVisible();
  await expect(page.locator('a[href="/signup/technician"]')).toBeVisible();
  await page.goto("/auth/reset-password");
  await expect(page.locator('button[type="submit"]')).toBeDisabled();
});
