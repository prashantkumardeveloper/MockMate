import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ProfileSettingsForm } from "@/components/layout/ProfileSettingsForm";
import { Skeleton } from "@/components/ui/Skeleton";

async function SettingsContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  return (
    <ProfileSettingsForm
      initialName={session.user.name ?? ""}
      email={session.user.email ?? ""}
      initialTargetRole={session.user.targetRole ?? ""}
      initialExperienceLevel={session.user.experienceLevel ?? "mid"}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl space-y-6">
          <Skeleton className="h-14 w-56" />
          <Skeleton className="h-80 w-full" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
