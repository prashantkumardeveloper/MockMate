"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Keyboard,
  Mic,
  MicOff,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { InterviewReportView } from "@/components/interview/InterviewReportView";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Textarea";
import { useSpeechRecognition, type MicStatus } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { cn, formatDuration } from "@/lib/utils";
import type { SerializedInterview } from "@/types";

interface InterviewSessionViewProps {
  initialInterview: SerializedInterview;
}

function getMicBadgeProps(status: MicStatus): {
  label: string;
  variant: "default" | "accent" | "success" | "warning" | "danger";
} {
  switch (status) {
    case "listening":
      return { label: "Listening", variant: "success" };
    case "muted":
      return { label: "Mic Muted", variant: "warning" };
    case "ready":
      return { label: "Mic Ready", variant: "accent" };
    case "denied":
      return { label: "Mic Permission Denied", variant: "danger" };
    case "no-mic":
      return { label: "No Microphone Found", variant: "warning" };
    case "unsupported":
      return { label: "Voice Unsupported", variant: "warning" };
    case "error":
      return { label: "Mic Error", variant: "danger" };
    default:
      return { label: "Checking Mic...", variant: "default" };
  }
}

export function InterviewSessionView({
  initialInterview,
}: InterviewSessionViewProps) {
  const router = useRouter();
  const [interview, setInterview] =
    useState<SerializedInterview>(initialInterview);
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const firstUnanswered = initialInterview.questions.findIndex(
      (q) => !q.userAnswer?.trim()
    );
    if (firstUnanswered >= 0) return firstUnanswered;
    return Math.max(0, initialInterview.questions.length - 1);
  });

  const currentQuestion = interview.questions[activeIndex];

  const [draftAnswer, setDraftAnswer] = useState<string>(
    currentQuestion?.userAnswer ?? ""
  );
  const [inputMode, setInputMode] = useState<"voice" | "text">(
    initialInterview.mode === "text" ? "text" : "voice"
  );
  const [usedVoiceForCurrent, setUsedVoiceForCurrent] = useState<boolean>(
    currentQuestion?.answerMode === "voice"
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    currentQuestion?.durationSeconds ?? 0
  );

  const [busyAction, setBusyAction] = useState<
    "idle" | "saving" | "generating" | "completing"
  >("idle");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmEarlyFinish, setConfirmEarlyFinish] = useState(false);

  const appendFinalTranscript = useCallback((chunk: string) => {
    setDraftAnswer((prev) => {
      const trimmedPrev = prev.trimEnd();
      return trimmedPrev ? `${trimmedPrev} ${chunk}` : chunk;
    });
    setUsedVoiceForCurrent(true);
  }, []);

  const speech = useSpeechRecognition({
    onFinalTranscript: appendFinalTranscript,
  });
  const tts = useSpeechSynthesis();

  // Keep draft answer and timer synced when switching questions
  const syncQuestionDraft = useCallback(
    (nextIndex: number, sourceInterview: SerializedInterview) => {
      const target = sourceInterview.questions[nextIndex];
      setActiveIndex(nextIndex);
      setDraftAnswer(target?.userAnswer ?? "");
      setUsedVoiceForCurrent(target?.answerMode === "voice");
      setElapsedSeconds(target?.durationSeconds ?? 0);
      setErrorMessage(null);
      setStatusNotice(null);
    },
    []
  );

  const effectiveInputMode: "voice" | "text" = speech.isSupported
    ? inputMode
    : "text";

  // Live per-question timer while session is in progress
  useEffect(() => {
    if (interview.status !== "in_progress" || busyAction !== "idle") {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [interview.status, busyAction, activeIndex]);

  const answeredCount = interview.questions.filter((q) =>
    Boolean(q.userAnswer && q.userAnswer.trim().length > 0)
  ).length;
  const progressPercent = Math.round(
    (answeredCount / Math.max(1, interview.totalQuestions)) * 100
  );
  const micBadge = getMicBadgeProps(speech.micStatus);
  const isBusy = busyAction !== "idle";

  async function saveCurrentAnswer(): Promise<SerializedInterview | null> {
    if (!currentQuestion) return null;
    const trimmed = draftAnswer.trim();

    if (!trimmed) {
      setErrorMessage(
        "Please record or type an answer before submitting."
      );
      return null;
    }

    speech.stopListening();
    tts.stop();
    setErrorMessage(null);
    setBusyAction("saving");

    const answerMode: "voice" | "text" =
      usedVoiceForCurrent || effectiveInputMode === "voice" ? "voice" : "text";

    try {
      const response = await fetch(`/api/interviews/${interview.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionOrder: currentQuestion.order,
          userAnswer: trimmed,
          answerMode,
          durationSeconds: elapsedSeconds,
        }),
      });

      const data = (await response.json()) as {
        success: boolean;
        data?: { interview: SerializedInterview };
        error?: { message?: string };
      };

      if (!response.ok || !data.success || !data.data) {
        setErrorMessage(
          data.error?.message ?? "Failed to save your answer. Please try again."
        );
        return null;
      }

      setInterview(data.data.interview);
      return data.data.interview;
    } catch {
      setErrorMessage("Network error while saving your answer.");
      return null;
    } finally {
      setBusyAction("idle");
    }
  }

  async function handleSubmitAndAdvance() {
    if (!currentQuestion) return;

    const updatedAfterSave = await saveCurrentAnswer();
    if (!updatedAfterSave) return;

    const isLastPlannedQuestion =
      currentQuestion.order >= updatedAfterSave.totalQuestions;

    if (isLastPlannedQuestion) {
      setBusyAction("completing");
      try {
        const completeRes = await fetch(
          `/api/interviews/${interview.id}/complete`,
          { method: "POST" }
        );
        const completeData = (await completeRes.json()) as {
          success: boolean;
          data?: { interview: SerializedInterview };
          error?: { message?: string };
        };

        if (!completeRes.ok || !completeData.success || !completeData.data) {
          setErrorMessage(
            completeData.error?.message ??
              "Saved your answer, but could not finalize the session."
          );
          return;
        }

        setInterview(completeData.data.interview);
        router.push(`/history/${interview.id}`);
      } catch {
        setErrorMessage("Network error while completing your interview.");
      } finally {
        setBusyAction("idle");
      }
      return;
    }

    // Move to already-generated next question if present
    if (activeIndex + 1 < updatedAfterSave.questions.length) {
      syncQuestionDraft(activeIndex + 1, updatedAfterSave);
      setStatusNotice("Answer saved.");
      return;
    }

    // Otherwise generate the next question via Gemini one at a time
    setBusyAction("generating");
    try {
      const nextRes = await fetch(
        `/api/interviews/${interview.id}/next-question`,
        { method: "POST" }
      );
      const nextData = (await nextRes.json()) as {
        success: boolean;
        data?: { interview: SerializedInterview };
        error?: { message?: string };
      };

      if (!nextRes.ok || !nextData.success || !nextData.data) {
        setErrorMessage(
          nextData.error?.message ??
            "Your answer was saved, but the next question failed to generate. Click Retry to continue."
        );
        return;
      }

      setInterview(nextData.data.interview);
      syncQuestionDraft(
        nextData.data.interview.questions.length - 1,
        nextData.data.interview
      );
    } catch {
      setErrorMessage(
        "Your answer was saved, but a network error occurred generating the next question."
      );
    } finally {
      setBusyAction("idle");
    }
  }

  async function handleCompleteEarly() {
    speech.stopListening();
    tts.stop();
    setErrorMessage(null);
    setBusyAction("completing");

    try {
      const response = await fetch(
        `/api/interviews/${interview.id}/complete`,
        { method: "POST" }
      );
      const data = (await response.json()) as {
        success: boolean;
        data?: { interview: SerializedInterview };
        error?: { message?: string };
      };

      if (!response.ok || !data.success || !data.data) {
        setErrorMessage(
          data.error?.message ?? "Unable to complete interview."
        );
        return;
      }

      setInterview(data.data.interview);
      setConfirmEarlyFinish(false);
      router.push(`/history/${interview.id}`);
    } catch {
      setErrorMessage("Network error while finishing interview.");
    } finally {
      setBusyAction("idle");
    }
  }

  function handleNavigate(targetIndex: number) {
    if (isBusy || targetIndex < 0 || targetIndex >= interview.questions.length) {
      return;
    }
    speech.stopListening();
    tts.stop();
    syncQuestionDraft(targetIndex, interview);
  }

  function handleModeSwitch(nextMode: "voice" | "text") {
    if (nextMode === "text") {
      speech.stopListening();
      speech.clearMicError();
    }
    setInputMode(nextMode);
  }

  // Completed Session View — display scores & full evaluation report only after completion
  if (interview.status === "completed") {
    return <InterviewReportView interview={interview} />;
  }

  // Active Interview Room
  const wordCount = draftAnswer.trim()
    ? draftAnswer.trim().split(/\s+/).length
    : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header & Session Metadata */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/interview/new"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Configure New Session
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {interview.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">{interview.difficulty}</Badge>
            <Badge>{interview.experienceLevel} level</Badge>
            <Badge variant={micBadge.variant}>
              {speech.isListening ? (
                <Mic className="h-3 w-3 animate-pulse" aria-hidden="true" />
              ) : (
                <MicOff className="h-3 w-3" aria-hidden="true" />
              )}
              {micBadge.label}
            </Badge>
            {tts.isSpeaking && (
              <Badge variant="accent">
                <Volume2 className="h-3 w-3 animate-pulse" aria-hidden="true" />
                AI Speaking
              </Badge>
            )}
            {isBusy && (
              <Badge variant="warning">
                Processing...
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          <p className="font-mono text-sm font-semibold text-indigo-300">
            Question {(currentQuestion?.order ?? activeIndex + 1)} of{" "}
            {interview.totalQuestions}
          </p>
          <p className="text-xs text-zinc-400">
            {answeredCount} of {interview.totalQuestions} answered
          </p>
        </div>
      </div>

      {/* Progress Bar & Question Pills */}
      <div className="space-y-2">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {Array.from({ length: interview.totalQuestions }).map((_, idx) => {
            const q = interview.questions[idx];
            const isGenerated = Boolean(q);
            const isAnswered = Boolean(q?.userAnswer?.trim());
            const isCurrent = idx === activeIndex;

            return (
              <button
                key={idx}
                type="button"
                disabled={!isGenerated || isBusy}
                onClick={() => isGenerated && handleNavigate(idx)}
                className={cn(
                  "inline-flex h-8 min-w-[2.5rem] items-center justify-center rounded-lg border px-2.5 font-mono text-xs font-medium transition-all",
                  isCurrent
                    ? "border-indigo-400 bg-indigo-500/20 text-white"
                    : isAnswered
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                      : isGenerated
                        ? "border-white/15 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                        : "border-white/[0.06] bg-transparent text-zinc-600 cursor-not-allowed"
                )}
              >
                Q{idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Browser Compatibility Notice */}
      {!speech.isSupported && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            Browser voice recognition (Web Speech API) is unavailable in this
            browser. Text answer mode is active so you can complete your
            interview seamlessly.
          </span>
        </div>
      )}

      {/* Microphone / Submission Errors */}
      {(errorMessage || speech.micError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{errorMessage ?? speech.micError}</span>
        </div>
      )}

      {/* Status Notice */}
      {statusNotice && !errorMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Question Card & Answer Studio */}
      {currentQuestion && (
        <Card elevated className="border-indigo-500/20">
          <CardHeader className="border-b border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="accent">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {currentQuestion.category}
                </Badge>
                {currentQuestion.userAnswer?.trim() && (
                  <Badge variant="success">Saved</Badge>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDuration(elapsedSeconds)}
                </span>

                {tts.isSupported && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (tts.isSpeaking) {
                        tts.stop();
                      } else {
                        if (speech.isListening) {
                          speech.stopListening();
                        }
                        tts.speak(currentQuestion.prompt);
                      }
                    }}
                  >
                    {tts.isSpeaking ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop Audio
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Read Aloud
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>

            <CardTitle className="pt-3 text-xl leading-relaxed text-white">
              {currentQuestion.prompt}
            </CardTitle>
            <CardDescription>
              Scores stay hidden while you answer. Review your transcripts and
              progress freely until you finish.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-6">
            {/* Voice vs Text Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0d13] p-1">
                <button
                  type="button"
                  disabled={!speech.isSupported || isBusy}
                  onClick={() => handleModeSwitch("voice")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                    inputMode === "voice" && speech.isSupported
                      ? "bg-indigo-500/20 text-indigo-200"
                      : "text-zinc-400 hover:text-zinc-200",
                    (!speech.isSupported || isBusy) &&
                      "opacity-50 cursor-not-allowed"
                  )}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Voice Input
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleModeSwitch("text")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
                    effectiveInputMode === "text"
                      ? "bg-indigo-500/20 text-indigo-200"
                      : "text-zinc-400 hover:text-zinc-200"
                  )}
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                  Text Input
                </button>
              </div>

              {effectiveInputMode === "voice" && speech.isSupported && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {speech.isListening && (
                    <div
                      className="flex h-5 items-end gap-1"
                      aria-hidden="true"
                    >
                      <span className="h-2 w-1 animate-pulse rounded-full bg-emerald-400" />
                      <span className="h-4 w-1 animate-pulse rounded-full bg-emerald-400 delay-75" />
                      <span className="h-3 w-1 animate-pulse rounded-full bg-emerald-400 delay-150" />
                      <span className="h-5 w-1 animate-pulse rounded-full bg-emerald-400" />
                    </div>
                  )}

                  {(speech.isListening || speech.isMuted) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => speech.toggleMute()}
                    >
                      {speech.isMuted ? (
                        <>
                          <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          Unmute
                        </>
                      ) : (
                        <>
                          <MicOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          Mute
                        </>
                      )}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant={
                      speech.isListening || speech.isMuted
                        ? "danger"
                        : "secondary"
                    }
                    size="sm"
                    isLoading={speech.micStatus === "checking"}
                    disabled={
                      isBusy || speech.micStatus === "checking"
                    }
                    onClick={() => {
                      if (speech.isListening || speech.isMuted) {
                        speech.stopListening();
                      } else {
                        tts.stop();
                        void speech.startListening();
                      }
                    }}
                  >
                    {speech.micStatus === "checking" ? (
                      "Requesting Mic..."
                    ) : speech.isListening || speech.isMuted ? (
                      <>
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop Recording
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Recording
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            {/* Live Interim Transcript / Muted Indicator */}
            {speech.isListening && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs text-emerald-200">
                <span className="font-semibold uppercase tracking-wider text-emerald-400">
                  Live Speech:
                </span>{" "}
                {speech.interimTranscript || "Listening... speak clearly."}
              </div>
            )}
            {speech.isMuted && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-200">
                <span className="font-semibold uppercase tracking-wider text-amber-400">
                  Muted:
                </span>{" "}
                Microphone is paused. Click Unmute to continue speaking or Stop Recording to finish.
              </div>
            )}

            {/* Editable Transcript / Text Answer */}
            <Textarea
              label="Your Answer (Editable Transcript)"
              placeholder={
                effectiveInputMode === "voice" && speech.isSupported
                  ? "Click 'Start Recording' to dictate your answer, or type/edit directly here..."
                  : "Type your answer here..."
              }
              value={draftAnswer}
              onChange={(e) => setDraftAnswer(e.target.value)}
              disabled={isBusy}
              className="min-h-[160px] leading-relaxed"
              hint={`${wordCount} word${wordCount === 1 ? "" : "s"} · You can edit speech transcripts before submitting.`}
            />

            {/* Footer Controls */}
            <div className="flex flex-col gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleNavigate(activeIndex - 1)}
                  disabled={activeIndex === 0 || isBusy}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>

                {activeIndex + 1 < interview.questions.length && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleNavigate(activeIndex + 1)}
                    disabled={isBusy}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}

                {answeredCount > 0 &&
                  currentQuestion.order < interview.totalQuestions && (
                    confirmEarlyFinish ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          isLoading={busyAction === "completing"}
                          onClick={() => void handleCompleteEarly()}
                        >
                          Confirm Finish
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setConfirmEarlyFinish(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => setConfirmEarlyFinish(true)}
                      >
                        Finish Early
                      </Button>
                    )
                  )}
              </div>

              <Button
                type="button"
                size="md"
                isLoading={isBusy}
                onClick={() => void handleSubmitAndAdvance()}
              >
                {busyAction === "saving"
                  ? "Saving Answer..."
                  : busyAction === "generating"
                    ? "Generating Next Question..."
                    : busyAction === "completing"
                      ? "Evaluating & Generating Report..."
                      : currentQuestion.order >= interview.totalQuestions
                        ? "Submit & Complete Interview"
                        : activeIndex + 1 < interview.questions.length
                          ? "Save & Next"
                          : "Submit & Next Question"}
                {!isBusy && (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
