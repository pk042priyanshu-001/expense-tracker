import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { todayISO } from "../lib/format";
import { AiContext } from "./hooks";

// How many earlier questions and answers are sent along, so follow-ups like
// "and last month?" make sense. Must not exceed the API's limit (6).
const HISTORY_TURNS = 6;

// The AI features: whether they're switched on, how many requests are left
// today, and the "Ask" conversation (kept here so it survives page changes).
export function AiProvider({ children }) {
    const [status, setStatus] = useState({ loaded: false, enabled: false, captions: false, limit: 0, remaining: 0 });
    const [conversation, setConversation] = useState([]);
    // The latest conversation, for callbacks that shouldn't re-create on every change.
    const conversationRef = useRef(conversation);
    const nextId = useRef(1);

    useEffect(() => {
        conversationRef.current = conversation;
    }, [conversation]);

    const refreshStatus = useCallback(() => {
        return api
            .get("/ai/status")
            .then((data) => setStatus({ loaded: true, ...data }))
            .catch(() => setStatus((current) => ({ ...current, loaded: true })));
    }, []);

    useEffect(() => {
        refreshStatus();
    }, [refreshStatus]);

    // Every AI call goes through here so the "requests left" count stays right.
    const run = useCallback(
        async (path, body) => {
            try {
                const result = await api.post(path, { ...body, today: todayISO() });
                setStatus((current) => ({ ...current, remaining: Math.max(current.remaining - 1, 0) }));
                return result;
            } catch (error) {
                refreshStatus();
                throw error;
            }
        },
        [refreshStatus]
    );

    const draftsFromText = useCallback((text) => run("/ai/parse", { text }), [run]);
    // note: a recording from lib/liveVoice.js; text: anything already typed.
    const draftsFromVoice = useCallback(
        ({ base64, mimeType }, text) => run("/ai/parse-voice", { audio: base64, mimeType, text }),
        [run]
    );
    const captionSession = useCallback((details) => api.post("/ai/captions", details), []);

    // Photos go through bill scanning (one entry per photo), which has its own daily limit.
    const draftsFromReceipt = useCallback(async ({ base64, mimeType }) => {
        const result = await api.post("/scan", { kind: "expense", image: base64, mimeType, today: todayISO() });
        const { kind, amount, date, description, category } = result;
        return { drafts: [{ kind, amount, date, description: description || "", category: category || "Other" }], note: null };
    }, []);

    const updateTurn = useCallback((id, changes) => {
        setConversation((current) => current.map((turn) => (turn.id === id ? { ...turn, ...changes } : turn)));
    }, []);

    const ask = useCallback(
        async (question) => {
            const history = conversationRef.current
                .filter((turn) => turn.status === "done")
                .slice(-HISTORY_TURNS)
                .map((turn) => ({ question: turn.question, answer: turn.answer }));

            const id = nextId.current++;
            setConversation((current) => [...current, { id, question, status: "loading" }]);

            try {
                const result = await run("/ai/ask", { question, history });
                updateTurn(id, { status: "done", fresh: true, ...result });
            } catch (error) {
                updateTurn(id, { status: "error", error: error.message });
            }
        },
        [run, updateTurn]
    );

    // Asks a failed question again, in the same place in the conversation.
    const retry = useCallback(
        (id) => {
            const turn = conversationRef.current.find((t) => t.id === id);

            if (turn) {
                setConversation((current) => current.filter((t) => t.id !== id));
                ask(turn.question);
            }
        },
        [ask]
    );

    const markSeen = useCallback((id) => updateTurn(id, { fresh: false }), [updateTurn]);
    const clearConversation = useCallback(() => setConversation([]), []);

    const value = useMemo(
        () => ({
            status,
            conversation,
            draftsFromText,
            draftsFromVoice,
            captionSession,
            draftsFromReceipt,
            ask,
            retry,
            markSeen,
            clearConversation,
        }),
        [status, conversation, draftsFromText, draftsFromVoice, captionSession, draftsFromReceipt, ask, retry, markSeen, clearConversation]
    );

    return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}
