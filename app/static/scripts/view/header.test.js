import fs from "fs";

const appRoot = new URL("../../../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, appRoot), "utf8");
const page = new DOMParser().parseFromString(read("index.html"), "text/html");

describe("header tabs", () => {
    const tabs = [...page.querySelectorAll("#nav-tab > [role=tab]")];

    test("tablist contains only tabs", () => {
        expect(tabs.length).toBe(6);
        expect(page.querySelectorAll("#nav-tab > *").length).toBe(tabs.length);
    });

    test.each(tabs.map((tab) => [tab.id, tab]))("%s and its panel reference each other", (id, tab) => {
        const panel = page.getElementById(tab.getAttribute("aria-controls"));

        expect(tab.dataset.bsTarget).toBe(`#${panel.id}`);
        expect(panel.getAttribute("role")).toBe("tabpanel");
        expect(panel.getAttribute("aria-labelledby")).toBe(id);
    });

    test("exactly one tab is active and selected, matching its panel", () => {
        const active = tabs.filter((tab) => tab.classList.contains("active"));
        expect(active.length).toBe(1);

        tabs.forEach((tab) => {
            const panel = page.getElementById(tab.getAttribute("aria-controls"));
            const isActive = tab === active[0];

            expect(tab.getAttribute("aria-selected")).toBe(String(isActive));
            expect(panel.classList.contains("active")).toBe(isActive);
        });
    });
});

describe("header controls", () => {
    test.each([
        "connectButton",
        "disconnectButton",
        "pauseButton",
        "newDiagnosticSessionButton",
        "downloadLogButton",
        "importLogButton",
        "importLogFile",
        "themeToggle",
        "consoleDebug",
    ])("%s is inside the header controls", (id) => {
        expect(page.querySelector(`.header-controls #${id}`)).not.toBeNull();
    });
});

describe("footer controls", () => {
    const footer = new DOMParser().parseFromString(read("static/templates/footer.html"), "text/html");

    test.each(["zoomOutButton", "zoomResetButton", "zoomInButton"])("%s is in the footer's status line", (id) => {
        expect(footer.querySelector(`.communication-health-header .zoom-controls #${id}`)).not.toBeNull();
    });
});

describe("offline assets", () => {
    const css = read("static/styles/elements.css");

    test("fonts are bundled rather than loaded from a remote host", () => {
        expect(css).not.toMatch(/https?:\/\//);

        const fontFiles = [...css.matchAll(/url\("\.\.\/(fonts\/[^"]+)"\)/g)].map((match) => match[1]);
        expect(fontFiles.length).toBeGreaterThan(0);
        fontFiles.forEach((file) => expect(fs.existsSync(new URL(`static/${file}`, appRoot))).toBe(true));
    });
});
