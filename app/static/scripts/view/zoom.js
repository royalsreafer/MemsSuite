export const ZOOM_STORAGE_KEY = "memssuite-zoom";

// 10% steps either side of 100%, ending at the 75% and 125% limits
export const ZOOM_LEVELS = [75, 80, 90, 100, 110, 120, 125];
export const DEFAULT_ZOOM = 100;

// scrolling this far with Ctrl held changes the zoom by one step: one notch of a
// mouse wheel, or a short trackpad pinch (which browsers report as Ctrl + scroll)
const WHEEL_STEP_DELTA = 50;
// a pause this long ends one scroll or pinch gesture
const WHEEL_GESTURE_GAP_MS = 400;

export function normaliseZoom(value) {
    const level = Number(value);
    return ZOOM_LEVELS.includes(level) ? level : DEFAULT_ZOOM;
}

// the next level in the given direction (+1 in, -1 out), staying within the limits
export function stepZoom(level, direction) {
    const index = ZOOM_LEVELS.indexOf(normaliseZoom(level));
    const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, index + Math.sign(direction)));
    return ZOOM_LEVELS[next];
}

// the zoom change a key press asks for: +1, -1, 0 to reset, or null if it is not a zoom shortcut
export function zoomShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return null;
    }
    // "=" is the unshifted "+" key; "_" the shifted "-" key
    if (event.key === "+" || event.key === "=") {
        return 1;
    }
    if (event.key === "-" || event.key === "_") {
        return -1;
    }
    if (event.key === "0") {
        return 0;
    }
    return null;
}

// The desktop app zooms its webview natively, as a browser would, so the gauges and
// charts are redrawn sharply at the new size. The web app cannot set the browser's
// zoom, so it scales the page with CSS instead.
export function createZoomApplier(win = window, doc = document) {
    const webview = win.__TAURI__?.webview?.getCurrentWebview?.();
    if (webview?.setZoom) {
        return (level) => webview.setZoom(level / 100).catch((error) => {
            console.warn(`unable to set the zoom to ${level}%`, error);
        });
    }
    return (level) => {
        doc.documentElement.style.zoom = level === DEFAULT_ZOOM ? "" : String(level / 100);
    };
}

// The CSS zoom factor the web app applies (1 at 100%, and always 1 in the desktop app,
// which zooms natively). Code that turns pointer coordinates into positions inside a
// zoomed page divides by this.
export function cssZoom(doc = document) {
    return Number(doc.documentElement.style.zoom) || 1;
}

function readZoom(storage) {
    try {
        return normaliseZoom(storage.getItem(ZOOM_STORAGE_KEY) ?? DEFAULT_ZOOM);
    } catch {
        return DEFAULT_ZOOM;
    }
}

function saveZoom(storage, level) {
    try {
        storage.setItem(ZOOM_STORAGE_KEY, String(level));
    } catch {
        // storage can be unavailable (private mode); the zoom still applies for this session
    }
}

function updateControls(doc, level, modifier) {
    const zoomOut = doc.getElementById("zoomOutButton");
    const zoomReset = doc.getElementById("zoomResetButton");
    const zoomIn = doc.getElementById("zoomInButton");

    if (zoomReset) {
        zoomReset.textContent = `${level}%`;
        zoomReset.setAttribute("aria-label", `Zoom ${level}%. Select to reset to ${DEFAULT_ZOOM}%.`);
        zoomReset.title = `Reset the zoom to ${DEFAULT_ZOOM}% (${modifier} + 0)`;
    }
    if (zoomOut) {
        zoomOut.disabled = level === ZOOM_LEVELS[0];
        zoomOut.title = `Zoom out (${modifier} + −)`;
    }
    if (zoomIn) {
        zoomIn.disabled = level === ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
        zoomIn.title = `Zoom in (${modifier} + +)`;
    }
}

// returns a function that sets the zoom level, so the controls and tests share one code path
export function initialiseZoom({
    doc = document,
    win = window,
    storage = window.localStorage,
    applyZoom = createZoomApplier(win, doc),
} = {}) {
    let level = readZoom(storage);
    const modifier = /mac/i.test(win.navigator?.platform ?? "") ? "⌘" : "Ctrl";

    function setZoom(value) {
        level = normaliseZoom(value);
        saveZoom(storage, level);
        applyZoom(level);
        updateControls(doc, level, modifier);
        return level;
    }

    doc.getElementById("zoomOutButton")?.addEventListener("click", () => setZoom(stepZoom(level, -1)));
    doc.getElementById("zoomResetButton")?.addEventListener("click", () => setZoom(DEFAULT_ZOOM));
    doc.getElementById("zoomInButton")?.addEventListener("click", () => setZoom(stepZoom(level, 1)));

    // take over the browser's own Ctrl + and Ctrl - so the two zooms don't stack
    doc.addEventListener("keydown", (event) => {
        const change = zoomShortcut(event);
        if (change === null) {
            return;
        }
        event.preventDefault();
        setZoom(change === 0 ? DEFAULT_ZOOM : stepZoom(level, change));
    });

    // Ctrl + scroll, and trackpad pinches; not passive, so the browser's own zoom can be prevented
    let wheelDelta = 0;
    let lastWheel = 0;
    win.addEventListener("wheel", (event) => {
        if (!event.ctrlKey) {
            return;
        }
        event.preventDefault();

        if (event.timeStamp - lastWheel > WHEEL_GESTURE_GAP_MS) {
            wheelDelta = 0;
        }
        lastWheel = event.timeStamp;
        // some browsers report wheel notches in lines rather than pixels
        wheelDelta += event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 40 : event.deltaY;

        if (Math.abs(wheelDelta) >= WHEEL_STEP_DELTA) {
            // scrolling up, or pinching out, zooms in
            setZoom(stepZoom(level, -Math.sign(wheelDelta)));
            wheelDelta = 0;
        }
    }, {passive: false});

    setZoom(level);
    return setZoom;
}
