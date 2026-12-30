"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderGit2,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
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
import { cn, formatDate } from "@/lib/utils";
import type { SerializedResume } from "@/types";

const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB

interface ResumeManagerProps {
  initialResumes: SerializedResume[];
  initialLoadError?: string | null;
}

type UploadStage =
  | "idle"
  | "uploading"
  | "analyzing"
  | "success"
  | "error";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ResumeManager({
  initialResumes,
  initialLoadError = null,
}: ResumeManagerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [resumes, setResumes] = useState<SerializedResume[]>(initialResumes);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialResumes[0]?.id ?? null
  );
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<UploadStage>("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialLoadError
  );
  const [showRawText, setShowRawText] = useState(false);

  const activeResume =
    resumes.find((item) => item.id === selectedId) ?? resumes[0] ?? null;

  const replaceTarget = replaceTargetId
    ? resumes.find((item) => item.id === replaceTargetId) ?? null
    : null;

  function validateClientFile(file: File): string | null {
    const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
    const isPdfMime =
      file.type === "application/pdf" ||
      file.type === "application/x-pdf" ||
      file.type === "";

    if (!isPdfExt || !isPdfMime) {
      return "Only PDF files (.pdf) are supported.";
    }
    if (file.size <= 0) {
      return "The selected file is empty.";
    }
    if (file.size > MAX_PDF_BYTES) {
      return "PDF size must be 4 MB or smaller.";
    }
    return null;
  }

  function uploadPdfWithProgress(
    file: File,
    targetReplaceId: string | null
  ): Promise<{ resume: SerializedResume; totalPages: number }> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append("file", file);

      const xhr = new XMLHttpRequest();
      const method = targetReplaceId ? "PUT" : "POST";
      const url = targetReplaceId
        ? `/api/resumes/${targetReplaceId}`
        : "/api/resumes";

      xhr.open(method, url);
      xhr.timeout = 60000;

      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
          setUploadPercent(pct);
          if (pct >= 100) {
            setStage("analyzing");
            setStatusMessage(
              "Extracting text and analyzing experience with Gemini AI..."
            );
          }
        }
      });

      xhr.addEventListener("load", () => {
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            success: boolean;
            data?: { resume: SerializedResume; totalPages: number };
            error?: { message?: string };
          };

          if (xhr.status >= 200 && xhr.status < 300 && parsed.success && parsed.data) {
            resolve(parsed.data);
          } else {
            reject(
              new Error(
                parsed.error?.message ??
                  "Failed to upload and analyze your PDF resume."
              )
            );
          }
        } catch {
          reject(
            new Error(
              xhr.status === 504
                ? "AI analysis timed out. Please try again in a few seconds."
                : "Unexpected server response while processing PDF."
            )
          );
        }
      });

      xhr.addEventListener("timeout", () => {
        reject(
          new Error(
            "The analysis request timed out. Please retry in a few seconds."
          )
        );
      });

      xhr.addEventListener("error", () => {
        reject(new Error("Network error occurred while uploading your PDF."));
      });

      xhr.send(formData);
    });
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file || stage === "uploading" || stage === "analyzing") return;

    setErrorMessage(null);
    setStatusMessage(null);

    const validationError = validateClientFile(file);
    if (validationError) {
      setStage("error");
      setErrorMessage(validationError);
      return;
    }

    setStage("uploading");
    setUploadPercent(5);
    setStatusMessage(`Uploading ${file.name}...`);

    try {
      const { resume, totalPages } = await uploadPdfWithProgress(
        file,
        replaceTargetId
      );

      setResumes((prev) => {
        if (replaceTargetId) {
          return prev.map((item) =>
            item.id === resume.id ? resume : item
          );
        }
        return [resume, ...prev];
      });

      setSelectedId(resume.id);
      setReplaceTargetId(null);
      setStage("success");
      setUploadPercent(100);
      setStatusMessage(
        `${resume.fileName} (${totalPages} page${totalPages === 1 ? "" : "s"}) parsed and analyzed successfully.`
      );
      setShowRawText(false);
    } catch (error) {
      setStage("error");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to process your PDF resume."
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleDelete(id: string) {
    setErrorMessage(null);
    setIsDeletingId(id);

    try {
      const response = await fetch(`/api/resumes/${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        success: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !data.success) {
        setErrorMessage(data.error?.message ?? "Failed to delete resume.");
        return;
      }

      setResumes((prev) => {
        const remaining = prev.filter((item) => item.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining[0]?.id ?? null);
        }
        return remaining;
      });

      if (replaceTargetId === id) {
        setReplaceTargetId(null);
      }
      setConfirmDeleteId(null);
      setStage("success");
      setStatusMessage("Resume and extracted profile data deleted.");
    } catch {
      setErrorMessage("Network error while deleting resume.");
    } finally {
      setIsDeletingId(null);
    }
  }

  function startReplace(id: string) {
    setReplaceTargetId(id);
    setErrorMessage(null);
    setStatusMessage(null);
    fileInputRef.current?.click();
  }

  const isBusy = stage === "uploading" || stage === "analyzing";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Badge variant="accent">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI Resume Intelligence
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Your Resumes
          </h1>
          <p className="text-sm text-zinc-400">
            Upload a PDF resume to extract skills, projects, and experience.
            Original PDFs are never stored permanently.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>In-memory parsing · Parsed text &amp; insights only</span>
        </div>
      </div>

      {/* Upload / Dropzone Card */}
      <Card elevated className="border-white/10">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {replaceTarget
                  ? `Replace Resume: ${replaceTarget.fileName}`
                  : "Upload Resume PDF"}
              </CardTitle>
              <CardDescription>
                Supports text-based PDF files up to 4 MB.
              </CardDescription>
            </div>
            {replaceTarget && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReplaceTargetId(null)}
                disabled={isBusy}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel Replace
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isBusy) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (!isBusy) {
                void handleFileSelected(e.dataTransfer.files?.[0]);
              }
            }}
            onClick={() => {
              if (!isBusy) fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !isBusy) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            aria-label="Upload PDF resume"
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-all",
              isDragging
                ? "border-indigo-400 bg-indigo-500/10"
                : "border-white/15 bg-[#0b0d13] hover:border-indigo-500/40 hover:bg-white/[0.02]",
              isBusy && "pointer-events-none opacity-75"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              disabled={isBusy}
            />

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/25">
              <UploadCloud className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-zinc-100">
                Drag and drop your PDF resume here, or{" "}
                <span className="text-indigo-400 underline underline-offset-4">
                  browse files
                </span>
              </p>
              <p className="text-xs text-zinc-500">
                PDF only · Max 4 MB · Stored securely as structured data
              </p>
            </div>
          </div>

          {/* Progress Bar */}
          {isBusy && (
            <div className="space-y-2 rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-indigo-200">
                <span>{statusMessage}</span>
                <span className="font-mono">
                  {stage === "analyzing" ? "AI Analyzing" : `${uploadPercent}%`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  className={cn(
                    "h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300",
                    stage === "analyzing" && "animate-pulse"
                  )}
                  style={{
                    width: `${stage === "analyzing" ? 100 : uploadPercent}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1">{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-rose-300/80 hover:text-rose-200"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Success Alert */}
          {stage === "success" && statusMessage && !errorMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-300"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1">{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="text-emerald-300/80 hover:text-emerald-200"
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Saved Resumes + Detailed Insights */}
      {resumes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-zinc-400">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-zinc-200">
                No resumes uploaded yet
              </h2>
              <p className="max-w-md text-sm text-zinc-400">
                Upload your first PDF resume above to unlock AI skill
                extraction, ATS readiness scoring, and personalized interview
                questions.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Resume List */}
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Saved Resumes ({resumes.length})
            </h2>

            <div className="space-y-2.5">
              {resumes.map((resume) => {
                const isSelected = activeResume?.id === resume.id;
                const isConfirmingDelete = confirmDeleteId === resume.id;

                return (
                  <Card
                    key={resume.id}
                    className={cn(
                      "cursor-pointer p-4 transition-all",
                      isSelected
                        ? "border-indigo-500/50 bg-indigo-500/10"
                        : "hover:border-white/20"
                    )}
                    onClick={() => {
                      setSelectedId(resume.id);
                      setShowRawText(false);
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-semibold text-zinc-100">
                          {resume.fileName}
                        </p>
                        <p className="text-xs text-zinc-400">
                          {formatFileSize(resume.fileSize)} ·{" "}
                          {formatDate(resume.updatedAt)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          resume.analysis.atsScore >= 75 ? "success" : "accent"
                        }
                      >
                        ATS {resume.analysis.atsScore}
                      </Badge>
                    </div>

                    <div
                      className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => startReplace(resume.id)}
                        disabled={isBusy}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Replace
                      </Button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            isLoading={isDeletingId === resume.id}
                            onClick={() => void handleDelete(resume.id)}
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isDeletingId === resume.id}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                          onClick={() => setConfirmDeleteId(resume.id)}
                          disabled={isBusy}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Resume Analysis */}
          {activeResume && (
            <div className="space-y-5 lg:col-span-8">
              <Card elevated>
                <CardHeader className="border-b border-white/[0.06]">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-xl text-white">
                        {activeResume.fileName}
                      </CardTitle>
                      <CardDescription>
                        Last analyzed {formatDate(activeResume.updatedAt)} ·{" "}
                        {activeResume.rawTextLength.toLocaleString()} characters
                        extracted
                      </CardDescription>
                    </div>
                    <ScoreRing
                      score={activeResume.analysis.atsScore}
                      size={92}
                      strokeWidth={8}
                      label="ATS"
                    />
                  </div>
                </CardHeader>

                <CardContent className="space-y-6 pt-6">
                  {/* Summary */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      AI Profile Summary
                    </h3>
                    <p className="text-sm leading-relaxed text-zinc-200">
                      {activeResume.analysis.summary}
                    </p>
                  </div>

                  {/* Recommended Roles */}
                  {activeResume.analysis.recommendedRoles.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Recommended Target Roles
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {activeResume.analysis.recommendedRoles.map((role) => (
                          <Badge key={role} variant="accent">
                            {role}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Categorized Skills */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                        Technical Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeResume.analysis.skills.technical.length > 0 ? (
                          activeResume.analysis.skills.technical.map((skill) => (
                            <Badge key={skill}>{skill}</Badge>
                          ))
                        ) : (
                          <span className="text-xs text-zinc-500">None listed</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                        Tools &amp; Platforms
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeResume.analysis.skills.tools.length > 0 ? (
                          activeResume.analysis.skills.tools.map((tool) => (
                            <Badge key={tool}>{tool}</Badge>
                          ))
                        ) : (
                          <span className="text-xs text-zinc-500">None listed</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        Soft Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeResume.analysis.skills.soft.length > 0 ? (
                          activeResume.analysis.skills.soft.map((skill) => (
                            <Badge key={skill}>{skill}</Badge>
                          ))
                        ) : (
                          <span className="text-xs text-zinc-500">None listed</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Strengths & Gaps */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        Key Strengths
                      </p>
                      <ul className="space-y-1.5 text-sm text-zinc-300">
                        {activeResume.analysis.strengths.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Improvement Gaps
                      </p>
                      <ul className="space-y-1.5 text-sm text-zinc-300">
                        {activeResume.analysis.gaps.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Experience */}
                  {activeResume.analysis.experience.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Experience</span>
                      </div>
                      <div className="space-y-3">
                        {activeResume.analysis.experience.map((exp, idx) => (
                          <div
                            key={`${exp.company}-${exp.role}-${idx}`}
                            className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-zinc-100">
                                {exp.role}{" "}
                                <span className="font-normal text-indigo-300">
                                  @ {exp.company}
                                </span>
                              </p>
                              {exp.duration && (
                                <span className="font-mono text-xs text-zinc-400">
                                  {exp.duration}
                                </span>
                              )}
                            </div>
                            {exp.highlights.length > 0 && (
                              <ul className="space-y-1 text-xs leading-relaxed text-zinc-400">
                                {exp.highlights.map((h) => (
                                  <li key={h}>• {h}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Projects */}
                  {activeResume.analysis.projects.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Projects</span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {activeResume.analysis.projects.map((proj, idx) => (
                          <div
                            key={`${proj.name}-${idx}`}
                            className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4 space-y-2"
                          >
                            <p className="text-sm font-semibold text-zinc-100">
                              {proj.name}
                            </p>
                            {proj.description && (
                              <p className="text-xs leading-relaxed text-zinc-400">
                                {proj.description}
                              </p>
                            )}
                            {proj.techStack.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {proj.techStack.map((tech) => (
                                  <Badge key={tech}>{tech}</Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Education */}
                  {activeResume.analysis.education.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <GraduationCap
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Education</span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {activeResume.analysis.education.map((edu, idx) => (
                          <div
                            key={`${edu.institution}-${edu.degree}-${idx}`}
                            className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-4"
                          >
                            <p className="text-sm font-semibold text-zinc-100">
                              {edu.degree}
                            </p>
                            <p className="text-xs text-zinc-400">
                              {edu.institution}
                              {edu.year ? ` · ${edu.year}` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Collapsible Extracted Text Preview */}
                  <div className="border-t border-white/[0.06] pt-4">
                    <button
                      type="button"
                      onClick={() => setShowRawText((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {showRawText ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                      {showRawText
                        ? "Hide extracted text preview"
                        : "View extracted text preview"}
                    </button>

                    {showRawText && (
                      <pre className="mt-3 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-[#07090d] p-4 font-mono text-xs leading-relaxed text-zinc-400">
                        {activeResume.rawTextPreview}
                      </pre>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
