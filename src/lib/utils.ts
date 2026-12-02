import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind CSS classes safely while resolving conflicting utilities.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format an ISO date or Date instance into a concise readable date string.
 */
export function formatDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/**
 * Format elapsed seconds into mm:ss display.
 */
export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Return semantic color tokens for a 0-100 score.
 */
export function getScoreTone(score: number): {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
} {
  if (score >= 85) {
    return {
      label: "Excellent",
      textClass: "text-emerald-400",
      bgClass: "bg-emerald-500/15",
      borderClass: "border-emerald-500/30",
    };
  }
  if (score >= 70) {
    return {
      label: "Strong",
      textClass: "text-indigo-400",
      bgClass: "bg-indigo-500/15",
      borderClass: "border-indigo-500/30",
    };
  }
  if (score >= 50) {
    return {
      label: "Developing",
      textClass: "text-amber-400",
      bgClass: "bg-amber-500/15",
      borderClass: "border-amber-500/30",
    };
  }
  return {
    label: "Needs Work",
    textClass: "text-rose-400",
    bgClass: "bg-rose-500/15",
    borderClass: "border-rose-500/30",
  };
}
