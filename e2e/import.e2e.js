import fs from "node:fs";
import {test, expect} from "@playwright/test";

const fixture = fs.readFileSync(new URL("../app/static/scripts/fixtures/test.import-log.csv", import.meta.url), "utf8");
const payload = '<img src="x" onerror="window.__injected = true">';

async function openApp(page) {
    await page.goto("/");
    await expect(page.locator("#connectButton")).toBeVisible();
    await page.waitForFunction(() => document.querySelector(".ecuchart") && Chart.getChart(document.querySelector(".ecuchart")));
}

test.describe("importing an untrusted log", () => {
    test("values from the file are shown as text, not markup", async ({page}) => {
        const lines = fixture.split(/\r?\n/);
        lines[1] = lines[1].replace(/^[^,]+/, payload.replaceAll(",", ""));
        await openApp(page);

        await page.locator("#importLogFile").setInputFiles({
            name: "log.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(lines.join("\r\n")),
        });
        await expect(page.locator("#alert-toast-body")).toContainText("Imported");

        expect(await page.evaluate(() => window.__injected)).toBeUndefined();
        expect(await page.locator('img[src="x"]').count()).toBe(0);
        await expect(page.locator(".ecudata__80x00_Time").first()).toContainText("<img");
    });

    test("the file name in the confirmation message is shown as text", async ({page}) => {
        await openApp(page);

        await page.locator("#importLogFile").setInputFiles({
            name: `${payload}.csv`,
            mimeType: "text/csv",
            buffer: Buffer.from(fixture),
        });
        await expect(page.locator("#alert-toast-body")).toContainText("Imported");

        expect(await page.evaluate(() => window.__injected)).toBeUndefined();
        expect(await page.locator('#alert-toast-body img').count()).toBe(0);
    });

    test("an invalid file reports an error instead of failing silently", async ({page}) => {
        await openApp(page);

        await page.locator("#importLogFile").setInputFiles({
            name: "notes.csv",
            mimeType: "text/csv",
            buffer: Buffer.from("this,is,not\na,memssuite,log"),
        });

        await expect(page.locator("#alert-toast-body")).toContainText("Unable to import log");
    });
});
