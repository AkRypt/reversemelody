import { chromium } from "playwright-core";
import fs from "fs";
import path from "path";

const brave =
  process.env.BRAVE_PATH ||
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe";
const outDir = path.resolve(".shot-tmp");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: brave,
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  permissions: ["microphone"],
});
const page = await context.newPage();
await page.goto("http://127.0.0.1:3456/", { waitUntil: "networkidle" });
await page.screenshot({ path: path.join(outDir, "reversemelody-home-brave.png"), fullPage: true });

await page.getByRole("button", { name: "Start singing" }).click();
await page.waitForTimeout(1800);
await page.screenshot({
  path: path.join(outDir, "reversemelody-recording-brave.png"),
  fullPage: true,
});

await page.getByRole("button", { name: "End turn" }).click();
await page.waitForTimeout(1200);
await page.screenshot({
  path: path.join(outDir, "reversemelody-pass-brave.png"),
  fullPage: true,
});

const next = page.getByRole("button", { name: "I’m the next player" });
if (await next.count()) {
  await next.click();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(outDir, "reversemelody-guess-brave.png"),
    fullPage: true,
  });
}

await browser.close();
console.log("shots written to", outDir);
