import { expect, test, type Page } from "@playwright/test";
import { E2E_BUYER } from "./global-setup";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await page.goto("login");
  await page.getByLabel("ইমেইল").fill(E2E_BUYER.email);
  await page.getByLabel("পাসওয়ার্ড", { exact: true }).fill(E2E_BUYER.password);
  await page.getByRole("button", { name: "লগইন করুন" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("plan");
});

const checkout = async (page: Page, plan: "basic" | "pro", outcome: string) => {
  await page.locator("form", { has: page.locator(`input[name=plan][value=${plan}]`) }).getByRole("button").click();
  await expect(page.getByRole("heading", { name: plan === "basic" ? "Pay 299.00" : "Pay 699.00" })).toBeVisible();
  await page.getByRole("link", { name: outcome, exact: true }).click();
};
const current = (page: Page) => page.getByTestId("current-plan");

test("canceling or paying the wrong amount starts no plan", async ({ page }) => {
  await expect(current(page)).toHaveText("ফ্রি");
  await checkout(page, "basic", "cancel");
  await expect(page.locator("[data-result=canceled]")).toBeVisible();
  await checkout(page, "basic", "pay-less");
  await expect(page.locator("[data-result=review]")).toBeVisible();
  await expect(page.locator("li[data-status=review]")).toHaveCount(1);
  await expect(current(page)).toHaveText("ফ্রি");
});

test("a payment confirmed later starts the plan when checked again", async ({ page }) => {
  await checkout(page, "basic", "pay-later");
  await expect(page.locator("[data-result=pending]")).toBeVisible();
  await expect(current(page)).toHaveText("ফ্রি");
  await expect(async () => {
    await page.getByRole("button", { name: "আবার দেখুন" }).click();
    await expect(page.locator("[data-result=paid]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(current(page)).toHaveText("বেসিক");
});

test("paying starts the plan at once, and returning twice changes nothing", async ({ page }) => {
  let back = "";
  page.on("request", (r) => {
    if (r.url().includes("/api/billing/return/")) back = r.url();
  });
  await checkout(page, "pro", "pay");
  await expect(page.locator("[data-result=paid]")).toBeVisible();
  await expect(current(page)).toHaveText("প্রো");
  await expect(page.getByText("১৫,০০,০০০ টোকেন বাকি")).toBeVisible();
  const paid = await page.locator("li[data-status=paid]").count();
  expect(back).toContain("transactionId=");
  await page.goto(back);
  await expect(page.locator("li[data-status=paid]")).toHaveCount(paid);
});

test("the payment addresses refuse strangers and made-up transactions", async ({ request }) => {
  const id = "00000000-0000-4000-8000-000000000000";
  expect((await request.post(`api/billing/notify/${id}`, { data: {} })).status()).toBe(400);
  expect((await request.post(`api/billing/notify/${id}`, { data: { transactionId: "FAKE123" } })).status()).toBe(503);
  const forged = await request.post("api/billing/checkout", { headers: { origin: "https://evil.example" }, form: { plan: "pro" }, maxRedirects: 0 });
  expect(forged.status()).not.toBe(200);
  expect(forged.headers().location ?? "").not.toContain("rupantorpay");
});
