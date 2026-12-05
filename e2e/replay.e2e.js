import fs from "node:fs";
import {test, expect} from "@playwright/test";

const fixture = fs.readFileSync(new URL("../app/static/scripts/fixtures/test.import-log.csv", import.meta.url), "utf8");

// repeat the fixture's frames until the log is long enough that one marker per frame would not fit the screen
function longLog(minimumFrames) {
    const [header, ...rows] = fixture.split(/\r?\n/).filter((line) => line.trim() !== "");
    const frames = [];
    while (frames.length < minimumFrames) {
        frames.push(...rows);
    }
    // give every frame its own time, one second apart, so each frame is distinguishable on the charts
    const start = Date.UTC(2026, 0, 1);
    const timed = frames.map((row, i) => row.replace(/^[^,]*/, frameTime(start + i * 1000)));
    return {frameCount: frames.length, csv: [header, ...timed].join("\r\n")};
}

function frameTime(ms) {
    return new Date(ms).toISOString().replace("T", " ").replace("Z", "");
}

// the engine speed spark under the gauge, and the full history the Charts tab keeps for the same metric
async function sparkAndHistory(page) {
    return page.evaluate(() => {
        const spark = Chart.getChart(document.querySelector("canvas.ecuspark._80x01_EngineRPM"));
        const chart = Chart.getChart(document.querySelector("canvas.ecuchart._80x01_EngineRPM"));
        return {labels: spark.data.labels, history: chart._history.labels};
    });
}

async function currentFrame(page) {
    const position = await page.locator("#replay-position").textContent();
    return Number(position.match(/Frame (\d+) of/)[1]);
}

async function importLongLog(page) {
    const log = longLog(2000);
    await page.goto("/");
    await expect(page.locator("#connectButton")).toBeVisible();
    await page.locator("#importLogFile").setInputFiles({
        name: "long.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(log.csv),
    });
    await expect(page.locator("#alert-toast-body")).toContainText("Imported");
    await expect(page.locator("#replay-position")).toContainText(`of ${log.frameCount}`);
    return log.frameCount;
}

for (const viewport of [{width: 1280, height: 800}, {width: 375, height: 700}]) {
    test.describe(`log replay at ${viewport.width}px`, () => {
        test.use({viewport});

        test("the condition bar of a long log stays within the screen", async ({page}) => {
            await importLongLog(page);

            const bar = page.locator("#replay-condition-bar");
            await expect(bar).toBeVisible();
            const box = await bar.boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
            expect(await bar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        });
    });
}

test("clicking the condition bar seeks to the frame under the pointer", async ({page}) => {
    const frameCount = await importLongLog(page);

    const bar = page.locator("#replay-condition-bar");
    const box = await bar.boundingBox();
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);

    const frame = await currentFrame(page);
    // within 1% of the frames of where the click landed
    expect(Math.abs(frame - frameCount * 0.75)).toBeLessThanOrEqual(frameCount * 0.01);
});

test("the sparks under the gauges show the history up to the replayed frame", async ({page}) => {
    await importLongLog(page);

    // the first frame has no history before it
    let {labels, history} = await sparkAndHistory(page);
    expect(labels).toEqual(history.slice(0, 1));

    const bar = page.locator("#replay-condition-bar");
    const box = await bar.boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
    const frame = await currentFrame(page);

    ({labels, history} = await sparkAndHistory(page));
    expect(labels).toEqual(history.slice(frame - 120, frame));
});
