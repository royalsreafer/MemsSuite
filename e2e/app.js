import {expect} from "@playwright/test";

// The header buttons are in the page before the app has started, so a test that only
// waits for them can act before the app is listening (an imported log is then ignored).
// The app sets data-ready on <html> once start-up has finished.
export async function waitForApp(page) {
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

export async function openApp(page) {
    await page.goto("/");
    await waitForApp(page);
}

export async function reloadApp(page) {
    await page.reload();
    await waitForApp(page);
}
