import {
    DEFAULT_ZOOM,
    ZOOM_LEVELS,
    ZOOM_STORAGE_KEY,
    createZoomApplier,
    initialiseZoom,
    normaliseZoom,
    stepZoom,
    zoomShortcut,
} from "./zoom.js";

function createStorage(initial = {}) {
    const values = {...initial};
    return {
        getItem: (key) => values[key] ?? null,
        setItem: (key, value) => {
            values[key] = value;
        },
    };
}

// a fresh document and window per test, so keyboard and wheel listeners don't pile up
function createPage() {
    const doc = document.implementation.createHTMLDocument("zoom");
    doc.body.innerHTML = `
        <button id="zoomOutButton" type="button"></button>
        <button id="zoomResetButton" type="button"></button>
        <button id="zoomInButton" type="button"></button>`;
    const win = new EventTarget();
    win.navigator = {platform: "Win32"};
    return {doc, win};
}

function start({stored, platform} = {}) {
    const {doc, win} = createPage();
    if (platform) {
        win.navigator.platform = platform;
    }
    const storage = createStorage(stored === undefined ? {} : {[ZOOM_STORAGE_KEY]: stored});
    const applied = [];
    const setZoom = initialiseZoom({doc, win, storage, applyZoom: (level) => applied.push(level)});
    const button = (id) => doc.getElementById(id);
    return {doc, win, storage, applied, setZoom, button};
}

function key(doc, init) {
    const event = new KeyboardEvent("keydown", {cancelable: true, ...init});
    doc.dispatchEvent(event);
    return event;
}

function wheel(win, init) {
    const event = new WheelEvent("wheel", {cancelable: true, ...init});
    win.dispatchEvent(event);
    return event;
}

describe("zoom levels", () => {
    test("run from 75% to 125% in 10% steps around 100%", () => {
        expect(ZOOM_LEVELS).toEqual([75, 80, 90, 100, 110, 120, 125]);
    });

    test("unknown values fall back to 100%", () => {
        expect(normaliseZoom("150")).toBe(DEFAULT_ZOOM);
        expect(normaliseZoom(null)).toBe(DEFAULT_ZOOM);
        expect(normaliseZoom("110")).toBe(110);
    });

    test("stepping stops at the limits", () => {
        expect([100, 110, 120, 125].map((level) => stepZoom(level, 1))).toEqual([110, 120, 125, 125]);
        expect([100, 90, 80, 75].map((level) => stepZoom(level, -1))).toEqual([90, 80, 75, 75]);
    });
});

describe("zoom shortcuts", () => {
    test.each([
        [{ctrlKey: true, key: "="}, 1],
        [{ctrlKey: true, key: "+"}, 1],
        [{metaKey: true, key: "-"}, -1],
        [{ctrlKey: true, key: "_"}, -1],
        [{ctrlKey: true, key: "0"}, 0],
    ])("%o changes the zoom by %d", (init, change) => {
        expect(zoomShortcut(init)).toBe(change);
    });

    test.each([
        [{key: "+"}],
        [{ctrlKey: true, key: "a"}],
        [{ctrlKey: true, altKey: true, key: "+"}],
    ])("%o is not a zoom shortcut", (init) => {
        expect(zoomShortcut(init)).toBeNull();
    });
});

describe("initialiseZoom", () => {
    test("starts at 100% when nothing is stored", () => {
        const {applied, button} = start();

        expect(applied).toEqual([100]);
        expect(button("zoomResetButton").textContent).toBe("100%");
    });

    test("restores a stored zoom, ignoring invalid values", () => {
        expect(start({stored: "120"}).applied).toEqual([120]);
        expect(start({stored: "300"}).applied).toEqual([100]);
    });

    test("the buttons step the zoom, save it and stop at the limits", () => {
        const {storage, button} = start({stored: "110"});

        button("zoomInButton").click();
        button("zoomInButton").click();
        expect(storage.getItem(ZOOM_STORAGE_KEY)).toBe("125");
        expect(button("zoomResetButton").textContent).toBe("125%");
        expect(button("zoomInButton").disabled).toBe(true);

        button("zoomResetButton").click();
        expect(storage.getItem(ZOOM_STORAGE_KEY)).toBe("100");

        for (let i = 0; i < 4; i++) {
            button("zoomOutButton").click();
        }
        expect(button("zoomResetButton").textContent).toBe("75%");
        expect(button("zoomOutButton").disabled).toBe(true);
        expect(button("zoomInButton").disabled).toBe(false);
    });

    test("keyboard shortcuts replace the browser's own zoom", () => {
        const {doc, applied} = start();

        const zoomIn = key(doc, {ctrlKey: true, key: "="});
        key(doc, {ctrlKey: true, key: "="});
        key(doc, {ctrlKey: true, key: "0"});
        key(doc, {ctrlKey: true, key: "-"});
        const typing = key(doc, {key: "-"});

        expect(zoomIn.defaultPrevented).toBe(true);
        expect(typing.defaultPrevented).toBe(false);
        expect(applied).toEqual([100, 110, 120, 100, 90]);
    });

    test("Ctrl + scroll zooms one step per wheel notch", () => {
        const {win, applied} = start();

        const up = wheel(win, {ctrlKey: true, deltaY: -100});
        wheel(win, {ctrlKey: true, deltaY: 100});
        wheel(win, {ctrlKey: true, deltaY: 100});

        expect(up.defaultPrevented).toBe(true);
        expect(applied).toEqual([100, 110, 100, 90]);
    });

    test("a trackpad pinch zooms once its small movements add up to a step", () => {
        const {win, applied} = start();

        for (let i = 0; i < 4; i++) {
            wheel(win, {ctrlKey: true, deltaY: -10});
        }
        expect(applied).toEqual([100]);

        wheel(win, {ctrlKey: true, deltaY: -10});
        expect(applied).toEqual([100, 110]);
    });

    test("wheel notches reported in lines count as one step each", () => {
        const {win, applied} = start();

        wheel(win, {ctrlKey: true, deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE});

        expect(applied).toEqual([100, 90]);
    });

    test("scrolling without Ctrl is left alone", () => {
        const {win, applied} = start();

        const event = wheel(win, {deltaY: 100});

        expect(event.defaultPrevented).toBe(false);
        expect(applied).toEqual([100]);
    });

    test("button tooltips name the Mac shortcut key on a Mac", () => {
        expect(start().button("zoomInButton").title).toBe("Zoom in (Ctrl + +)");
        expect(start({platform: "MacIntel"}).button("zoomInButton").title).toBe("Zoom in (⌘ + +)");
    });

    test("unavailable storage does not break the controls", () => {
        const {doc, win} = createPage();
        const blocked = () => {
            throw new Error("blocked");
        };
        const applied = [];
        initialiseZoom({doc, win, storage: {getItem: blocked, setItem: blocked}, applyZoom: (level) => applied.push(level)});

        expect(() => doc.getElementById("zoomInButton").click()).not.toThrow();
        expect(applied).toEqual([100, 110]);
    });
});

describe("createZoomApplier", () => {
    test("the desktop app zooms its webview natively", async () => {
        const calls = [];
        const win = {
            __TAURI__: {webview: {getCurrentWebview: () => ({setZoom: async (factor) => calls.push(factor)})}},
        };
        const doc = document.implementation.createHTMLDocument("zoom");

        await createZoomApplier(win, doc)(125);

        expect(calls).toEqual([1.25]);
        // no CSS zoom on top of the native one (jsdom doesn't know `zoom`, so it reads undefined)
        expect(doc.documentElement.style.zoom || "").toBe("");
    });

    test("the web app scales the page with CSS, clearing it at 100%", () => {
        const doc = document.implementation.createHTMLDocument("zoom");
        const apply = createZoomApplier({}, doc);

        apply(80);
        expect(doc.documentElement.style.zoom).toBe("0.8");

        apply(100);
        expect(doc.documentElement.style.zoom).toBe("");
    });
});
