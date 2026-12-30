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
  | "muted"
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
  maxAlternatives: number;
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

function isSecureAudioContext(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.isSecureContext ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  );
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
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  const manualStopRef = useRef(false);
  const isStartingRef = useRef(false);
  const isMutedRef = useRef(false);
  const interimRef = useRef("");
  const restartTimerRef = useRef<number | null>(null);
  const fatalErrorRef = useRef(false);
  const startRecognitionRef = useRef<() => void>(() => {});

  const isSupported = useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getSpeechRecognitionCtor()),
    () => true
  );
  const isSecure = useSyncExternalStore(
    subscribeNoop,
    () => isSecureAudioContext(),
    () => true
  );

  const [micStatus, setMicStatus] = useState<MicStatus>("ready");
  const [hasMicDevice, setHasMicDevice] = useState<boolean>(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const flushInterimToFinal = useCallback(() => {
    const pending = interimRef.current.trim();
    if (pending) {
      interimRef.current = "";
      setInterimTranscript("");
      onFinalRef.current(pending);
    }
  }, []);

  const detectAudioInputDevices = useCallback(async (): Promise<boolean> => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return true;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === "audioinput");
      const available = audioInputs.length > 0;
      setHasMicDevice(available);
      if (!available) {
        setMicStatus("no-mic");
        setMicError(
          "No microphone device detected. Connect a microphone or switch to Text Input."
        );
      } else {
        setMicStatus((prev) => (prev === "no-mic" ? "ready" : prev));
      }
      return available;
    } catch {
      return true;
    }
  }, []);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    isMutedRef.current = false;
    isStartingRef.current = false;
    clearRestartTimer();
    flushInterimToFinal();

    try {
      recognitionRef.current?.stop();
    } catch {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore stop/abort errors
      }
    }
    recognitionRef.current = null;
    releaseMediaStream();

    setMicStatus((prev) =>
      prev === "listening" || prev === "muted" ? "ready" : prev
    );
  }, [clearRestartTimer, flushInterimToFinal, releaseMediaStream]);

  // Monitor permissions and device hotplug/unplug
  useEffect(() => {
    if (!isSupported || !isSecure) {
      return;
    }

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const available = devices.some((d) => d.kind === "audioinput");
          setHasMicDevice(available);
          if (!available) {
            setMicStatus("no-mic");
            setMicError(
              "No microphone device detected. Connect a microphone or switch to Text Input."
            );
          }
        })
        .catch(() => {
          // Ignore enumerateDevices errors on initial mount
        });
    }

    const handleDeviceChange = () => {
      void detectAudioInputDevices().then((available) => {
        if (!available && !manualStopRef.current) {
          stopListening();
        }
      });
    };

    navigator.mediaDevices?.addEventListener?.(
      "devicechange",
      handleDeviceChange
    );

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          if (perm.state === "denied") {
            setMicStatus("denied");
            setMicError(
              "Microphone permission is blocked in your browser. Click the site lock/tune icon in the address bar to allow Microphone, then retry."
            );
          }
          perm.onchange = () => {
            if (perm.state === "denied") {
              stopListening();
              setMicStatus("denied");
              setMicError(
                "Microphone permission was revoked. Allow Microphone in browser settings or use Text Input."
              );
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
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        handleDeviceChange
      );
      manualStopRef.current = true;
      clearRestartTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
      releaseMediaStream();
    };
  }, [
    isSupported,
    isSecure,
    detectAudioInputDevices,
    stopListening,
    clearRestartTimer,
    releaseMediaStream,
  ]);

  const startRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicStatus("unsupported");
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore prior instance abort errors
    }

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = lang;
    fatalErrorRef.current = false;

    recognition.onstart = () => {
      isStartingRef.current = false;
      setMicStatus(isMutedRef.current ? "muted" : "listening");
      setMicError(null);
    };

    recognition.onresult = (event) => {
      if (isMutedRef.current) {
        return;
      }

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
        interimRef.current = "";
        onFinalRef.current(finalText.trim());
      }

      const trimmedInterim = interimText.trim();
      interimRef.current = trimmedInterim;
      setInterimTranscript(trimmedInterim);
    };

    recognition.onerror = (event) => {
      isStartingRef.current = false;

      if (event.error === "aborted" && manualStopRef.current) {
        return;
      }

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        fatalErrorRef.current = true;
        manualStopRef.current = true;
        releaseMediaStream();
        setMicStatus("denied");
        setMicError(
          "Microphone access was blocked. Allow microphone permission in your browser address bar or use Text Input."
        );
        return;
      }

      if (event.error === "audio-capture") {
        fatalErrorRef.current = true;
        manualStopRef.current = true;
        releaseMediaStream();
        setMicStatus("no-mic");
        setMicError(
          "No active microphone found or it is in use by another app. Check your audio device or switch to Text Input."
        );
        return;
      }

      if (event.error === "no-speech") {
        // Non-fatal: browser ends recognition after silence; onend will auto-resume
        return;
      }

      if (event.error === "network") {
        fatalErrorRef.current = true;
        manualStopRef.current = true;
        releaseMediaStream();
        setMicStatus("error");
        setMicError(
          "Speech recognition network error. Check your internet connection or switch to Text Input."
        );
        return;
      }

      fatalErrorRef.current = true;
      manualStopRef.current = true;
      releaseMediaStream();
      setMicStatus("error");
      setMicError(
        `Voice recognition error (${event.error}). You can continue by typing your answer.`
      );
    };

    recognition.onend = () => {
      isStartingRef.current = false;
      flushInterimToFinal();

      // Auto-restart continuous speech recognition if browser ended it during natural pauses
      if (
        !manualStopRef.current &&
        !fatalErrorRef.current &&
        !isMutedRef.current
      ) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          if (!manualStopRef.current && !isMutedRef.current) {
            startRecognitionRef.current();
          }
        }, 200);
        return;
      }

      if (!fatalErrorRef.current) {
        setMicStatus(isMutedRef.current ? "muted" : "ready");
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [lang, clearRestartTimer, flushInterimToFinal, releaseMediaStream]);

  useEffect(() => {
    startRecognitionRef.current = startRecognitionInstance;
  }, [startRecognitionInstance]);

  const startListening = useCallback(async () => {
    if (
      isStartingRef.current ||
      micStatus === "listening" ||
      micStatus === "checking"
    ) {
      return;
    }

    setMicError(null);
    const Ctor = getSpeechRecognitionCtor();

    if (!Ctor) {
      setMicStatus("unsupported");
      setMicError(
        "Voice recognition is not supported in this browser. Use Google Chrome or Microsoft Edge, or type your answer below."
      );
      return;
    }

    if (!isSecureAudioContext()) {
      setMicStatus("error");
      setMicError(
        "Microphone access requires HTTPS. Please open MockMate on an HTTPS URL."
      );
      return;
    }

    isStartingRef.current = true;
    setMicStatus("checking");

    const hasDevices = await detectAudioInputDevices();
    if (!hasDevices) {
      isStartingRef.current = false;
      return;
    }

    // Acquire and hold a single clean mic stream while verifying permission;
    // release any previous stream first to prevent duplicates.
    releaseMediaStream();
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        // Detect if the user unplugs the active microphone mid-session
        stream.getAudioTracks().forEach((track) => {
          track.onended = () => {
            if (!manualStopRef.current) {
              stopListening();
              setMicStatus("no-mic");
              setMicError(
                "Microphone was disconnected. Reconnect your microphone or continue with Text Input."
              );
            }
          };
        });
      } catch (err) {
        isStartingRef.current = false;
        const errorName = err instanceof Error ? err.name : "";
        if (
          errorName === "NotFoundError" ||
          errorName === "DevicesNotFoundError"
        ) {
          setMicStatus("no-mic");
          setMicError(
            "No microphone was detected. Connect a microphone or use Text Input."
          );
        } else if (
          errorName === "NotReadableError" ||
          errorName === "TrackStartError"
        ) {
          setMicStatus("error");
          setMicError(
            "Your microphone is busy or used by another application. Close other audio apps or switch to Text Input."
          );
        } else {
          setMicStatus("denied");
          setMicError(
            "Microphone permission denied. Allow microphone access in your browser settings or answer via Text Input."
          );
        }
        return;
      }
    }

    try {
      manualStopRef.current = false;
      isMutedRef.current = false;
      startRecognitionInstance();
    } catch {
      isStartingRef.current = false;
      releaseMediaStream();
      setMicStatus("error");
      setMicError(
        "Unable to start voice recognition. Please type your answer below."
      );
    }
  }, [
    micStatus,
    detectAudioInputDevices,
    releaseMediaStream,
    stopListening,
    startRecognitionInstance,
  ]);

  const toggleMute = useCallback(() => {
    if (micStatus !== "listening" && micStatus !== "muted") {
      return;
    }

    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;

    // Mute underlying MediaStream audio tracks
    mediaStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    if (nextMuted) {
      flushInterimToFinal();
      clearRestartTimer();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setMicStatus("muted");
    } else {
      setMicStatus("listening");
      startRecognitionInstance();
    }
  }, [
    micStatus,
    flushInterimToFinal,
    clearRestartTimer,
    startRecognitionInstance,
  ]);

  const effectiveMicStatus: MicStatus = !isSupported
    ? "unsupported"
    : !isSecure
      ? "error"
      : micStatus;

  const effectiveMicError = !isSecure
    ? "Microphone access requires a secure HTTPS connection. Please open MockMate over HTTPS."
    : micError;

  return {
    isSupported,
    hasMicDevice,
    micStatus: effectiveMicStatus,
    isListening: effectiveMicStatus === "listening",
    isMuted: effectiveMicStatus === "muted",
    interimTranscript,
    micError: effectiveMicError,
    clearMicError: () => setMicError(null),
    startListening,
    stopListening,
    toggleMute,
  };
}
