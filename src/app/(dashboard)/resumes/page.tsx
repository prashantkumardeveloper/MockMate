import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeResume } from "@/lib/resume-service";
import { Resume } from "@/models/Resume";
import { ResumeManager } from "@/components/resume/ResumeManager";
import { Skeleton } from "@/components/ui/Skeleton";
import type { SerializedResume } from "@/types";

async function ResumesContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  let resumes: SerializedResume[] = [];
  let loadError: string | null = null;

  try {
    await connectDB();
    const docs = await Resume.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();
    resumes = docs.map((doc) => serializeResume(doc));
  } catch (error) {
    console.error("Failed to load resumes page:", error);
    loadError =
      "Unable to load saved resumes. Check your MongoDB Atlas connection.";
  }

  return (
    <ResumeManager
      initialResumes={resumes}
      initialLoadError={loadError}
    />
  );
}

function ResumesSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Skeleton className="h-14 w-72" />
      <Skeleton className="h-52 w-full" />
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-64 lg:col-span-4" />
        <Skeleton className="h-96 lg:col-span-8" />
      </div>
    </div>
  );
}

export default function ResumesPage() {
  return (
    <Suspense fallback={<ResumesSkeleton />}>
      <ResumesContent />
    </Suspense>
  );
}
