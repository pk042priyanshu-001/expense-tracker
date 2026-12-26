// A note in this browser that someone is signed in here. The session cookie
// itself can't be read by JavaScript, so this is what lets visitors see the
// landing and sign-in pages straight away instead of waiting for the server.
// It's only a hint: the server still decides who is signed in.
const STORAGE_KEY = "expensely-signed-in";

export function maybeSignedIn() {
    try {
        return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return true; // can't tell, so wait for the server
    }
}

export function rememberSignedIn(signedIn) {
    try {
        if (signedIn) localStorage.setItem(STORAGE_KEY, "1");
        else localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Storage blocked: the app still works, it just waits for the server.
    }
}
