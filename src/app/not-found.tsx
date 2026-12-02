import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] px-4 text-center">
      <div className="glass-panel max-w-md rounded-2xl p-8 space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
            404 — Not Found
          </p>
          <h1 className="text-2xl font-bold text-white">Page not found</h1>
          <p className="text-sm text-zinc-400">
            The route you requested does not exist or has been moved.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 text-sm font-medium text-white hover:bg-indigo-400 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Return to MockMate
        </Link>
      </div>
    </main>
  );
}
