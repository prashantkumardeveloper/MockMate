import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeResume } from "@/lib/resume-service";
import { Resume } from "@/models/Resume";
import { InterviewSetupForm } from "@/components/interview/InterviewSetupForm";
import { Skeleton } from "@/components/ui/Skeleton";
import type { SerializedResume } from "@/types";

async function NewInterviewContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  let resumes: SerializedResume[] = [];
  try {
    await connectDB();
    const docs = await Resume.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();
    resumes = docs.map((doc) => serializeResume(doc));
  } catch (error) {
    console.error("Failed to load resumes for interview setup:", error);
  }

  return (
    <InterviewSetupForm
      resumes={resumes}
      defaultTargetRole={session.user.targetRole}
      defaultExperienceLevel={session.user.experienceLevel ?? "mid"}
    />
  );
}

function NewInterviewSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Skeleton className="h-14 w-80" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function NewInterviewPage() {
  return (
    <Suspense fallback={<NewInterviewSkeleton />}>
      <NewInterviewContent />
    </Suspense>
  );
}
