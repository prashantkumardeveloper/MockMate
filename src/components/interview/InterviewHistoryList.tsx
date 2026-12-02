"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  History,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { cn, formatDate, getScoreTone } from "@/lib/utils";
import type { SerializedInterview } from "@/types";

interface InterviewHistoryListProps {
  initialInterviews: SerializedInterview[];
  initialLoadError?: string | null;
}

export function InterviewHistoryList({
  initialInterviews,
  initialLoadError = null,
}: InterviewHistoryListProps) {
  const [interviews, setInterviews] =
    useState<SerializedInterview[]>(initialInterviews);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "completed" | "in_progress"
  >("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialLoadError
  );

  const filtered = interviews.filter((item) =>
    statusFilter === "all" ? true : item.status === statusFilter
  );

  async function handleDelete(id: string) {
    setErrorMessage(null);
    setDeletingId(id);
    try {
      const response = await fetch(`/api/interviews/${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        success: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !data.success) {
        setErrorMessage(
          data.error?.message ?? "Unable to delete interview session."
        );
        return;
      }

      setInterviews((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
    } catch {
      setErrorMessage("Network error while deleting interview session.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Badge variant="accent">
            <History className="h-3 w-3" aria-hidden="true" />
            Session Archive
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Interview History
          </h1>
          <p className="text-sm text-zinc-400">
            Review past performance reports or resume in-progress interviews.
          </p>
        </div>

        <Link
          href="/interview/new"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-sm font-medium text-white shadow-md shadow-indigo-500/20 hover:from-indigo-400 hover:to-violet-400"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Interview
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0d13] p-1">
        {[
          { key: "all", label: `All (${interviews.length})` },
          {
            key: "completed",
            label: `Completed (${interviews.filter((i) => i.status === "completed").length})`,
          },
          {
            key: "in_progress",
            label: `In Progress (${interviews.filter((i) => i.status === "in_progress").length})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() =>
              setStatusFilter(tab.key as "all" | "completed" | "in_progress")
            }
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              statusFilter === tab.key
                ? "bg-indigo-500/20 text-indigo-200"
                : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-zinc-400">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-zinc-200">
                No interviews in this view
              </h2>
              <p className="text-sm text-zinc-400">
                Start a mock interview session to build your history and
                performance insights.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isCompleted = item.status === "completed";
            const tone =
              typeof item.overallScore === "number"
                ? getScoreTone(item.overallScore)
                : null;
            const answeredCount = item.questions.filter((q) =>
              Boolean(q.userAnswer?.trim())
            ).length;

            return (
              <Card key={item.id} elevated className="hover:border-white/20">
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={isCompleted ? "success" : "warning"}>
                          {isCompleted ? "Completed" : "In Progress"}
                        </Badge>
                        <Badge variant="accent">{item.difficulty}</Badge>
                        <Badge>{item.type}</Badge>
                      </div>
                      <CardTitle className="text-base text-white">
                        {item.title}
                      </CardTitle>
                      <CardDescription>
                        {formatDate(item.createdAt)} · {answeredCount}/
                        {item.totalQuestions} questions answered
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {isCompleted &&
                        typeof item.overallScore === "number" &&
                        tone && (
                          <div
                            className={cn(
                              "rounded-xl border px-3 py-1.5 font-mono text-sm font-bold",
                              tone.bgClass,
                              tone.borderClass,
                              tone.textClass
                            )}
                          >
                            {item.overallScore}/100
                          </div>
                        )}

                      <Link
                        href={
                          isCompleted
                            ? `/history/${item.id}`
                            : `/interview/${item.id}`
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.06]"
                      >
                        {isCompleted ? "View Report" : "Resume"}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            isLoading={deletingId === item.id}
                            onClick={() => void handleDelete(item.id)}
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={deletingId === item.id}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
