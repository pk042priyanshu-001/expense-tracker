import { useCallback, useEffect, useMemo, useState } from "react";
import { api, onUnauthorized } from "../api";
import { AuthContext } from "./hooks";

// status: "loading" while we ask the server who is signed in,
//         "offline" if the server couldn't be reached,
//         "ready" once we know (user may be null = signed out).
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [status, setStatus] = useState("loading");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;

        api.get("/auth/me")
            .then((data) => {
                if (active) {
                    setUser(data.user);
                    setStatus("ready");
                }
            })
            .catch((error) => {
                if (active) {
                    setUser(null);
                    setStatus(error.status === 401 ? "ready" : "offline");
                }
            });

        return () => {
            active = false;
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
