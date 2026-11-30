export const THEME_STORAGE_KEY = "memssuite-theme";
export const THEME_CHANGE_EVENT = "themechange";

const preferences = ["auto", "light", "dark"];
const labels = {
    auto: "Auto",
    light: "Light",
    dark: "Dark",
};
const glyphs = {
    auto: "\u25D1",
    light: "\u2600",
    dark: "\u263E",
};

export function normalisePreference(value) {
    return preferences.includes(value) ? value : "auto";
}

export function nextPreference(preference) {
    return preferences[(preferences.indexOf(normalisePreference(preference)) + 1) % preferences.length];
}

export function resolveTheme(preference, systemPrefersDark) {
    const normalised = normalisePreference(preference);
    if (normalised === "auto") {
        return systemPrefersDark ? "dark" : "light";
    }
    return normalised;
}

export function getCurrentTheme(doc = document) {
    return doc.documentElement.getAttribute("data-bs-theme") === "dark" ? "dark" : "light";
}

function readPreference(storage) {
    try {
        return normalisePreference(storage.getItem(THEME_STORAGE_KEY));
    } catch {
        return "auto";
    }
}

function savePreference(storage, preference) {
    try {
        storage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
        // storage can be unavailable (private mode); the theme still applies for this session
    }
}

function updateToggle(doc, preference, theme) {
    const toggle = doc.getElementById("themeToggle");
    if (toggle === null) {
        return;
    }

    toggle.textContent = `${glyphs[preference]} ${labels[preference]}`;
    toggle.dataset.themePreference = preference;
    toggle.setAttribute("aria-label", `Colour theme: ${labels[preference]} (currently ${theme}). Select to change.`);
}

// returns a function that changes the preference, so the toggle and tests share one code path
export function initialiseTheme({
    doc = document,
    storage = window.localStorage,
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)"),
} = {}) {
    let preference = readPreference(storage);

    function apply() {
        const theme = resolveTheme(preference, mediaQuery.matches);
        const changed = getCurrentTheme(doc) !== theme;

        doc.documentElement.setAttribute("data-bs-theme", theme);
        updateToggle(doc, preference, theme);

        if (changed) {
            doc.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, {detail: {theme, preference}}));
        }
    }

    function setPreference(value) {
        preference = normalisePreference(value);
        savePreference(storage, preference);
        apply();
    }

    doc.getElementById("themeToggle")?.addEventListener("click", () => setPreference(nextPreference(preference)));
    mediaQuery.addEventListener("change", apply);

    apply();
    return setPreference;
}
