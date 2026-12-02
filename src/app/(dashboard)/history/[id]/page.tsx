import { Suspense } from "react";
import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeInterview } from "@/lib/interview-service";
import { Interview } from "@/models/Interview";
import { InterviewReportView } from "@/components/interview/InterviewReportView";
import { Skeleton } from "@/components/ui/Skeleton";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function ReportContent({ id }: { id: string }) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    notFound();
  }

  await connectDB();
  const interviewDoc = await Interview.findOne({
    _id: id,
    userId: session.user.id,
  }).lean();

  if (!interviewDoc) {
    notFound();
  }

  if (interviewDoc.status !== "completed") {
    redirect(`/interview/${id}`);
  }

  return <InterviewReportView interview={serializeInterview(interviewDoc)} />;
}

function ReportSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default async function InterviewReportPage({ params }: PageProps) {
  const { id } = await params;

  return (
    <Suspense fallback={<ReportSkeleton />}>
      <ReportContent id={id} />
    </Suspense>
  );
}
