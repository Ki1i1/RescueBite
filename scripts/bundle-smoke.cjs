const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH || undefined,
    headless: true,
    args: ["--no-sandbox", "--allow-running-insecure-content"],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const dist = path.resolve(__dirname, "../mobile-web/dist");
    await page.route("https://app.rescuebite.local/**", async (route) => {
      let p = new URL(route.request().url()).pathname;
      if (p === "/" || p === "/index.html") p = "/index.html";
      const file = path.resolve(dist, "." + p);
      if (!file.startsWith(dist + path.sep)) {
        await route.abort();
        return;
      }
      await route.fulfill({
        path: file,
        contentType: p.endsWith(".js")
          ? "application/javascript"
          : p.endsWith(".css")
            ? "text/css"
            : p.endsWith(".svg")
              ? "image/svg+xml"
              : "text/html",
      });
    });
    await page.route("https://api.rescuebite.test/api/**", async (route) => {
      const target = route
        .request()
        .url()
        .replace("https://api.rescuebite.test", "http://127.0.0.1:3100");
      const response = await route.fetch({ url: target });
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          "access-control-allow-origin": "https://app.rescuebite.local",
        },
      });
    });
    await page.goto(
      "https://app.rescuebite.local/index.html?api=" +
        encodeURIComponent("https://api.rescuebite.test/api") +
        "#account",
    );
    await page
      .getByLabel("Email", { exact: true })
      .fill("student@rescuebite.id");
    await page.getByLabel("Kata sandi", { exact: true }).fill("student123");
    await page
      .locator("form")
      .getByRole("button", { name: "Masuk", exact: true })
      .click();
    await page.getByRole("searchbox").waitFor();
    await page.locator(".offer-card").first().waitFor();
    await page.screenshot({
      path: path.resolve(__dirname, "../qa/android-bundled-web-preview.png"),
      fullPage: true,
    });
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "Bundled Android web assets: login + catalog passed (desktop Chromium with HTTPS API proxy; not Android runtime).",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
