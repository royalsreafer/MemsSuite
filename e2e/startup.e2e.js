import {test, expect} from "@playwright/test";

test("the app starts without script errors or missing files", async ({page}) => {
    const problems = [];
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    page.on("console", (message) => {
        if (message.type() === "error") {
            problems.push(`console error: ${message.text()}`);
        }
    });
    page.on("response", (response) => {
        if (response.status() >= 400) {
            problems.push(`${response.status()} ${response.url()}`);
        }
    });

    await page.goto("/");
    await page.waitForFunction(() => document.querySelector(".ecuchart") && Chart.getChart(document.querySelector(".ecuchart")));
    await expect(page.locator(".dashboard-gauge").first()).toBeVisible();

    expect(problems.filter((problem) => !problem.includes("favicon"))).toEqual([]);
});

test("every tab can be opened without errors", async ({page}) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.waitForFunction(() => document.querySelector(".ecuchart") && Chart.getChart(document.querySelector(".ecuchart")));

    for (const id of ["nav-analysis-tab", "nav-profile-tab", "nav-home-tab", "nav-test-tab", "nav-guide-tab", "nav-dashboard-tab"]) {
        await page.locator(`#${id}`).click();
        await expect(page.locator(`#${id}`)).toHaveAttribute("aria-selected", "true");
    }

    expect(errors).toEqual([]);
});
