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

test("guest support opens an isolated secure form without navigation or AI", async ({ page }) => {
  await page.route("**/*", route => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:3000") return route.continue();
    return route.abort();
  });
  await page.goto("/auth/login");
  await page.getByRole("button", {name:"Open AzAuth support"}).click();
  await page.getByRole("button", {name:/الدخول واستعادة الوصول|Sign in or recover access/}).click();
  await expect(page.locator("#support-target")).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await page.getByRole("button", {name:"SMS",exact:true}).click();
  await expect(page.locator("#support-target")).toHaveAttribute("type","tel");
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.locator("#support-target")).toHaveCount(0);
});

test("login language and verification cooldown remain usable without live services", async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).origin === "http://127.0.0.1:3000" ? route.continue() : route.abort());
  await page.goto("/auth/login");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/auth/verify?email=test%40example.invalid");
  await expect(page.getByRole("button", { name: /Resend Code/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Confirm", exact: true })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Enter Verification Code" })).toBeVisible();
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("unauthenticated account center cannot display personal data",async ({page})=>{
  await page.route("**/*",route=>new URL(route.request().url()).origin==="http://127.0.0.1:3000"?route.continue():route.abort());
  await page.goto("/profile/privacy");
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.locator("#email")).toBeVisible();
});
