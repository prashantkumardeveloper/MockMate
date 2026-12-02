import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  FileText,
  History,
  Mic,
  Sparkles,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeInterview } from "@/lib/interview-service";
import { cn, formatDate, getScoreTone } from "@/lib/utils";
import { Interview } from "@/models/Interview";
import { Resume } from "@/models/Resume";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { SerializedInterview } from "@/types";

async function DashboardOverview() {
  const session = await auth();
  const firstName = session?.user?.name?.split(" ")[0] ?? "there";

  let resumeCount = 0;
  let completedCount = 0;
  let averageScore: number | null = null;
  let recentInterviews: SerializedInterview[] = [];

  if (session?.user?.id) {
    try {
      await connectDB();

      const [resumesTotal, allUserInterviews] = await Promise.all([
        Resume.countDocuments({ userId: session.user.id }),
        Interview.find({ userId: session.user.id })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
      ]);

      resumeCount = resumesTotal;
      const completed = allUserInterviews.filter(
        (i) => i.status === "completed" && typeof i.overallScore === "number"
      );
      completedCount = completed.length;

      if (completed.length > 0) {
        const sum = completed.reduce(
          (acc, item) => acc + (item.overallScore ?? 0),
          0
        );
        averageScore = Math.round(sum / completed.length);
      }

      recentInterviews = allUserInterviews
        .slice(0, 4)
        .map((doc) => serializeInterview(doc));
    } catch (error) {
      console.error("Dashboard stats load error:", error);
    }
  }

  const avgTone = averageScore !== null ? getScoreTone(averageScore) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Badge variant="accent">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Protected Workspace
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-zinc-400">
            {session?.user?.targetRole
              ? `Preparing for ${session.user.targetRole} interviews`
              : "Upload your resume or launch a tailored AI mock interview session."}
          </p>
        </div>

        <Link
          href="/interview/new"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-sm font-medium text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-400 hover:to-violet-400"
        >
          Start Mock Interview
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed Interviews</CardDescription>
            <CardTitle className="font-mono text-3xl text-white">
              {completedCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xs text-zinc-400">
            <History className="h-4 w-4 text-indigo-400" aria-hidden="true" />
            <span>
              {completedCount > 0
                ? "View detailed reports in History."
                : "Your completed sessions will appear here."}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average Readiness Score</CardDescription>
            <CardTitle
              className={cn(
                "font-mono text-3xl",
                avgTone ? avgTone.textClass : "text-white"
              )}
            >
              {averageScore !== null ? `${averageScore}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xs text-zinc-400">
            <BarChart3
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
            <span>
              {avgTone
                ? `${avgTone.label} across ${completedCount} session${completedCount === 1 ? "" : "s"}.`
                : "Scores unlock after finishing an interview."}
            </span>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader className="pb-2">
            <CardDescription>Analyzed Resumes</CardDescription>
            <CardTitle className="font-mono text-3xl text-white">
              {resumeCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xs text-zinc-400">
            <FileText className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>
              {resumeCount > 0
                ? "Ready for personalized question generation."
                : "Upload a PDF resume for tailored questions."}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Quick Start Actions */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card elevated className="hover:border-indigo-500/30">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/25">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Upload &amp; Analyze Resume</CardTitle>
            <CardDescription>
              Extract skills, project highlights, and ATS readiness in seconds.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/resumes"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-400 hover:text-indigo-300"
            >
              Go to Resumes
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card elevated className="hover:border-indigo-500/30">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
              <Mic className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Launch AI Mock Interview</CardTitle>
            <CardDescription>
              Practice via voice or text and receive a complete report at the
              end.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/interview/new"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-400 hover:text-violet-300"
            >
              Configure Session
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Interviews */}
      {recentInterviews.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Recent Sessions
            </h2>
            <Link
              href="/history"
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              View All History
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {recentInterviews.map((item) => {
              const isCompleted = item.status === "completed";
              return (
                <Card key={item.id} className="p-4 hover:border-white/20">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {item.title}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {formatDate(item.createdAt)} · {item.difficulty}
                      </p>
                    </div>
                    <Badge variant={isCompleted ? "success" : "warning"}>
                      {isCompleted && typeof item.overallScore === "number"
                        ? `${item.overallScore}%`
                        : "In Progress"}
                    </Badge>
                  </div>
                  <div className="mt-3 pt-2 border-t border-white/[0.06]">
                    <Link
                      href={
                        isCompleted
                          ? `/history/${item.id}`
                          : `/interview/${item.id}`
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                    >
                      {isCompleted ? "Open Report" : "Resume Interview"}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-12 w-72" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      }
    >
      <DashboardOverview />
    </Suspense>
  );
}
