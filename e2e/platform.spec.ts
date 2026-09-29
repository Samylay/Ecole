import { test, expect, request as playwrightRequest, type APIRequestContext, type Page } from "@playwright/test";
import Database from "better-sqlite3";
import path from "node:path";
import os from "node:os";

const DB = path.join(os.tmpdir(), "layaida-e2e.db");
const PASSWORD = "motdepasse123";
const localize = (text: string) => ({ fr: text, en: text, ar: text });
const email = (tag: string) => `${tag}-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`;

async function staff(role: "teacher" | "admin") {
  const context = await playwrightRequest.newContext({ baseURL: "http://127.0.0.1:3210", extraHTTPHeaders: { "x-forwarded-for": `10.240.0.${Math.floor(Math.random() * 250) + 1}` } });
  const address = email(role);
  expect((await context.post("/api/auth/signup", { data: { name: role, email: address, password: PASSWORD } })).ok()).toBeTruthy();
  const db = new Database(DB);
  db.prepare("UPDATE users SET role = ? WHERE email = ?").run(role, address);
  db.close();
  expect((await context.post("/api/auth/login", { data: { email: address, password: PASSWORD } })).ok()).toBeTruthy();
  return context;
}

async function student(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.241.0.${Math.floor(Math.random() * 250) + 1}` });
  await page.goto("/signup");
  await page.getByLabel("Nom complet").fill("Élève plateforme");
  await page.getByLabel("Email").fill(email("student"));
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Inscription", exact: true }).click();
  await page.waitForURL("**/onboarding");
  await page.getByRole("button", { name: "Passer", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

async function fixture(admin: APIRequestContext, teacher: APIRequestContext) {
  const id = `platform-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  expect((await teacher.post("/api/teacher/courses", { data: {
    id, subject: "math", level: "high", title: localize(`Maths ${id}`), description: localize("Supports du cours de mathématiques"),
    thumbnail: "/logo.png", instructor: { name: "Enseignant plateforme", avatar: "/logo.png", bio: localize("Enseignant") },
  } })).status()).toBe(201);
  expect((await teacher.post(`/api/teacher/courses/${id}/chapters`, { data: {
    id: "chapter", title: localize("Direct de mathématiques"),
    livestreamUrl: "https://meet.google.com/platform-live", scheduledAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  } })).status()).toBe(201);
  expect((await teacher.post(`/api/teacher/courses/${id}/chapters/chapter/lessons`, { data: {
    id: "recording", title: localize("Enregistrement et devoir"), description: localize("Cours et exercices"), duration: "12:00",
    videoUrl: "https://youtu.be/real-lesson-id", livestreamUrl: "https://meet.google.com/platform-next", scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
  } })).status()).toBe(201);
  expect((await teacher.post(`/api/teacher/courses/${id}/chapters/chapter/lessons/recording/documents`, {
    data: { name: "Devoir mathématiques", url: "/documents/fonctions-exponentielles-exercices.pdf" },
  })).status()).toBe(201);
  expect((await admin.post("/api/admin/subject-programs", { data: {
    id, subject: "math", level: "high", academicYear: "2026-2027", titleFr: `Abonnement ${id}`, titleEn: `Subscription ${id}`, titleAr: `اشتراك ${id}`,
  } })).status()).toBe(201);
  expect((await admin.post(`/api/admin/subject-programs/${id}/courses`, { data: { courseId: id } })).ok()).toBeTruthy();
  const planResponse = await admin.post(`/api/admin/subject-programs/${id}/plans`, { data: { period: "monthly", amountDzd: 125000 } });
  expect(planResponse.status()).toBe(201);
  const plan = (await planResponse.json()).plan;
  return { id, planId: plan.id as string };
}

async function confirm(admin: APIRequestContext, paymentId: number) {
  const response = await admin.post(`/api/admin/payments/${paymentId}/mark-paid`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

test("subject purchase → admin confirmation → scheduled class → recording → PDF → course discussion", async ({ page, browser }) => {
  const admin = await staff("admin");
  const teacher = await staff("teacher");
  const adminBrowser = await browser.newContext({ baseURL: "http://127.0.0.1:3210", storageState: await admin.storageState() });
  try {
    const { id, planId } = await fixture(admin, teacher);
    await student(page);
    await page.goto(`/course/${id}`);
    await expect(page.getByRole("button", { name: "S'inscrire gratuitement" })).toHaveCount(0);
    await page.goto(`/course/${id}/lesson/recording`);
    await expect(page.getByRole("heading", { name: "Abonnement requis" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    expect((await page.request.get(`/api/live/${id}`)).status()).toBe(403);
    await page.goto("/courses?subject=math");
    const program = page.getByRole("article").filter({ has: page.getByRole("heading", { name: `Abonnement ${id}`, exact: true }) });
    await expect(program.getByRole("combobox")).toContainText(/1\s?250/);
    await program.getByRole("button", { name: "Demander un paiement en espèces" }).click();
    await expect(program.getByRole("status")).toContainText("Paiement à confirmer");
    const pending = (await (await page.request.get("/api/programs")).json()).programs.find((item: { id: string }) => item.id === id).pendingPayment;
    expect(pending.amountMinor).toBe(125000);
    // No access is granted by a request, and duplicate requests cannot create charges.
    expect((await page.request.get(`/api/live/${id}`)).status()).toBe(403);
    const retry = await page.request.post("/api/payments", { data: { programId: id, planId, amount: 1, userId: 9999, method: "chargily" } });
    expect((await retry.json()).payment.id).toBe(pending.id);
    const adminPage = await adminBrowser.newPage();
    await adminPage.goto("/admin");
    const pendingRow = adminPage.locator("section[aria-labelledby=pending-payments-title]").getByRole("listitem").filter({ hasText: `Abonnement ${id}` });
    await expect(pendingRow).toContainText(/1\s?250/);
    await pendingRow.getByRole("button", { name: "Marquer payé", exact: true }).click();
    await expect(pendingRow).toHaveCount(0);
    await expect(adminPage.getByText("L'accès est accordé, mais l'e-mail d'activation n'a pas pu être envoyé.")).toBeVisible();
    await confirm(admin, pending.id); // Confirmation and access grants are idempotent.
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Direct de mathématiques", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Enregistrement et devoir", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Rejoindre le live" })).toHaveAttribute("href", "https://meet.google.com/platform-live");
    await expect(page.getByText("Connexion ouverte 15 min avant le cours")).toBeVisible();
    await page.screenshot({ path: path.join(process.cwd(), ".scratch/audit/dashboard-desktop.png"), fullPage: true });
    await page.route("https://www.youtube.com/**", (route) => route.fulfill({ contentType: "text/html", body: "" }));
    await page.goto(`/course/${id}/lesson/recording`);
    await expect(page.locator("iframe[id^=yt-player]")).toHaveAttribute("src", /youtube\.com\/embed\/real-lesson-id\?/);
    await page.getByRole("tab", { name: "Ressources" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Télécharger PDF" }).click();
    expect((await download).suggestedFilename()).toBe("layaida-fonctions-exponentielles-exercices.pdf");
    await page.getByRole("tab", { name: "Questions" }).click();
    const textarea = page.locator("textarea").first();
    await textarea.fill("Comment résoudre le cinquième exercice ?");
    await page.getByRole("button", { name: "Publier", exact: true }).click();
    await expect(page.getByText("Comment résoudre le cinquième exercice ?", { exact: true })).toBeVisible();
    const qaUrl = `/api/lessons/recording/questions?courseId=${id}`;
    const question = (await (await page.request.get(qaUrl)).json()).questions[0];
    expect((await teacher.post(`/api/lessons/recording/questions/${question.id}/answers?courseId=${id}`, { data: { body: "Utilise la substitution u = eˣ." } })).status()).toBe(201);
    await page.reload();
    await page.getByRole("tab", { name: "Questions" }).click();
    await expect(page.getByText("Utilise la substitution u = eˣ.", { exact: true })).toBeVisible();
    const db = new Database(DB);
    expect(db.prepare("SELECT COUNT(*) AS count FROM subject_entitlements WHERE payment_id = ?").get(pending.id)).toEqual({ count: 1 });
    db.close();
  } finally { await adminBrowser.close(); await admin.dispose(); await teacher.dispose(); }
});

test("payments and class links stay private, expire, and reject inactive or unrelated plans", async ({ request }) => {
  const admin = await staff("admin");
  const teacher = await staff("teacher");
  const buyer = await playwrightRequest.newContext({ baseURL: "http://127.0.0.1:3210", extraHTTPHeaders: { "x-forwarded-for": `10.240.0.${Math.floor(Math.random() * 250) + 1}` } });
  const outsider = await playwrightRequest.newContext({ baseURL: "http://127.0.0.1:3210", extraHTTPHeaders: { "x-forwarded-for": `10.240.0.${Math.floor(Math.random() * 250) + 1}` } });
  try {
    const { id, planId } = await fixture(admin, teacher);
    expect((await request.get("/api/classes")).status()).toBe(401);
    expect((await request.post("/api/payments", { data: { programId: id, planId } })).status()).toBe(401);
    for (const context of [buyer, outsider]) expect((await context.post("/api/auth/signup", { data: { name: "Test learner", email: email("buyer"), password: PASSWORD } })).ok()).toBeTruthy();
    expect((await buyer.post("/api/payments", { data: { programId: id, planId: "not-a-plan" } })).status()).toBe(409);
    const payment = (await (await buyer.post("/api/payments", { data: { programId: id, planId, amount: 0 } })).json()).payment;
    expect(payment.amountMinor).toBe(125000);
    await confirm(admin, payment.id);
    expect((await outsider.get(`/api/live/${id}`)).status()).toBe(403);
    const outsidersPrograms = (await (await outsider.get("/api/programs")).json()).programs;
    expect(outsidersPrograms.find((item: { id: string }) => item.id === id)).toMatchObject({ pendingPayment: null, access: "none" });
    expect((await (await outsider.get("/api/classes")).json()).classes).toEqual([]);
    expect((await outsider.post(`/api/admin/payments/${payment.id}/mark-paid`)).status()).toBe(403);
    const publicContent = await request.get("/api/content");
    expect(publicContent.headers()["cache-control"]).toBe("private, no-store");
    const metadata = (await publicContent.json()).courses.find((course: { id: string }) => course.id === id);
    expect(metadata.chapters[0].lessons[0]).not.toHaveProperty("videoUrl");
    expect(metadata.chapters[0].lessons[0]).not.toHaveProperty("documents");
    const db = new Database(DB);
    db.prepare("UPDATE subject_entitlements SET expires_at = ?, grace_until = ? WHERE payment_id = ?").run(Date.now() - 10000, Date.now() - 10000, payment.id);
    db.close();
    expect((await buyer.get(`/api/live/${id}`)).status()).toBe(403);
    expect((await (await buyer.get("/api/classes")).json()).classes).toEqual([]);
    expect((await (await buyer.get("/api/content")).json()).protectedCourses.some((course: { id: string }) => course.id === id)).toBe(false);
    const renewal = (await (await buyer.post("/api/payments", { data: { programId: id, planId } })).json()).payment;
    expect((await admin.patch(`/api/admin/subject-programs/${id}/plans`, { data: { planId, active: false } })).ok()).toBeTruthy();
    expect((await buyer.post("/api/payments", { data: { programId: id, planId } })).status()).toBe(409);
    expect((await admin.post(`/api/admin/payments/${renewal.id}/mark-paid`)).status()).toBe(409);
    const reviewed = new Database(DB);
    expect(reviewed.prepare("SELECT status FROM payments WHERE id = ?").get(renewal.id)).toEqual({ status: "pending" });
    expect(reviewed.prepare("SELECT COUNT(*) AS count FROM subject_entitlements WHERE payment_id = ?").get(renewal.id)).toEqual({ count: 0 });
    reviewed.close();
  } finally { await admin.dispose(); await teacher.dispose(); await buyer.dispose(); await outsider.dispose(); }
});

test("math homework opens without a demo player, previews, and saves the exercise checklist", async ({ page, request }) => {
  const response = await request.get("/documents/fonctions-exponentielles-exercices.pdf");
  expect(response.ok()).toBeTruthy();
  expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");
  expect(response.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  await student(page);
  expect((await page.request.post("/api/enrollments", { data: { courseId: "math-algebra-101" } })).ok()).toBeTruthy();
  await page.goto("/course/math-algebra-101/lesson/l11");
  await expect(page.locator("iframe[id^=yt-player]")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Ressources" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Simplifier des expressions/ })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Simplifier des expressions/ }).click();
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await expect(page.locator("iframe")).toHaveAttribute("src", "/documents/fonctions-exponentielles-exercices.pdf");
  await page.reload();
  await expect(page.getByRole("button", { name: /Simplifier des expressions/ })).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses?subject=math");
  await expect(page.getByRole("button", { name: "Télécharger la fiche PDF", exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(process.cwd(), ".scratch/audit/catalogue-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: /إغلاق/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(process.cwd(), ".scratch/audit/catalogue-arabic-mobile.png"), fullPage: true });
});

test("unconfigured email login is honest and public resources collect no unused information", async ({ page, request }) => {
  await page.goto("/resources");
  await expect(page.locator("input")).toHaveCount(0);
  await page.goto("/signin");
  await expect(page.getByRole("button", { name: "Mot de passe oublié ?" })).toHaveCount(0);
  expect((await request.get("/api/auth/options")).ok()).toBeTruthy();
  expect((await request.post("/api/auth/magic", { data: { email: "unknown@test.local" } })).status()).toBe(503);
  expect((await request.get("/offline")).ok()).toBeTruthy();
});
