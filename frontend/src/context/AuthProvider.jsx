import { useCallback, useEffect, useMemo, useState } from "react";
import { api, onUnauthorized } from "../api";
import { AuthContext } from "./hooks";

// Pauses between retries while the server wakes from sleep (about 2 minutes in total).
const WAKE_RETRY_DELAYS = [2000, 4000, 6000, 8000, 10000];

// status: "loading" while we ask the server who is signed in,
//         "offline" if the server couldn't be reached,
//         "ready" once we know (user may be null = signed out).
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [status, setStatus] = useState("loading");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;
        let timer;

        const check = (tries) => {
            api.get("/auth/me")
                .then((data) => {
                    if (active) {
                        setUser(data.user);
                        setStatus("ready");
                    }
                })
                .catch((error) => {
                    if (!active) return;

                    // Network error or 502/503/504: the sleeping Render server is
                    // probably still waking up (Netlify's proxy gives up before it
                    // does). Keep the loader up and try again.
                    const waking = error.status === 0 || error.status >= 500;

                    if (waking && tries < WAKE_RETRY_DELAYS.length) {
                        timer = setTimeout(() => check(tries + 1), WAKE_RETRY_DELAYS[tries]);
                        return;
                    }

                    setUser(null);
                    setStatus(error.status === 401 ? "ready" : "offline");
                });
        };

        check(0);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [attempt]);

    // Any API call answered with 401 means the session ended: show the login page.
    useEffect(() => onUnauthorized(() => setUser(null)), []);

    const retry = useCallback(() => {
        setStatus("loading");
        setAttempt((n) => n + 1);
    }, []);

    const login = useCallback(async (email, password) => {
        const data = await api.post("/auth/login", { email, password });
        setUser(data.user);
    }, []);

    const signup = useCallback(async (name, email, password) => {
        const data = await api.post("/auth/signup", { name, email, password });
        setUser(data.user);
    }, []);

    const logout = useCallback(async () => {
        try {
            await api.post("/auth/logout");
        } finally {
            setUser(null);
        }
    }, []);

    const value = useMemo(
        () => ({ user, status, setUser, login, signup, logout, retry }),
        [user, status, login, signup, logout, retry]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
