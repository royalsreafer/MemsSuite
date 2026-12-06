import fs from "node:fs";
import {test, expect} from "@playwright/test";

const fixture = fs.readFileSync(new URL("../app/static/scripts/fixtures/test.import-log.csv", import.meta.url), "utf8");

// a log of a cold engine idling: the raised idle speed and IAC position of warm-up enrichment
function coldIdleLog(frames = 20) {
    const [header, template] = fixture.split(/\r?\n/);
    const columns = header.split(",");
    const values = {
        "80x01-02_engine-rpm": "1410",
        "80x03_coolant_temp": "10",
        "80x07_map_kpa": "36",
        "80x09_throttle_pot": "0.76",
        "80x12_iac_position": "113",
        "7dx0A_closed_loop": "false",
    };
    const start = Date.UTC(2026, 0, 1);
    const rows = Array.from({length: frames}, (_, i) => {
        const cells = template.split(",");
        cells[0] = new Date(start + i * 1000).toISOString().replace("T", " ").replace("Z", "");
        Object.entries(values).forEach(([name, value]) => {
            const index = columns.indexOf(name);
            if (index === -1) {
                throw new Error(`fixture has no ${name} column`);
            }
            cells[index] = value;
        });
        return cells.join(",");
    });
    return [header, ...rows].join("\r\n");
}

async function openDashboard(page) {
    await page.goto("/");
    await expect(page.locator("#connectButton")).toBeVisible();
    await page.waitForFunction(() => document.gauges?.length > 0);
}

async function importColdIdle(page) {
    await page.locator("#importLogFile").setInputFiles({
        name: "cold-idle.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(coldIdleLog()),
    });
    await expect(page.locator("#alert-toast-body")).toContainText("Imported");
}

const rpmStatus = (page) => page.locator(".dashboard-gauge:has(#gauge-engine-rpm) .gauge-status");

// the green expected band(s) the engine speed gauge is drawing
async function rpmGauge(page) {
    return page.evaluate(() => {
        const gauge = Array.from(document.gauges).find((item) => item.options.renderTo === "gauge-engine-rpm"
            || item.canvas?.element?.id === "gauge-engine-rpm");
        return {
            bands: gauge.options.highlights.filter((band) => band.color.startsWith("rgba(26,174,24")).map(({from, to}) => [from, to]),
        };
    });
}

test.describe("adaptive gauge ranges", () => {
    test("a cold idle is judged against the raised cold idle range", async ({page}) => {
        await openDashboard(page);
        await expect(page.locator("#adaptiveRangesToggle")).toBeChecked();
        await importColdIdle(page);

        await expect(rpmStatus(page)).toHaveText("Within expected range · idle at 10 °C");
        const {bands} = await rpmGauge(page);
        expect(bands).toHaveLength(1);
        expect(bands[0][0]).toBeLessThanOrEqual(1410);
        expect(bands[0][1]).toBeGreaterThanOrEqual(1410);
    });

    test("turning adaptive ranges off restores the fixed ranges, and the choice is remembered", async ({page}) => {
        await openDashboard(page);
        await importColdIdle(page);

        await page.locator("label[for=adaptiveRangesToggle]").click();
        await expect(page.locator("#adaptiveRangesToggle")).not.toBeChecked();
        await expect(rpmStatus(page)).toHaveText("Outside expected range");
        expect((await rpmGauge(page)).bands).toEqual([[800, 1250]]);

        await page.reload();
        await page.waitForFunction(() => document.gauges?.length > 0);
        await expect(page.locator("#adaptiveRangesToggle")).not.toBeChecked();

        await page.locator("label[for=adaptiveRangesToggle]").click();
        await expect(page.locator("#adaptiveRangesToggle")).toBeChecked();
    });
});
