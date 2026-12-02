"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  FileText,
  Layers,
  Mic,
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
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { cn } from "@/lib/utils";
import { createInterviewSchema } from "@/lib/validators";
import type {
  ExperienceLevel,
  InterviewDifficulty,
  InterviewMode,
  InterviewType,
  SerializedResume,
} from "@/types";

interface InterviewSetupFormProps {
  resumes: SerializedResume[];
  defaultTargetRole?: string;
  defaultExperienceLevel?: ExperienceLevel;
}

const interviewTypes: Array<{
  value: InterviewType;
  label: string;
  description: string;
}> = [
  {
    value: "mixed",
    label: "Mixed",
    description: "Balanced Technical, Behavioral & HR rounds",
  },
  {
    value: "technical",
    label: "Technical",
    description: "Core stack, architecture & problem solving",
  },
  {
    value: "hr",
    label: "HR",
    description: "Motivation, culture fit & work style",
  },
  {
    value: "behavioral",
    label: "Behavioral",
    description: "STAR stories, ownership & collaboration",
  },
  {
    value: "system-design",
    label: "System Design",
    description: "Scalability, APIs & reliability trade-offs",
  },
];

const difficulties: Array<{
  value: InterviewDifficulty;
  label: string;
  tone: string;
}> = [
  { value: "easy", label: "Easy", tone: "Foundational concepts & warm-up" },
  { value: "medium", label: "Medium", tone: "Standard real-world depth" },
  { value: "hard", label: "Hard", tone: "Deep edge cases & trade-offs" },
];

const experienceLevels: Array<{ value: ExperienceLevel; label: string }> = [
  { value: "entry", label: "Entry / Junior" },
  { value: "mid", label: "Mid-Level" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead / Staff" },
];

const modes: Array<{ value: InterviewMode; label: string }> = [
  { value: "mixed", label: "Voice + Text" },
  { value: "voice", label: "Voice First" },
  { value: "text", label: "Text Only" },
];

const questionCounts = [3, 5, 7, 10];

export function InterviewSetupForm({
  resumes,
  defaultTargetRole = "",
  defaultExperienceLevel = "mid",
}: InterviewSetupFormProps) {
  const router = useRouter();

  const [resumeId, setResumeId] = useState<string>(resumes[0]?.id ?? "");
  const [targetRole, setTargetRole] = useState(
    defaultTargetRole || resumes[0]?.analysis.recommendedRoles[0] || ""
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    defaultExperienceLevel
  );
  const [type, setType] = useState<InterviewType>("mixed");
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>("medium");
  const [mode, setMode] = useState<InterviewMode>("mixed");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [jobDescription, setJobDescription] = useState("");

  const [roleError, setRoleError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const selectedResume = resumes.find((r) => r.id === resumeId) ?? null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRoleError(undefined);
    setFormError(null);

    const payload = {
      resumeId: resumeId || null,
      targetRole,
      experienceLevel,
      jobDescription: jobDescription.trim() || undefined,
      difficulty,
      type,
      mode,
      questionCount,
    };

    const parsed = createInterviewSchema.safeParse(payload);
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setRoleError(flattened.targetRole?.[0]);
      setFormError("Please complete all required interview settings.");
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch("/api/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json()) as {
        success: boolean;
        data?: { interview: { id: string } };
        error?: { message?: string };
      };

      if (!response.ok || !data.success || !data.data) {
        setFormError(
          data.error?.message ??
            "Unable to start interview session. Please try again."
        );
        return;
      }

      router.push(`/interview/${data.data.interview.id}`);
    } catch {
      setFormError("Network error while generating your opening question.");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1">
        <Badge variant="accent">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Adaptive AI Question Engine
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Configure Mock Interview
        </h1>
        <p className="text-sm text-zinc-400">
          Questions are generated one at a time by Gemini AI using your resume,
          target role, experience level, and difficulty.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{formError}</span>
          </div>
        )}

        {/* Step 1: Resume Context */}
        <Card elevated>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText
                  className="h-4 w-4 text-indigo-400"
                  aria-hidden="true"
                />
                <CardTitle className="text-base">
                  1. Resume Personalization
                </CardTitle>
              </div>
              <Link
                href="/resumes"
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Manage Resumes
              </Link>
            </div>
            <CardDescription>
              Select an analyzed resume so questions reference your real
              projects and skills.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {resumes.length === 0 ? (
              <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0b0d13] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-zinc-400">
                  No uploaded resumes found. You can still start a role-based
                  interview, or upload a PDF resume first.
                </p>
                <Link
                  href="/resumes"
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-white/15 px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06]"
                >
                  Upload Resume
                </Link>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {resumes.map((resume) => {
                  const selected = resumeId === resume.id;
                  return (
                    <button
                      key={resume.id}
                      type="button"
                      onClick={() => {
                        setResumeId(resume.id);
                        if (
                          !targetRole &&
                          resume.analysis.recommendedRoles[0]
                        ) {
                          setTargetRole(resume.analysis.recommendedRoles[0]);
                        }
                      }}
                      className={cn(
                        "flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                        selected
                          ? "border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                          : "border-white/10 bg-[#0b0d13] hover:border-white/25"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-zinc-100">
                          {resume.fileName}
                        </span>
                        <Badge variant="accent">
                          ATS {resume.analysis.atsScore}
                        </Badge>
                      </div>
                      <p className="line-clamp-1 text-xs text-zinc-400">
                        {resume.analysis.skills.technical
                          .slice(0, 4)
                          .join(" · ") || "Parsed resume ready"}
                      </p>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setResumeId("")}
                  className={cn(
                    "flex flex-col items-start justify-center gap-1 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                    resumeId === ""
                      ? "border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                      : "border-white/10 bg-[#0b0d13] hover:border-white/25"
                  )}
                >
                  <span className="text-sm font-medium text-zinc-100">
                    Role-based only (No resume)
                  </span>
                  <span className="text-xs text-zinc-400">
                    Generate questions from job role &amp; description only
                  </span>
                </button>
              </div>
            )}

            {selectedResume && (
              <p className="text-xs text-zinc-400">
                Using skills:{" "}
                <span className="text-zinc-200">
                  {selectedResume.analysis.skills.technical
                    .slice(0, 6)
                    .join(", ") || "General profile"}
                </span>
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Role, Experience & Job Description */}
        <Card elevated>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Target
                className="h-4 w-4 text-indigo-400"
                aria-hidden="true"
              />
              <CardTitle className="text-base">
                2. Target Role &amp; Experience
              </CardTitle>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Target Job Role"
                placeholder="e.g. Full Stack Software Engineer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                error={roleError}
                required
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="experienceLevel"
                  className="text-sm font-medium text-zinc-300"
                >
                  Experience Level
                </label>
                <select
                  id="experienceLevel"
                  value={experienceLevel}
                  onChange={(e) =>
                    setExperienceLevel(e.target.value as ExperienceLevel)
                  }
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0d0f15] px-3.5 text-sm text-zinc-100 hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
                >
                  {experienceLevels.map((lvl) => (
                    <option key={lvl.value} value={lvl.value}>
                      {lvl.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Textarea
              label="Job Description (optional)"
              placeholder="Paste key responsibilities or requirements to tailor questions even further..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              className="min-h-[96px]"
            />
          </CardContent>
        </Card>

        {/* Step 3: Interview Type, Difficulty & Length */}
        <Card elevated>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Layers
                className="h-4 w-4 text-indigo-400"
                aria-hidden="true"
              />
              <CardTitle className="text-base">
                3. Interview Format &amp; Difficulty
              </CardTitle>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Type */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-zinc-300">
                Interview Category
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {interviewTypes.map((item) => {
                  const selected = type === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setType(item.value)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-all cursor-pointer",
                        selected
                          ? "border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                          : "border-white/10 bg-[#0b0d13] hover:border-white/25"
                      )}
                    >
                      <p className="text-sm font-medium text-zinc-100">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-zinc-300">Difficulty</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {difficulties.map((item) => {
                  const selected = difficulty === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setDifficulty(item.value)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-all cursor-pointer",
                        selected
                          ? "border-indigo-500/60 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                          : "border-white/10 bg-[#0b0d13] hover:border-white/25"
                      )}
                    >
                      <p className="text-sm font-medium text-zinc-100">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {item.tone}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode & Question Count */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-300">
                  Preferred Mode
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {modes.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setMode(item.value)}
                      className={cn(
                        "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer",
                        mode === item.value
                          ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-200"
                          : "border-white/10 bg-[#0b0d13] text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                      )}
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-300">
                  Total Questions
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {questionCounts.map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setQuestionCount(count)}
                      className={cn(
                        "h-10 rounded-xl border font-mono text-sm font-semibold transition-all cursor-pointer",
                        questionCount === count
                          ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-200"
                          : "border-white/10 bg-[#0b0d13] text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                      )}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button type="submit" size="lg" isLoading={isCreating}>
            {isCreating
              ? "Generating Opening Question..."
              : "Start Interview Session"}
            {!isCreating && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </div>
      </form>
    </div>
  );
}
