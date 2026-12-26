import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_RECORDING_SECONDS } from "./audio";
import { startListening } from "./liveVoice";

const IDLE = { status: "idle", text: "", captions: false, seconds: 0 };

// The microphone for a component. status: idle | starting | listening | finishing.
//   getSession  live captions (see liveVoice.js), or null when they're off
//   needsCaptions  give up if the captions fail (when there's no use for the
//               recording on its own)
//   onStop      called with the listening session when the user stops, or when
//               time runs out; the microphone stays "finishing" until it's done
//   onError     called with a message to show
// The microphone is switched off if the component goes away.
export function useVoice({ getSession, needsCaptions = false, onStop, onError }) {
    const [state, setState] = useState(IDLE);
    const session = useRef(null);
    // Goes up on every start and cancel, so a late answer can tell it's too late.
    const turn = useRef(0);
    const handlers = useRef({ onStop, onError });

    useEffect(() => {
        handlers.current = { onStop, onError };
    });

    const cancel = useCallback(() => {
        turn.current += 1;
        session.current?.cancel();
        session.current = null;
        setState(IDLE);
    }, []);

    useEffect(
        () => () => {
            turn.current += 1;
            session.current?.cancel();
        },
        []
    );

    const start = useCallback(async () => {
        const mine = ++turn.current;
        const current = () => turn.current === mine;
        setState({ ...IDLE, status: "starting", captions: Boolean(getSession) });

        try {
            const started = await startListening({
                getSession,
                onText: (text) => current() && setState((s) => ({ ...s, text })),
                onFailed: () => {
                    if (!current()) return;

                    if (needsCaptions) {
                        cancel();
                        handlers.current.onError("Voice isn't available right now. Please type your question.");
                    } else {
                        setState((s) => ({ ...s, captions: false }));
                    }
                },
            });

            if (!current()) {
                started.cancel();
                return;
            }

            session.current = started;
            setState((s) => ({ ...s, status: "listening" }));
        } catch (error) {
            if (current()) {
                setState(IDLE);
                handlers.current.onError(error.message);
            }
        }
    }, [getSession, needsCaptions, cancel]);

    const stop = useCallback(async () => {
        const finished = session.current;
        if (!finished) return;

        const mine = turn.current;
        session.current = null;
        setState((s) => ({ ...s, status: "finishing" }));

        try {
            await handlers.current.onStop(finished);
        } catch (error) {
            if (turn.current === mine) handlers.current.onError(error.message);
        }

        if (turn.current === mine) setState(IDLE);
    }, []);

    // Counts the seconds and stops by itself at the limit.
    useEffect(() => {
        if (state.status !== "listening") return undefined;

        const timer = setTimeout(() => {
            if (state.seconds + 1 >= MAX_RECORDING_SECONDS) stop();
            else setState((s) => ({ ...s, seconds: s.seconds + 1 }));
        }, 1000);

        return () => clearTimeout(timer);
    }, [state.status, state.seconds, stop]);

    return { ...state, start, stop, cancel };
}
