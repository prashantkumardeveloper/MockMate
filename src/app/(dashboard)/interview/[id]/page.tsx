import { Suspense } from "react";
import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeInterview } from "@/lib/interview-service";
import { Interview } from "@/models/Interview";
import { InterviewSessionView } from "@/components/interview/InterviewSessionView";
import { Skeleton } from "@/components/ui/Skeleton";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function InterviewSessionContent({ id }: { id: string }) {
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

  return (
    <InterviewSessionView initialInterview={serializeInterview(interviewDoc)} />
  );
}

function InterviewSessionSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Skeleton className="h-14 w-72" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default async function InterviewSessionPage({ params }: PageProps) {
  const { id } = await params;

  return (
    <Suspense fallback={<InterviewSessionSkeleton />}>
      <InterviewSessionContent id={id} />
    </Suspense>
  );
}
