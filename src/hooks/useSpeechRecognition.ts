"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

const subscribeNoop = () => () => {};

export type MicStatus =
  | "checking"
  | "ready"
  | "listening"
  | "unsupported"
  | "denied"
  | "no-mic"
  | "error";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onerror:
    | ((
        this: SpeechRecognitionInstance,
        ev: SpeechRecognitionErrorEventLike
      ) => void)
    | null;
  onresult:
    | ((
        this: SpeechRecognitionInstance,
        ev: SpeechRecognitionEventLike
      ) => void)
    | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseSpeechRecognitionOptions {
  lang?: string;
  onFinalTranscript: (chunk: string) => void;
}

export function useSpeechRecognition({
  lang = "en-US",
  onFinalTranscript,
}: UseSpeechRecognitionOptions) {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  const manualStopRef = useRef(false);

  const isSupported = useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getSpeechRecognitionCtor()),
    () => true
  );
  const [micStatus, setMicStatus] = useState<MicStatus>("ready");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    if (!isSupported) {
      return;
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          if (perm.state === "denied") {
            setMicStatus("denied");
            setMicError(
              "Microphone permission is blocked in your browser settings. Enable mic access or use text input."
            );
          }
          perm.onchange = () => {
            if (perm.state === "denied") {
              setMicStatus("denied");
            } else if (perm.state === "granted") {
              setMicError(null);
              setMicStatus((prev) => (prev === "denied" ? "ready" : prev));
            }
          };
        })
        .catch(() => {
          // Permissions API for microphone is not supported in all browsers
        });
    }

    return () => {
      manualStopRef.current = true;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, [isSupported]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    setInterimTranscript("");
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors if already ended
    }
    setMicStatus((prev) => (prev === "listening" ? "ready" : prev));
  }, []);

  const startListening = useCallback(async () => {
    setMicError(null);
    const Ctor = getSpeechRecognitionCtor();

    if (!Ctor) {
      setMicStatus("unsupported");
      setMicError(
        "Voice recognition is not supported in this browser. Please type your answer below."
      );
      return;
    }

    // Request explicit microphone permission before launching recognition
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        const errorName = err instanceof Error ? err.name : "";
        if (
          errorName === "NotFoundError" ||
          errorName === "DevicesNotFoundError"
        ) {
          setMicStatus("no-mic");
          setMicError(
            "No microphone was detected. Connect a microphone or use text input."
          );
        } else {
          setMicStatus("denied");
          setMicError(
            "Microphone permission denied. Allow microphone access in your browser or answer via text."
          );
        }
        return;
      }
    }

    try {
      recognitionRef.current?.abort();

      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;
      manualStopRef.current = false;

      recognition.onstart = () => {
        setMicStatus("listening");
        setMicError(null);
      };

      recognition.onresult = (event) => {
        let finalText = "";
        let interimText = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalText += text;
          } else {
            interimText += text;
          }
        }

        if (finalText.trim()) {
          onFinalRef.current(finalText.trim());
        }
        setInterimTranscript(interimText.trim());
      };

      recognition.onerror = (event) => {
        if (event.error === "aborted" && manualStopRef.current) {
          return;
        }
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicStatus("denied");
          setMicError(
            "Microphone access was blocked. Allow microphone permission or type your answer."
          );
          return;
        }
        if (event.error === "audio-capture") {
          setMicStatus("no-mic");
          setMicError(
            "No active microphone found. Check your audio input device or switch to text."
          );
          return;
        }
        if (event.error === "no-speech") {
          setMicError("No speech detected. Speak clearly or switch to text.");
          return;
        }

        setMicStatus("error");
        setMicError(
          `Voice recognition error (${event.error}). You can continue by typing your answer.`
        );
      };

      recognition.onend = () => {
        setInterimTranscript("");
        setMicStatus((prev) =>
          prev === "listening" ? "ready" : prev
        );
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setMicStatus("error");
      setMicError(
        "Unable to start voice recognition. Please type your answer below."
      );
    }
  }, [lang]);

  const effectiveMicStatus: MicStatus = isSupported ? micStatus : "unsupported";

  return {
    isSupported,
    micStatus: effectiveMicStatus,
    isListening: effectiveMicStatus === "listening",
    interimTranscript,
    micError,
    clearMicError: () => setMicError(null),
    startListening,
    stopListening,
  };
}
