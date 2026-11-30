import {
    THEME_CHANGE_EVENT,
    THEME_STORAGE_KEY,
    initialiseTheme,
    nextPreference,
    normalisePreference,
    resolveTheme,
} from "./theme.js";

function createMediaQuery(matches) {
    const listeners = [];
    return {
        matches,
        addEventListener: (type, listener) => listeners.push(listener),
        change(value) {
            this.matches = value;
            listeners.forEach((listener) => listener());
        },
    };
}

function createStorage(initial = {}) {
    const values = {...initial};
    return {
        getItem: (key) => values[key] ?? null,
        setItem: (key, value) => {
            values[key] = value;
        },
    };
}

beforeEach(() => {
    document.documentElement.removeAttribute("data-bs-theme");
    document.body.innerHTML = '<button id="themeToggle" type="button"></button>';
});

describe("theme preference", () => {
    test("unknown values fall back to auto", () => {
        expect(normalisePreference("purple")).toBe("auto");
        expect(normalisePreference(null)).toBe("auto");
    });

    test("cycles auto, light, dark", () => {
        expect(["auto", "light", "dark"].map(nextPreference)).toEqual(["light", "dark", "auto"]);
    });

    test("auto follows the system, explicit choices do not", () => {
        expect(resolveTheme("auto", true)).toBe("dark");
        expect(resolveTheme("auto", false)).toBe("light");
        expect(resolveTheme("light", true)).toBe("light");
        expect(resolveTheme("dark", false)).toBe("dark");
    });
});

describe("initialiseTheme", () => {
    test("uses the system theme when nothing is stored", () => {
        initialiseTheme({storage: createStorage(), mediaQuery: createMediaQuery(true)});

        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("dark");
        expect(document.getElementById("themeToggle").dataset.themePreference).toBe("auto");
    });

    test("a stored choice overrides the system theme", () => {
        const storage = createStorage({[THEME_STORAGE_KEY]: "light"});
        initialiseTheme({storage, mediaQuery: createMediaQuery(true)});

        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("light");
    });

    test("the toggle cycles the preference, saves it and announces the change", () => {
        const storage = createStorage();
        const changes = [];
        document.addEventListener(THEME_CHANGE_EVENT, (event) => changes.push(event.detail.theme));
        initialiseTheme({storage, mediaQuery: createMediaQuery(false)});

        document.getElementById("themeToggle").click();
        expect(storage.getItem(THEME_STORAGE_KEY)).toBe("light");

        document.getElementById("themeToggle").click();
        expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");
        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("dark");
        expect(changes).toEqual(["dark"]);
    });

    test("auto follows later system changes", () => {
        const mediaQuery = createMediaQuery(false);
        initialiseTheme({storage: createStorage(), mediaQuery});

        mediaQuery.change(true);

        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("dark");
    });

    test("an explicit choice ignores system changes", () => {
        const mediaQuery = createMediaQuery(false);
        initialiseTheme({storage: createStorage({[THEME_STORAGE_KEY]: "light"}), mediaQuery});

        mediaQuery.change(true);

        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("light");
    });

    test("unavailable storage does not break the toggle", () => {
        const storage = {
            getItem: () => {
                throw new Error("blocked");
            },
            setItem: () => {
                throw new Error("blocked");
            },
        };
        initialiseTheme({storage, mediaQuery: createMediaQuery(false)});

        expect(() => document.getElementById("themeToggle").click()).not.toThrow();
        expect(document.documentElement.getAttribute("data-bs-theme")).toBe("light");
    });
});
