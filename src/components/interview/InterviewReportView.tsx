"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lightbulb,
  Sparkles,
  Target,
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
import { ScoreRing } from "@/components/ui/ScoreRing";
import { cn, formatDate, formatDuration } from "@/lib/utils";
import type { InterviewVerdict, SerializedInterview } from "@/types";

interface InterviewReportViewProps {
  interview: SerializedInterview;
}

function getVerdictVariant(
  verdict?: InterviewVerdict
): "success" | "accent" | "warning" | "danger" {
  switch (verdict) {
    case "Strong Hire":
      return "success";
    case "Hire":
      return "accent";
    case "Borderline":
      return "warning";
    default:
      return "danger";
  }
}

function getTenScaleTone(score: number): string {
  if (score >= 8) return "text-emerald-400";
  if (score >= 6.5) return "text-indigo-400";
  if (score >= 5) return "text-amber-400";
  return "text-rose-400";
}

export function InterviewReportView({ interview }: InterviewReportViewProps) {
  const [expandedOrders, setExpandedOrders] = useState<number[]>(() =>
    interview.questions[0] ? [interview.questions[0].order] : []
  );

  const evaluatedQuestions = interview.questions.filter((q) =>
    Boolean(q.evaluation)
  );
  const answeredCount = interview.questions.filter((q) =>
    Boolean(q.userAnswer?.trim())
  ).length;
  const totalDuration = interview.questions.reduce(
    (sum, q) => sum + (q.durationSeconds ?? 0),
    0
  );

  const overallScore = interview.overallScore ?? 0;
  const overallOutOfTen = (overallScore / 10).toFixed(1);

  const avgRubric = evaluatedQuestions.length
    ? {
        correctness:
          evaluatedQuestions.reduce(
            (s, q) => s + (q.evaluation?.rubric.correctness ?? 0),
            0
          ) / evaluatedQuestions.length,
        relevance:
          evaluatedQuestions.reduce(
            (s, q) => s + (q.evaluation?.rubric.relevance ?? 0),
            0
          ) / evaluatedQuestions.length,
        clarity:
          evaluatedQuestions.reduce(
            (s, q) => s + (q.evaluation?.rubric.clarity ?? 0),
            0
          ) / evaluatedQuestions.length,
        communication:
          evaluatedQuestions.reduce(
            (s, q) => s + (q.evaluation?.rubric.communication ?? 0),
            0
          ) / evaluatedQuestions.length,
      }
    : null;

  function toggleQuestion(order: number) {
    setExpandedOrders((prev) =>
      prev.includes(order) ? prev.filter((o) => o !== order) : [...prev, order]
    );
  }

  function expandAll() {
    setExpandedOrders(interview.questions.map((q) => q.order));
  }

  function collapseAll() {
    setExpandedOrders([]);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Executive Performance Header */}
      <Card elevated className="border-indigo-500/20">
        <CardHeader className="border-b border-white/[0.06]">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Performance Report
                </Badge>
                {interview.summaryFeedback?.verdict && (
                  <Badge
                    variant={getVerdictVariant(
                      interview.summaryFeedback.verdict
                    )}
                  >
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {interview.summaryFeedback.verdict}
                  </Badge>
                )}
              </div>
              <CardTitle className="text-2xl text-white">
                {interview.title}
              </CardTitle>
              <CardDescription>
                Completed{" "}
                {interview.completedAt
                  ? formatDate(interview.completedAt)
                  : formatDate(interview.createdAt)}{" "}
                · {answeredCount}/{interview.totalQuestions} answered ·{" "}
                {interview.difficulty} difficulty ·{" "}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatDuration(totalDuration)}
                </span>
              </CardDescription>
            </div>

            <div className="flex items-center gap-5">
              <ScoreRing score={overallScore} size={112} label="Overall" />
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider text-zinc-400">
                  Average Rating
                </p>
                <p className="font-mono text-2xl font-bold text-white">
                  {overallOutOfTen}{" "}
                  <span className="text-sm font-normal text-zinc-400">
                    / 10
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/interview/new"
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white hover:bg-indigo-400"
                  >
                    New Interview
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-white/15 px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.05]"
                  >
                    Dashboard
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {interview.summaryFeedback?.executiveSummary && (
            <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Executive Summary
              </p>
              <p className="text-sm leading-relaxed text-zinc-200">
                {interview.summaryFeedback.executiveSummary}
              </p>
            </div>
          )}

          {/* Rubric Averages */}
          {avgRubric && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Correctness", value: avgRubric.correctness },
                { label: "Relevance", value: avgRubric.relevance },
                { label: "Clarity", value: avgRubric.clarity },
                { label: "Communication", value: avgRubric.communication },
              ].map((metric) => {
                const rounded = Math.round(metric.value * 10) / 10;
                const pct = Math.min(100, Math.max(0, rounded * 10));
                return (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">{metric.label}</span>
                      <span
                        className={cn(
                          "font-mono font-semibold",
                          getTenScaleTone(rounded)
                        )}
                      >
                        {rounded.toFixed(1)}/10
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Strengths, Weaknesses, Action Plan */}
          {interview.summaryFeedback && (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Top Strengths
                </div>
                <ul className="space-y-1.5 text-sm text-zinc-300">
                  {interview.summaryFeedback.topStrengths.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Key Weaknesses
                </div>
                <ul className="space-y-1.5 text-sm text-zinc-300">
                  {interview.summaryFeedback.areasToImprove.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Action Plan
                </div>
                <ul className="space-y-1.5 text-sm text-zinc-300">
                  {interview.summaryFeedback.actionPlan.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Question-by-Question Evaluation */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Question-Wise Evaluation ({interview.questions.length})
          </h2>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={expandAll}>
              Expand All
            </Button>
            <Button variant="ghost" size="sm" onClick={collapseAll}>
              Collapse All
            </Button>
          </div>
        </div>

        {interview.questions.map((q) => {
          const isExpanded = expandedOrders.includes(q.order);
          const ev = q.evaluation;

          return (
            <Card key={q.order} className="overflow-hidden">
              <button
                type="button"
                onClick={() => toggleQuestion(q.order)}
                className="flex w-full items-start justify-between gap-4 p-6 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="accent">Q{q.order}</Badge>
                    <Badge>{q.category}</Badge>
                    {q.answerMode && <Badge>{q.answerMode}</Badge>}
                    {typeof q.durationSeconds === "number" && (
                      <span className="font-mono text-xs text-zinc-400">
                        {formatDuration(q.durationSeconds)}
                      </span>
                    )}
                  </div>
                  <p className="text-base font-semibold text-zinc-100">
                    {q.prompt}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {ev ? (
                    <span
                      className={cn(
                        "rounded-xl border border-white/10 bg-[#0b0d13] px-3 py-1.5 font-mono text-sm font-bold",
                        getTenScaleTone(ev.score)
                      )}
                    >
                      {ev.score.toFixed(1)}/10
                    </span>
                  ) : (
                    <Badge>Unanswered</Badge>
                  )}
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-zinc-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-zinc-400" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <CardContent className="space-y-5 border-t border-white/[0.06] pt-5">
                  {/* Candidate Answer */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Your Answer
                    </p>
                    <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 text-sm leading-relaxed text-zinc-300">
                      {q.userAnswer?.trim() ? (
                        q.userAnswer
                      ) : (
                        <span className="italic text-zinc-500">
                          No answer recorded for this question.
                        </span>
                      )}
                    </div>
                  </div>

                  {ev && (
                    <>
                      {/* Per-question Rubric */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {[
                          { label: "Correctness", val: ev.rubric.correctness },
                          { label: "Relevance", val: ev.rubric.relevance },
                          { label: "Clarity", val: ev.rubric.clarity },
                          {
                            label: "Communication",
                            val: ev.rubric.communication,
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="rounded-lg border border-white/[0.06] bg-[#0b0d13] px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <span className="text-zinc-400">{item.label}</span>
                            <span
                              className={cn(
                                "font-mono font-semibold",
                                getTenScaleTone(item.val)
                              )}
                            >
                              {item.val.toFixed(1)}/10
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Strengths & Weaknesses */}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                            Strengths
                          </p>
                          <ul className="space-y-1 text-sm text-zinc-300">
                            {ev.strengths.map((s) => (
                              <li key={s}>• {s}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4 space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                            Weaknesses &amp; Gaps
                          </p>
                          <ul className="space-y-1 text-sm text-zinc-300">
                            {ev.weaknesses.map((w) => (
                              <li key={w}>• {w}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Improved Sample Answer */}
                      <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] p-4 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                          <Lightbulb className="h-4 w-4" aria-hidden="true" />
                          Improved Sample Answer
                        </div>
                        <p className="text-sm leading-relaxed text-zinc-200">
                          {ev.suggestedAnswer}
                        </p>
                      </div>
                    </>
                  )}
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
