"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, ArrowRight, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { registerSchema } from "@/lib/validators";
import type { ExperienceLevel } from "@/types";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [experienceLevel, setExperienceLevel] =
    useState<ExperienceLevel>("mid");

  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    targetRole?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const payload = {
      name,
      email,
      password,
      targetRole: targetRole.trim() || undefined,
      experienceLevel,
    };

    const parsed = registerSchema.safeParse(payload);
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flattened.name?.[0],
        email: flattened.email?.[0],
        password: flattened.password?.[0],
        targetRole: flattened.targetRole?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json()) as {
        success: boolean;
        error?: { message?: string; details?: Record<string, string[]> };
      };

      if (!response.ok || !data.success) {
        if (data.error?.details) {
          setFieldErrors({
            name: data.error.details.name?.[0],
            email: data.error.details.email?.[0],
            password: data.error.details.password?.[0],
            targetRole: data.error.details.targetRole?.[0],
          });
        }
        setFormError(
          data.error?.message ?? "Unable to create your account right now."
        );
        return;
      }

      const signInResult = await signIn("credentials", {
        email: parsed.data.email,
        password: parsed.data.password,
        redirect: false,
      });

      if (!signInResult || signInResult.error) {
        router.push("/login");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setFormError("Network error while creating your account.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card elevated className="border-white/10">
      <CardHeader className="space-y-1">
        <div className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/25">
          <UserPlus className="h-5 w-5" aria-hidden="true" />
        </div>
        <CardTitle className="text-2xl font-bold text-white">
          Create your account
        </CardTitle>
        <CardDescription>
          Start practicing tailored AI mock interviews in minutes.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Full Name"
            type="text"
            name="name"
            autoComplete="name"
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            required
          />

          <Input
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
          />

          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            hint="Minimum 8 characters."
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Target Role (optional)"
              type="text"
              name="targetRole"
              placeholder="Frontend Engineer"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              error={fieldErrors.targetRole}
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
                name="experienceLevel"
                value={experienceLevel}
                onChange={(e) =>
                  setExperienceLevel(e.target.value as ExperienceLevel)
                }
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0d0f15] px-3.5 text-sm text-zinc-100 transition-colors hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
              >
                <option value="entry">Entry / Junior</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead / Staff</option>
              </select>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            isLoading={isSubmitting}
          >
            Create Account
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t border-white/[0.06] pt-5 text-sm text-zinc-400">
        Already have an account?{" "}
        <Link
          href="/login"
          className="ml-1.5 font-medium text-indigo-400 hover:text-indigo-300"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
