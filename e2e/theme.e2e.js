import {test, expect} from "@playwright/test";

const theme = (page) => page.evaluate(() => document.documentElement.getAttribute("data-bs-theme"));
const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

async function openApp(page) {
    await page.goto("/");
    await expect(page.locator("#connectButton")).toBeVisible();
}

test.describe("system dark mode", () => {
    test.use({colorScheme: "dark"});

    test("follows the system theme by default", async ({page}) => {
        await openApp(page);

        expect(await theme(page)).toBe("dark");
        expect(await background(page)).toBe("rgb(33, 37, 41)");
    });

    test("a saved light choice overrides the system theme after reload", async ({page}) => {
        await openApp(page);
        await page.locator("#themeToggle").click();
        await expect(page.locator("#themeToggle")).toHaveAttribute("data-theme-preference", "light");
        expect(await theme(page)).toBe("light");

        await page.reload();
        await expect(page.locator("#connectButton")).toBeVisible();

        expect(await theme(page)).toBe("light");
        expect(await background(page)).toBe("rgb(255, 255, 255)");
    });
});

test.describe("system light mode", () => {
    test.use({colorScheme: "light"});

    test("dark can be chosen and is remembered", async ({page}) => {
        await openApp(page);
        expect(await theme(page)).toBe("light");

        await page.locator("#themeToggle").click();
        await page.locator("#themeToggle").click();
        await expect(page.locator("#themeToggle")).toHaveAttribute("data-theme-preference", "dark");
        expect(await theme(page)).toBe("dark");

        await page.reload();
        await expect(page.locator("#connectButton")).toBeVisible();
        expect(await theme(page)).toBe("dark");
    });

    test("charts and gauge cards are restyled when the theme changes", async ({page}) => {
        await openApp(page);
        await page.waitForFunction(() => document.querySelector(".ecuchart") && Chart.getChart(document.querySelector(".ecuchart")));
        const tickColor = () => page.evaluate(() => Chart.getChart(document.querySelector(".ecuchart")).scales.y.options.ticks.color);
        const gaugeBackground = () => page.evaluate(() => getComputedStyle(document.querySelector(".dashboard-gauge")).backgroundColor);
        const lightTicks = await tickColor();
        const lightGauge = await gaugeBackground();

        await page.locator("#themeToggle").click();
        await page.locator("#themeToggle").click();

        expect(await tickColor()).not.toBe(lightTicks);
        expect(await gaugeBackground()).not.toBe(lightGauge);
    });
});
