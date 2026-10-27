const { chromium } = require("playwright-core");
const fs = require("fs");

(async () => {
  fs.mkdirSync("screenshots", { recursive: true });
  const browser = await chromium.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const pages = [
    ["briefing", "http://127.0.0.1:3000/briefing", 12000],
    ["studio", "http://127.0.0.1:3000/studio", 15000],
    ["journeys", "http://127.0.0.1:3000/journeys", 14000],
    ["globe", "http://127.0.0.1:3000/globe", 12000],
  ];
  for (const [name, url, wait] of pages) {
    const page = await context.newPage();
    const errors = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(`PAGEERROR: ${error.message}`));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `screenshots/${name}.png`, fullPage: false });
    console.log(`--- ${name} | ${await page.title()}`);
    console.log(errors.slice(0, 8).join("\n") || "no console errors");
    await page.close();
  }
  await browser.close();
})();
