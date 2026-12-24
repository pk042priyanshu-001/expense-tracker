// Light / dark / follow-the-device and the accent colour.
//
// The choice is saved to the user's account (so it follows them between
// devices) and also remembered in this browser, so index.html can apply it
// before the page draws: no white flash for dark-mode users.

export const THEMES = [
    { id: "system", label: "Auto" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
];

export const ACCENTS = [
    { id: "purple", label: "Purple", swatch: "#6d4aff" },
    { id: "blue", label: "Blue", swatch: "#2563eb" },
    { id: "teal", label: "Teal", swatch: "#0d8a8a" },
    { id: "pink", label: "Pink", swatch: "#d6336c" },
    { id: "orange", label: "Orange", swatch: "#e8590c" },
];

export const DEFAULT_APPEARANCE = { theme: "system", accent: "purple", festive: true };

const STORAGE_KEY = "expensely-appearance";

export const darkModeQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function resolveTheme(theme) {
    return theme === "dark" || (theme === "system" && darkModeQuery()?.matches) ? "dark" : "light";
}

export function applyAppearance({ theme, accent }) {
    const root = document.documentElement;
    root.dataset.theme = resolveTheme(theme);
    root.dataset.accent = ACCENTS.some((a) => a.id === accent) ? accent : "purple";

    // Colour of the phone's browser bar.
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", root.dataset.theme === "dark" ? "#0a0c11" : "#111827");
}

export function savedAppearance() {
    try {
        return { ...DEFAULT_APPEARANCE, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
    } catch {
        return DEFAULT_APPEARANCE;
    }
}

export function rememberAppearance(appearance) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {
        // Private browsing or storage full: the account still has the choice.
    }
}

// The signed-in user's choice, or the last one used in this browser.
export function appearanceOf(user) {
    if (!user) return savedAppearance();
    return { theme: user.theme || "system", accent: user.accent || "purple", festive: user.festive !== false };
}
