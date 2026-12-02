import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeInterview } from "@/lib/interview-service";
import { Interview } from "@/models/Interview";
import { InterviewHistoryList } from "@/components/interview/InterviewHistoryList";
import { Skeleton } from "@/components/ui/Skeleton";
import type { SerializedInterview } from "@/types";

async function HistoryContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  let interviews: SerializedInterview[] = [];
  let loadError: string | null = null;

  try {
    await connectDB();
    const docs = await Interview.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();
    interviews = docs.map((doc) => serializeInterview(doc));
  } catch (error) {
    console.error("Failed to load interview history:", error);
    loadError =
      "Unable to load interview history. Check your MongoDB Atlas connection.";
  }

  return (
    <InterviewHistoryList
      initialInterviews={interviews}
      initialLoadError={loadError}
    />
  );
}

function HistorySkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Skeleton className="h-14 w-72" />
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<HistorySkeleton />}>
      <HistoryContent />
    </Suspense>
  );
}
