import { expect, test } from "@playwright/test";
import { E2E_USER } from "./global-setup";

const GRAPH = process.env.META_GRAPH_BASE_URL ?? "http://127.0.0.1:4010";

test.describe.configure({ mode: "serial" });

test("login shows the registered notice and prefills the email", async ({ page }) => {
  await page.goto(`login?email=${encodeURIComponent(E2E_USER.email)}&registered=1`);
  await expect(page.getByText("অ্যাকাউন্ট তৈরি হয়েছে! লগইন করে শুরু করুন।")).toBeVisible();
  await expect(page.getByLabel("ইমেইল")).toHaveValue(E2E_USER.email);
  await expect(page.getByRole("link", { name: "ফ্রি অ্যাকাউন্ট খুলুন" })).toHaveAttribute("href", "https://rupantorsoft.com/saas/postpilot/signup");
});

test("wrong password shows a Bangla error", async ({ page }) => {
  await page.goto("login");
  await page.getByLabel("ইমেইল").fill(E2E_USER.email);
  await page.getByLabel("পাসওয়ার্ড", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "লগইন করুন" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "ইমেইল বা পাসওয়ার্ড সঠিক নয়" })).toBeVisible();
});

test("callback shows a friendly error for #error fragments", async ({ page }) => {
  await page.goto("auth/callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  await expect(page.getByRole("alert").filter({ hasText: "মেয়াদ শেষ" })).toBeVisible();
  await expect(page.getByRole("link", { name: "লগইন পেজে ফিরে যান" })).toBeVisible();
  expect(page.url()).not.toContain("#error");
});

test("protected pages redirect to login", async ({ page }) => {
  await page.goto("dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("login → onboarding → connect Page → compose → schedule → cron publishes → status updates", async ({ page, request }) => {
  await request.get(`${GRAPH}/__reset`);

  // Login
  await page.goto("login");
  await page.getByLabel("ইমেইল").fill(E2E_USER.email);
  await page.getByLabel("পাসওয়ার্ড", { exact: true }).fill(E2E_USER.password);
  await page.getByRole("button", { name: "লগইন করুন" }).click();

  // New user without a Page → onboarding
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole("heading", { name: /স্বাগতম, E2E Seller/ })).toBeVisible();
  await page.getByRole("link", { name: "চলুন শুরু করি" }).click();

  // Connect via (mocked) Facebook Login
  await page.getByRole("link", { name: "Facebook পেজ কানেক্ট করুন" }).click();
  await expect(page).toHaveURL(/\/pages\/select/);
  await page.getByLabel(/Dhaka Fashion House/).check();
  await page.getByRole("button", { name: "বেছে নেওয়া পেজ কানেক্ট করুন" }).click();
  await expect(page).toHaveURL(/\/onboarding\?connected=1/);
  await expect(page.getByText("Facebook পেজ কানেক্ট হয়েছে!")).toBeVisible();

  // Compose and schedule for "now"
  const caption = `ঈদ অফার! সব পণ্যে ২০% ছাড় — ${Date.now()}`;
  await page.goto("compose");
  await page.getByLabel(/প্রথম কমেন্ট দিন/).check();
  await page.getByLabel("প্রথম কমেন্ট", { exact: true }).fill("অর্ডার করতে ইনবক্স করুন");
  await page.getByLabel(/এখনই পাবলিশ করুন/).check();
  // A validation error must not undo what was already chosen.
  await page.getByRole("button", { name: "এখনই পাবলিশ করুন" }).click();
  await expect(page.getByText("ক্যাপশন লিখুন অথবা একটি ছবি যোগ করুন।")).toBeVisible();
  await expect(page.getByLabel(/এখনই পাবলিশ করুন/)).toBeChecked();
  await expect(page.getByLabel(/প্রথম কমেন্ট দিন/)).toBeChecked();
  await page.getByLabel("ক্যাপশন").fill(caption);
  await page.getByRole("button", { name: "এখনই পাবলিশ করুন" }).click();

  await expect(page).toHaveURL(/\/calendar\?view=list&saved=scheduled/);
  const card = page.locator("article", { hasText: caption });
  await expect(card.locator("[data-status]")).toHaveText("শিডিউলড");

  // Vercel Cron → publisher
  const cron = await request.get("api/cron/publish", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(cron.ok()).toBe(true);
  const result = await cron.json();
  expect(result.outcomes).toContainEqual(expect.objectContaining({ result: "published" }));

  const sent = await (await request.get(`${GRAPH}/__published`)).json();
  expect(sent).toContainEqual(expect.objectContaining({ kind: "feed", pageId: "5550001", message: caption }));
  expect(sent).toContainEqual(expect.objectContaining({ kind: "comment", message: "অর্ডার করতে ইনবক্স করুন" }));

  await page.reload();
  await expect(page.locator("article", { hasText: caption }).locator("[data-status]")).toHaveText("পাবলিশড");
});

test("cron endpoint rejects requests without the secret", async ({ request }) => {
  expect((await request.get("api/cron/publish")).status()).toBe(401);
  expect((await request.get("api/cron/publish", { headers: { authorization: "Bearer nope" } })).status()).toBe(401);
});
