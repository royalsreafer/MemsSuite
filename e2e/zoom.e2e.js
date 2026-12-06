import fs from "node:fs";
import {test, expect} from "@playwright/test";
import {openApp, reloadApp} from "./app.js";

const fixture = fs.readFileSync(new URL("../app/static/scripts/fixtures/test.import-log.csv", import.meta.url));

const pageZoom = (page) => page.evaluate(() => document.documentElement.style.zoom);

test.use({viewport: {width: 1280, height: 800}});

test("the zoom buttons scale the page in steps and are remembered", async ({page}) => {
    await openApp(page);
    const label = page.locator("#zoomResetButton");
    await expect(label).toHaveText("100%");

    await page.locator("#zoomInButton").click();
    await page.locator("#zoomInButton").click();
    await expect(label).toHaveText("120%");
    expect(await pageZoom(page)).toBe("1.2");

    await reloadApp(page);
    await expect(label).toHaveText("120%");
    expect(await pageZoom(page)).toBe("1.2");

    await label.click();
    await expect(label).toHaveText("100%");
    expect(await pageZoom(page)).toBe("");
});

test("the zoom stops at 75% and 125%", async ({page}) => {
    await openApp(page);

    for (let i = 0; i < 5; i++) {
        await page.locator("#zoomInButton").click({force: true});
    }
    await expect(page.locator("#zoomResetButton")).toHaveText("125%");
    await expect(page.locator("#zoomInButton")).toBeDisabled();

    for (let i = 0; i < 8; i++) {
        await page.locator("#zoomOutButton").click({force: true});
    }
    await expect(page.locator("#zoomResetButton")).toHaveText("75%");
    await expect(page.locator("#zoomOutButton")).toBeDisabled();
});

test("keyboard shortcuts zoom the page", async ({page}) => {
    await openApp(page);

    await page.keyboard.press("Control+Equal");
    await expect(page.locator("#zoomResetButton")).toHaveText("110%");
    await page.keyboard.press("Control+Minus");
    await page.keyboard.press("Control+Minus");
    await expect(page.locator("#zoomResetButton")).toHaveText("90%");
    await page.keyboard.press("Control+Digit0");
    await expect(page.locator("#zoomResetButton")).toHaveText("100%");
});

test("Ctrl + scroll over a chart zooms the page instead of scrolling the chart history", async ({page}) => {
    await openApp(page);
    await page.locator("#importLogFile").setInputFiles({name: "log.csv", mimeType: "text/csv", buffer: fixture});
    await expect(page.locator("#replay-position")).toContainText("of ");
    await page.locator("#nav-profile-tab").click();
    const chart = page.locator("canvas.ecuchart._80x01_EngineRPM");
    await chart.scrollIntoViewIfNeeded();
    const box = await chart.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const history = page.locator("#chart-history-position");
    const before = await history.textContent();

    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");

    await expect(page.locator("#zoomResetButton")).toHaveText("110%");
    await expect(history).toHaveText(before);
});

test("zoomed in to 125%, the page still fits the window", async ({page}) => {
    await openApp(page);
    for (let i = 0; i < 3; i++) {
        await page.locator("#zoomInButton").click();
    }
    await expect(page.locator("#zoomResetButton")).toHaveText("125%");

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // the header and footer controls are still reachable
    await expect(page.locator("#connectButton")).toBeInViewport();
    await expect(page.locator("#zoomOutButton")).toBeInViewport();
});

test("the zoom stays visible whether the footer is collapsed or expanded", async ({page}) => {
    // the smallest desktop window: windows under 900 px tall start with the footer collapsed
    await page.setViewportSize({width: 900, height: 650});
    await openApp(page);
    const footer = page.locator("#template-footer");
    const zoomButtons = ["#zoomOutButton", "#zoomResetButton", "#zoomInButton"];

    await expect(footer).toHaveClass(/is-collapsed/);
    for (const id of zoomButtons) {
        await expect(page.locator(id)).toBeInViewport({ratio: 1});
    }
    await page.locator("#zoomInButton").click();
    await expect(page.locator("#zoomResetButton")).toHaveText("110%");

    await page.locator("#toggleCommunicationHealthButton").click();
    await expect(footer).not.toHaveClass(/is-collapsed/);
    for (const id of zoomButtons) {
        await expect(page.locator(id)).toBeInViewport({ratio: 1});
    }
});

// pointer positions inside a zoomed page: the web app zooms with CSS, which changes how
// pointer coordinates map to positions in the page
async function importAndZoom(page, level) {
    await page.addInitScript((level) => localStorage.setItem("memssuite-zoom", String(level)), level);
    await openApp(page);
    await expect(page.locator("#zoomResetButton")).toHaveText(`${level}%`);
    await page.locator("#importLogFile").setInputFiles({name: "log.csv", mimeType: "text/csv", buffer: fixture});
    await expect(page.locator("#replay-position")).toContainText("of 247");
}

for (const level of [75, 125]) {
    test.describe(`at ${level}%`, () => {
        test("hovering a chart highlights the point under the pointer", async ({page}) => {
            await importAndZoom(page, level);
            await page.locator("#nav-profile-tab").click();
            const chart = page.locator("canvas.ecuchart._80x01_EngineRPM");
            await chart.scrollIntoViewIfNeeded();
            const box = await chart.boundingBox();

            for (const fraction of [0.3, 0.6]) {
                await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
                await expect.poll(() => page.evaluate(() => {
                    const instance = Chart.getChart(document.querySelector("canvas.ecuchart._80x01_EngineRPM"));
                    const point = instance.getActiveElements()[0]?.element;
                    return point ? point.x / instance.width : null;
                })).toBeCloseTo(fraction, 1);
            }
        });

        test("a gauge's tooltip appears next to the pointer", async ({page}) => {
            await importAndZoom(page, level);
            const card = page.locator(".dashboard-gauge").first();
            // zoomed in, the first gauge starts below the window
            await card.locator("canvas.radial-gauge").scrollIntoViewIfNeeded();
            const box = await card.locator("canvas.radial-gauge").boundingBox();
            const pointer = {x: box.x + box.width / 3, y: box.y + box.height / 3};
            await page.mouse.move(pointer.x, pointer.y);

            const tooltip = await card.evaluate((element, zoom) => {
                const style = getComputedStyle(element, "::after");
                return {x: parseFloat(style.left) * zoom, y: parseFloat(style.top) * zoom};
            }, level / 100);
            expect(Math.abs(tooltip.x - (pointer.x + 16))).toBeLessThan(3);
            expect(Math.abs(tooltip.y - (pointer.y + 16))).toBeLessThan(3);
        });

        test("clicking the replay condition bar seeks to the frame under the pointer", async ({page}) => {
            await importAndZoom(page, level);
            const bar = page.locator("#replay-condition-bar");
            const box = await bar.boundingBox();
            await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);

            const position = await page.locator("#replay-position").textContent();
            const frame = Number(position.match(/Frame (\d+) of/)[1]);
            expect(Math.abs(frame - 247 * 0.75)).toBeLessThanOrEqual(5);
        });
    });
}
