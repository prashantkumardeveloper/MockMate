"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertCircle, CheckCircle2, Settings } from "lucide-react";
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
import { updateProfileSchema } from "@/lib/validators";
import type { ExperienceLevel } from "@/types";

interface ProfileSettingsFormProps {
  initialName: string;
  email: string;
  initialTargetRole: string;
  initialExperienceLevel: ExperienceLevel;
}

export function ProfileSettingsForm({
  initialName,
  email,
  initialTargetRole,
  initialExperienceLevel,
}: ProfileSettingsFormProps) {
  const router = useRouter();
  const { update } = useSession();

  const [name, setName] = useState(initialName);
  const [targetRole, setTargetRole] = useState(initialTargetRole);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initialExperienceLevel
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = updateProfileSchema.safeParse({
      name,
      targetRole: targetRole.trim(),
      experienceLevel,
    });

    if (!parsed.success) {
      setErrorMessage("Please enter a valid name (at least 2 characters).");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json()) as {
        success: boolean;
        data?: {
          name: string;
          targetRole: string;
          experienceLevel: ExperienceLevel;
        };
        error?: { message?: string };
      };

      if (!response.ok || !data.success || !data.data) {
        setErrorMessage(data.error?.message ?? "Failed to update settings.");
        return;
      }

      await update({
        name: data.data.name,
        targetRole: data.data.targetRole,
        experienceLevel: data.data.experienceLevel,
      });

      setSuccessMessage("Profile preferences saved.");
      router.refresh();
    } catch {
      setErrorMessage("Network error while saving settings.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <Badge variant="accent">
          <Settings className="h-3 w-3" aria-hidden="true" />
          Account Preferences
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Settings
        </h1>
        <p className="text-sm text-zinc-400">
          Update your profile details and default interview targeting.
        </p>
      </div>

      <Card elevated>
        <CardHeader>
          <CardTitle>Profile Details</CardTitle>
          <CardDescription>
            These defaults pre-fill new mock interview configurations.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </div>
            )}

            <Input label="Email" value={email} disabled />

            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Default Target Role"
              placeholder="e.g. Full Stack Engineer"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="settingsExperienceLevel"
                className="text-sm font-medium text-zinc-300"
              >
                Experience Level
              </label>
              <select
                id="settingsExperienceLevel"
                value={experienceLevel}
                onChange={(e) =>
                  setExperienceLevel(e.target.value as ExperienceLevel)
                }
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0d0f15] px-3.5 text-sm text-zinc-100 hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
              >
                <option value="entry">Entry / Junior</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead / Staff</option>
              </select>
            </div>

            <div className="pt-2">
              <Button type="submit" isLoading={isSaving}>
                Save Preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
