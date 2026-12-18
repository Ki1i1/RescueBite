const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const out = path.resolve(__dirname, "../qa");
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH || undefined,
    headless: true,
    args: ["--no-sandbox"],
  });
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto("http://localhost:5175");
    await page
      .getByLabel("Email", { exact: true })
      .fill("seller@rescuebite.id");
    await page.getByLabel("Kata sandi", { exact: true }).fill("seller123");
    await page.getByRole("button", { name: "Masuk ke portal" }).click();
    await page
      .getByRole("button", { name: "Tambah penawaran", exact: true })
      .waitFor();
    await page.screenshot({
      path: path.join(out, "seller-dashboard.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Tambah penawaran", exact: true })
      .click();
    const name = "Nasi uji alur " + Date.now();
    await page.getByLabel("Nama makanan", { exact: true }).fill(name);
    await page.getByLabel("Jumlah porsi", { exact: true }).fill("5");
    await page
      .getByLabel("Deskripsi", { exact: true })
      .fill(
        "Nasi dan ayam matang, porsi uji lokal untuk memeriksa alur aplikasi.",
      );
    await page.getByLabel("Harga normal (Rp)", { exact: true }).fill("18000");
    await page.getByLabel("Harga surplus (Rp)", { exact: true }).fill("9000");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Terbitkan penawaran" })
      .click();
    await page
      .getByRole("heading", { name: "Tambahkan penawaran." })
      .waitFor({ state: "hidden" });
    const student = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    student.on("pageerror", (e) => errors.push(e.message));
    await student.goto("http://localhost:5174/#account");
    await student
      .getByLabel("Email", { exact: true })
      .fill("student@rescuebite.id");
    await student.getByLabel("Kata sandi", { exact: true }).fill("student123");
    await student
      .getByRole("button", { name: "Masuk", exact: true })
      .last()
      .click();
    await student.getByRole("searchbox").waitFor();
    await student.getByRole("searchbox").fill(name);
    await student.screenshot({
      path: path.join(out, "student-catalog.png"),
      fullPage: true,
    });
    await student
      .getByRole("button", {
        name: /Lihat.*detail|Lihat.*makanan|Pilih.*porsi|Lihat penawaran/i,
      })
      .first()
      .click();
    let receipt;
    await student.route("**/api/mobile/orders", async (route) => {
      if (route.request().method() === "POST" && !receipt) {
        const r = await route.fetch();
        receipt = await r.json();
        await route.abort("failed");
      } else await route.continue();
    });
    await student.getByLabel("Jumlah porsi").fill("2");
    await student
      .getByRole("button", { name: "Buat pesanan simulasi" })
      .click();
    await student
      .getByText(/Hasil permintaan belum dapat dipastikan/)
      .waitFor();
    const retryResponse = student.waitForResponse(
      (r) =>
        r.url().endsWith("/api/mobile/orders") &&
        r.request().method() === "POST",
    );
    await student
      .getByRole("button", { name: "Periksa / ulangi pesanan" })
      .click();
    if ((await (await retryResponse).json()).orderId !== receipt.orderId)
      throw Error("Retry created a duplicate order");
    await student.route(
      "**/mock-pay",
      async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({ response });
          return;
        }
        await route.abort("failed");
      },
      { times: 1 },
    );
    const card = student.locator(".student-order").filter({ hasText: name });
    await card
      .getByRole("button", { name: "Bayar simulasi", exact: true })
      .click();
    await student
      .getByRole("button", { name: "Konfirmasi bayar simulasi" })
      .click();
    await card.locator(".pickup-code code").waitFor();
    const code = await card.locator(".pickup-code code").innerText();
    await student.getByRole("dialog").waitFor({ state: "hidden" });
    await student.screenshot({
      path: path.join(out, "student-paid-order.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Perbarui", exact: true }).click();
    await page
      .getByRole("row")
      .filter({ hasText: name })
      .getByRole("button", { name: "Verifikasi", exact: true })
      .click();
    await page.getByPlaceholder("RB-XXXXXXXXXXXX", { exact: true }).fill(code);
    await page.route(
      "**/redeem",
      async (route) => {
        const response = await route.fetch();
        if (!response.ok()) {
          await route.fulfill({ response });
          return;
        }
        await route.abort("failed");
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: "Konfirmasi pengambilan" }).click();
    await page
      .getByText("Pengambilan sudah tercatat. Pesanan selesai.")
      .waitFor();
    await page
      .getByRole("heading", { name: "Verifikasi pengambilan." })
      .waitFor({ state: "hidden" });
    await student
      .getByRole("button", { name: "Perbarui", exact: true })
      .click();
    await card.getByText("Sudah diambil", { exact: true }).waitFor();
    await student.screenshot({
      path: path.join(out, "student-completed.png"),
      fullPage: true,
    });
    const admin = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    admin.on("pageerror", (e) => errors.push(e.message));
    await admin.goto("http://localhost:5175/?role=admin");
    await admin
      .getByLabel("Email", { exact: true })
      .fill("admin@rescuebite.id");
    await admin.getByLabel("Kata sandi", { exact: true }).fill("admin123");
    await admin.getByRole("button", { name: "Masuk ke portal" }).click();
    await admin
      .getByRole("button", { name: "Perbarui", exact: true })
      .waitFor();
    await admin.screenshot({
      path: path.join(out, "admin-dashboard.png"),
      fullPage: true,
    });
    await admin.goto("http://localhost:5175/?role=admin#merchants");
    await admin
      .getByRole("button", { name: "Nonaktifkan", exact: true })
      .first()
      .click();
    await admin
      .getByRole("button", { name: "Nonaktifkan kantin", exact: true })
      .click();
    await admin.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Perbarui", exact: true }).click();
    await page
      .getByRole("button", { name: "Tambah penawaran", exact: true })
      .and(page.locator(":disabled"))
      .waitFor();
    await admin
      .getByRole("button", { name: "Aktifkan", exact: true })
      .first()
      .click();
    await admin
      .getByRole("button", { name: "Aktifkan kantin", exact: true })
      .click();
    await admin.getByRole("dialog").waitFor({ state: "hidden" });
    if (errors.length) throw Error(errors.join("\n"));
    fs.writeFileSync(
      path.join(out, "browser-result.json"),
      JSON.stringify(
        {
          passed: true,
          offer: name,
          checks: [
            "seller login and publish",
            "student mobile login and checkout",
            "lost response followed by retry returns same order",
            "payment response lost and recovered by reading order status",
            "redemption response lost and recovered by reading order status",
            "student completed status",
            "admin login and deactivate/reactivate",
          ],
          pageErrors: errors,
        },
        null,
        2,
      ),
    );
    console.log("Browser flow passed");
  } catch (e) {
    await page.screenshot({
      path: path.join(out, "failure.png"),
      fullPage: true,
    });
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
