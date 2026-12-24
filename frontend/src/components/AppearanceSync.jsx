import { useEffect } from "react";
import { useAuth } from "../context/hooks";
import { appearanceOf, applyAppearance, darkModeQuery, rememberAppearance } from "../lib/appearance";

// Keeps the page's colours in step with the user's settings and, on "Auto",
// with the device switching between light and dark.
export function AppearanceSync() {
    const { user } = useAuth();
    const { theme, accent, festive } = appearanceOf(user);
    const signedIn = Boolean(user);

    useEffect(() => {
        const appearance = { theme, accent, festive };
        applyAppearance(appearance);
        if (signedIn) rememberAppearance(appearance);

        if (theme !== "system") return;

        const query = darkModeQuery();
        const follow = () => applyAppearance(appearance);
        query?.addEventListener("change", follow);
        return () => query?.removeEventListener("change", follow);
    }, [theme, accent, festive, signedIn]);

    return null;
}
