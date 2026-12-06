// Takes the screenshots used by the project website in docs/, and copies the
// sample log the website offers for download.
// It replays the committed sample log (no ECU or cable needed), so the images
// never contain data from a real recording in sample-logs/.
//
//   npm run site:screenshots
import {spawn} from "node:child_process";
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {chromium} from "@playwright/test";

const port = 4174;
const baseURL = `http://127.0.0.1:${port}`;
const fixture = fileURLToPath(new URL("../app/static/scripts/fixtures/test.import-log.csv", import.meta.url));
const output = fileURLToPath(new URL("../docs/images/", import.meta.url));
// served from the website itself: a `download` link only saves the file when it is on the same site
const sampleLog = fileURLToPath(new URL("../docs/memssuite-sample-log.csv", import.meta.url));
// a cold engine idling a few minutes after starting: shows the adaptive ranges at work
const frame = 200;

// the charts shown on the Charts screenshot, by their visibility checkbox label
const charts = ["80x01 RPM", "80x03 Coolant", "80x07 MAP", "80x12 IAC Position"];

const shots = [
    {
        name: "dashboard",
        tab: "#nav-dashboard-tab",
        themes: ["dark", "light"],
        // the replay bar and the first row of gauges with their status lines
        prepare: (page) => scrollTo(page, "#replay-toggle-button", 120),
    },
    {
        name: "charts",
        tab: "#nav-profile-tab",
        themes: ["dark"],
        prepare: async (page) => {
            await page.locator("#hide-all-charts-button").click();
            for (const label of charts) {
                await page.locator("#chart-visibility-options label").filter({hasText: label}).click();
            }
            await scrollTo(page, "canvas.ecuchart._80x01_EngineRPM", 110);
        },
    },
    {name: "ecudata", tab: "#nav-home-tab", themes: ["dark"]},
];

// scroll so the element sits the given number of pixels below the top of the window
async function scrollTo(page, selector, offset) {
    await page.locator(selector).first().evaluate((element, offset) => {
        const top = element.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({top, behavior: "instant"});
    }, offset);
}

// resolves once this script's own server is listening, so a different server already
// on the port is never photographed: if the port is taken, serve.mjs exits instead
function waitForServer(server) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`server did not start on ${baseURL}`)), 10000);
        server.stdout.on("data", (data) => {
            if (String(data).includes("Serving")) {
                clearTimeout(timeout);
                resolve();
            }
        });
        server.once("exit", (code) => {
            clearTimeout(timeout);
            reject(new Error(`server exited with code ${code} before it was ready`));
        });
    });
}

async function screenshot(browser, shot, theme) {
    const page = await browser.newPage({
        viewport: {width: 1280, height: 800},
        deviceScaleFactor: 2,
        colorScheme: theme,
        baseURL,
    });
    await page.goto("/", {waitUntil: "networkidle"});
    await page.locator("#connectButton").waitFor();
    await page.locator("#importLogFile").setInputFiles(fixture);
    await page.locator("#replay-position").filter({hasText: / of \d+/}).waitFor();
    await page.locator("#replay-progress").evaluate((range, value) => {
        range.value = String(value);
        range.dispatchEvent(new Event("input", {bubbles: true}));
        range.dispatchEvent(new Event("change", {bubbles: true}));
    }, frame - 1);

    await page.locator(shot.tab).click();
    await page.waitForTimeout(300);
    await shot.prepare?.(page);
    // let the toast, tab fade and gauge easing finish
    await page.evaluate(() => document.querySelector("#alert-toast")?.classList.remove("show"));
    await page.waitForTimeout(1500);

    const file = `${output}${shot.name}-${theme}.jpg`;
    await page.screenshot({path: file, type: "jpeg", quality: 82});
    await page.close();
    console.log(`wrote ${file}`);
}

const server = spawn(process.execPath, [fileURLToPath(new URL("../e2e/serve.mjs", import.meta.url))], {
    env: {...process.env, PORT: String(port)},
    stdio: ["ignore", "pipe", "inherit"],
});

try {
    await waitForServer(server);
    fs.mkdirSync(output, {recursive: true});
    fs.copyFileSync(fixture, sampleLog);
    console.log(`wrote ${sampleLog}`);
    const browser = await chromium.launch();
    for (const shot of shots) {
        for (const theme of shot.themes) {
            await screenshot(browser, shot, theme);
        }
    }
    await browser.close();
} finally {
    server.kill();
}
