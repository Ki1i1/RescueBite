const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const dist = join(__dirname, "../mobile-web/dist");
const id = "55214a06-1242-40fb-936e-fa8e604c42de";
const link = "https://app.sandbox.midtrans.com/snap/v3/redirection/test-token";
const code = "RB-000000000001";
const snapshot = {
  id,
  productName: "Porsi uji Midtrans",
  merchantName: "Kantin uji",
  locationName: "Kampus",
  quantity: 1,
  totalPrice: 10000,
  status: "PENDING_PAYMENT",
  pickupStart: new Date().toISOString(),
  pickupEnd: new Date(Date.now() + 3600000).toISOString(),
  createdAt: new Date().toISOString(),
  pickupCode: null,
  paymentGateway: "midtrans",
  paymentUrl: null,
  canCancel: true,
};

async function run() {
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BROWSER_PATH || undefined,
      args: ["--no-sandbox"],
    });
    const base = "http://127.0.0.1:55174";
    for (const scenario of ["success", "untrusted-link"]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        if (sessionStorage.getItem("rescuebite.smoke.signed-in")) return;
        sessionStorage.setItem("rescuebite.smoke.signed-in", "true");
        const data = btoa(
          JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
        );
        localStorage.setItem(
          "rescuebite.student.session",
          JSON.stringify({
            accessToken: `demo.${data}.local`,
            user: {
              id: "browser-smoke",
              email: "browser@example.test",
              role: "STUDENT",
            },
          }),
        );
      });
      await page.route(`${base}/**`, async (route) => {
        const pathname = new URL(route.request().url()).pathname;
        const file = pathname === "/" ? "index.html" : pathname.slice(1);
        if (/^(index\.html|assets\/[\w.-]+|favicon\.svg)$/.test(file)) {
          return route.fulfill({ path: join(dist, file) });
        }
        return route.fulfill({ status: 404 });
      });
      let order = { ...snapshot };
      let manualChecks = 0;
      await page.route("**/api/mobile/**", async (route) => {
        const path = new URL(route.request().url()).pathname;
        const method = route.request().method();
        if (path.endsWith("/offers")) return route.fulfill({ json: [] });
        if (path.endsWith("/orders")) {
          const headers = await route.request().allHeaders();
          assert.match(headers.authorization ?? "", /^Bearer demo\./);
          return route.fulfill({
            json: { orders: [order], mockPaymentsEnabled: false },
          });
        }
        if (path.endsWith(`/${id}/midtrans`) && method === "POST") {
          order = {
            ...order,
            canCancel: false,
            paymentUrl:
              scenario === "success"
                ? link
                : "https://app.sandbox.midtrans.com.invalid/snap/rogue",
          };
          return route.fulfill({ json: order });
        }
        if (path.endsWith(`/${id}/payment-status`) && method === "POST") {
          manualChecks++;
          return route.fulfill({ json: order });
        }
        await route.fulfill({
          status: 404,
          json: { message: "Unexpected request" },
        });
      });
      await page.goto(`${base}/#orders`);
      await page.getByRole("heading", { name: "Porsi uji Midtrans" }).waitFor();
      assert.equal(await page.getByText(code, { exact: true }).count(), 0);
      await page
        .getByRole("button", { name: "Siapkan checkout Midtrans" })
        .click();
      const anchor = page.getByRole("link", { name: "Buka Midtrans Sandbox" });
      if (scenario === "untrusted-link") {
        await page
          .getByRole("alert")
          .filter({ hasText: "Tautan Midtrans Sandbox" })
          .waitFor();
        assert.equal(await anchor.count(), 0);
      } else {
        await anchor.waitFor();
        assert.equal(await anchor.getAttribute("href"), link);
        assert.equal(await anchor.getAttribute("target"), "_blank");
        assert.equal(
          await page.getByRole("button", { name: "Batalkan pesanan" }).count(),
          0,
        );
        await page.goto(`${base}/?order=${id}&transaction_status=settlement`);
        await anchor.waitFor();
        assert.equal(await page.getByText(code, { exact: true }).count(), 0);
        order = { ...order, status: "PAID", pickupCode: code };
        await page.getByText(code, { exact: true }).waitFor();
        assert.equal(await anchor.count(), 0);
        assert.equal(manualChecks, 0);
      }
      assert.deepEqual(errors, []);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await page.close();
    }
    console.log(
      "Midtrans web smoke passed: hosted URL, provider-pending status, paid pickup code, and untrusted URL rejection.",
    );
  } finally {
    await browser?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
