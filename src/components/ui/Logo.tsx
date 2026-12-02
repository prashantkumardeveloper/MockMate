import Link from "next/link";
import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogoProps {
  href?: string;
  className?: string;
  showText?: boolean;
}

export function Logo({ href = "/", className, showText = true }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 group", className)}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25 ring-1 ring-white/20 transition-transform duration-200 group-hover:scale-105">
        <Mic className="h-4 w-4" aria-hidden="true" />
      </span>
      {showText && (
        <span className="text-lg font-bold tracking-tight text-white">
          Mock<span className="text-indigo-400">Mate</span>
        </span>
      )}
    </Link>
  );
}
