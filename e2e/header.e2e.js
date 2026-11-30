import {test, expect} from "@playwright/test";

const box = async (page, selector) => page.locator(selector).boundingBox();

async function openApp(page) {
    await page.goto("/");
    await expect(page.locator("#connectButton")).toBeVisible();
}

test.describe("wide desktop", () => {
    test.use({viewport: {width: 1440, height: 700}});

    test("tabs and controls share one row, controls right-aligned", async ({page}) => {
        await openApp(page);
        const tabs = await box(page, "#nav-tab");
        const controls = await box(page, ".header-controls");
        const bar = await box(page, ".app-header-bar");

        expect(controls.y).toBeLessThan(tabs.y + tabs.height);
        expect(Math.round(controls.x + controls.width)).toBe(Math.round(bar.x + bar.width));
    });

    test("header stays pinned while scrolling", async ({page}) => {
        await openApp(page);
        await page.mouse.wheel(0, 800);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        expect((await box(page, "header")).y).toBe(0);
    });
});

test.describe("medium desktop", () => {
    test.use({viewport: {width: 1280, height: 700}});

    test("controls wrap below the tabs, left-aligned", async ({page}) => {
        await openApp(page);
        const tabs = await box(page, "#nav-tab");
        const controls = await box(page, ".header-controls");

        expect(controls.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
        expect(controls.x).toBe(tabs.x);
    });
});

test.describe("phone", () => {
    test.use({viewport: {width: 375, height: 700}});

    test("page does not scroll horizontally", async ({page}) => {
        await openApp(page);

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test("tabs scroll sideways instead of wrapping", async ({page}) => {
        await openApp(page);
        const tabs = page.locator("#nav-tab");

        expect(await tabs.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
        expect(await tabs.evaluate((el) => getComputedStyle(el).flexWrap)).toBe("nowrap");
    });

    test("header scrolls away and does not cover the content", async ({page}) => {
        await openApp(page);
        const header = await box(page, "header");
        const content = await box(page, "#dashboard > .card");

        expect(await page.evaluate(() => getComputedStyle(document.querySelector("header")).position)).toBe("static");
        expect(content.y).toBeGreaterThanOrEqual(header.y + header.height);
    });
});

test.describe("all sizes", () => {
    test("selecting a tab shows its panel", async ({page}) => {
        await openApp(page);
        await expect(page.locator("#dashboard")).toHaveClass(/active/);

        await page.locator("#nav-profile-tab").click();

        await expect(page.locator("#nav-profile-tab")).toHaveAttribute("aria-selected", "true");
        await expect(page.locator("#profile")).toHaveClass(/active/);
        await expect(page.locator("#dashboard")).not.toHaveClass(/active/);
    });

    test("fonts load without contacting external hosts", async ({page}) => {
        const external = [];
        page.on("request", (request) => {
            if (!request.url().startsWith("http://127.0.0.1")) {
                external.push(request.url());
            }
        });

        await openApp(page);
        await page.evaluate(() => document.fonts.ready);

        expect(external.filter((url) => /fonts\.(googleapis|gstatic)\.com/.test(url))).toEqual([]);
        expect(await page.evaluate(() => [...document.fonts].some((font) => font.family.includes("Barlow") && font.status === "loaded"))).toBe(true);
    });
});
