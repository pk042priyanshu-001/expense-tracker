// One place for every call to the backend.
//
// VITE_API_URL is only needed when the API lives on a different site than the
// frontend. By default calls go to "/api" on the same site: in development
// Vite forwards them to the backend (see vite.config.js), and in production the
// host's rewrite rule does (see vercel.json / public/_redirects).
const BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

export class ApiError extends Error {
    constructor(message, status, details) {
        super(message);
        this.status = status;
        this.details = details || {};
    }
}

let unauthorizedHandler = null;

// Lets the auth layer react when a session expires mid-use.
export function onUnauthorized(handler) {
    unauthorizedHandler = handler;

    return () => {
        if (unauthorizedHandler === handler) {
            unauthorizedHandler = null;
        }
    };
}

async function request(method, path, body) {
    let response;

    try {
        response = await fetch(`${BASE_URL}${path}`, {
            method,
            // Send and receive the httpOnly session cookie.
            credentials: "include",
            headers: {
                // Required by the API's CSRF check for anything that changes data.
                "X-Requested-With": "fetch",
                ...(body !== undefined && { "Content-Type": "application/json" }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
    }

    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        if (response.status === 401 && !path.startsWith("/auth/")) {
            unauthorizedHandler?.();
        }

        throw new ApiError(
            data?.error || `Something went wrong (error ${response.status}).`,
            response.status,
            data?.details
        );
    }

    return data;
}

export const api = {
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body),
    put: (path, body) => request("PUT", path, body),
    patch: (path, body) => request("PATCH", path, body),
    delete: (path, body) => request("DELETE", path, body),
};
