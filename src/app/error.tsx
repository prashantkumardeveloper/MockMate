"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error.message);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] px-4 text-center">
      <div className="glass-panel max-w-md rounded-2xl p-8 space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-white">
            Unexpected application error
          </h1>
          <p className="text-sm text-zinc-400">
            Something went wrong while loading this page. Please try again or
            return home.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-medium text-zinc-200 hover:bg-white/[0.05]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
