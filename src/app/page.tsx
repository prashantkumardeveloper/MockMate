"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  FileText,
  Mail,
  Mic,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Logo } from "@/components/ui/Logo";
import { ScoreRing } from "@/components/ui/ScoreRing";

const highlights = [
  {
    icon: FileText,
    title: "Resume Intelligence",
    description:
      "Upload your PDF resume to extract skills, projects, ATS score, and tailored interview focus areas.",
  },
  {
    icon: Mic,
    title: "Voice & Text Sessions",
    description:
      "Answer naturally via Web Speech API or switch seamlessly to text without distracting mid-session scores.",
  },
  {
    icon: BarChart3,
    title: "Complete Post-Interview Reports",
    description:
      "Receive overall scores, question-by-question critiques, strengths, weaknesses, and sample answers.",
  },
];

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-[#09090b] bg-grid-pattern">
      {/* Ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.18),transparent_65%)]"
      />

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-white/[0.06] bg-[#09090b]/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-3">
            <Badge variant="accent" className="hidden sm:inline-flex">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI Interview Platform
            </Badge>
            <Link
              href="/login"
              className="inline-flex h-8 items-center justify-center rounded-lg border border-white/15 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.05] hover:border-white/25"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex h-8 items-center justify-center rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-3 text-xs font-medium text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-400 hover:to-violet-400"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-6 lg:col-span-7"
          >
            <Badge variant="accent">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Phase 1 Foundation Ready
            </Badge>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Master Every Interview with{" "}
              <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-cyan-400 bg-clip-text text-transparent">
                MockMate AI
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              Upload your resume, practice realistic voice or text interviews
              tailored to your experience, and unlock deep performance reports
              when you finish.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500 px-6 text-base font-medium text-white shadow-lg shadow-indigo-500/20 border border-indigo-400/20 transition-all hover:from-indigo-400 hover:to-violet-400"
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/15 px-6 text-base font-medium text-zinc-200 transition-colors hover:bg-white/[0.05] hover:border-white/25"
              >
                Sign In
              </Link>
            </div>
          </motion.div>

          {/* Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <Card elevated className="overflow-hidden border-white/10">
              <CardHeader className="border-b border-white/[0.06] bg-white/[0.02]">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    Post-Interview Report Preview
                  </CardTitle>
                  <Badge variant="success">Strong Hire</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 pt-6">
                <div className="flex items-center gap-5">
                  <ScoreRing score={88} size={104} label="Overall" />
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-6">
                      <span className="text-zinc-400">Technical Accuracy</span>
                      <span className="font-mono font-semibold text-emerald-400">
                        91%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-6">
                      <span className="text-zinc-400">Clarity &amp; STAR</span>
                      <span className="font-mono font-semibold text-indigo-400">
                        86%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-6">
                      <span className="text-zinc-400">System Depth</span>
                      <span className="font-mono font-semibold text-cyan-400">
                        87%
                      </span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-[#0b0d13] p-3.5 text-xs leading-relaxed text-zinc-400">
                  Scores stay hidden during your live session so you stay
                  focused, then unlock in a full question-by-question breakdown.
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Responsive Feature Grid */}
        <section className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.15 + idx * 0.06 }}
              >
                <Card className="h-full hover:border-indigo-500/30">
                  <CardHeader>
                    <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/25">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-zinc-400">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </section>
      </main>

      {/* Footer with Contact & Support */}
      <footer className="relative z-10 mt-12 border-t border-white/[0.08] bg-[#09090b]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <Logo />
              <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
                AI-powered resume intelligence, voice and text mock interviews,
                and actionable performance feedback built for modern candidates.
              </p>
            </div>

            <section
              aria-labelledby="contact-support-heading"
              className="lg:col-span-7"
            >
              <Card elevated className="border-indigo-500/20 bg-gradient-to-br from-[#141722]/90 via-[#11131a]/90 to-violet-950/20">
                <CardContent className="space-y-4 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="contact-support-heading"
                      className="text-base font-semibold tracking-tight text-white"
                    >
                      Contact &amp; Support
                    </h2>
                    <Badge variant="accent">Support</Badge>
                  </div>

                  <p className="text-sm text-zinc-400">
                    Questions, feedback, or technical assistance? Reach out
                    directly.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <a
                      href="mailto:developer.prashant.kumar@gmail.com"
                      className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0b0d13] p-3.5 transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/[0.06]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                          Support Email
                        </p>
                        <p className="truncate font-mono text-xs text-zinc-200 group-hover:text-indigo-300">
                          developer.prashant.kumar@gmail.com
                        </p>
                      </div>
                    </a>

                    <a
                      href="tel:+918102985206"
                      className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0b0d13] p-3.5 transition-colors hover:border-violet-500/40 hover:bg-violet-500/[0.06]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-violet-300 ring-1 ring-violet-500/30">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                          Support Mobile
                        </p>
                        <p className="truncate font-mono text-xs text-zinc-200 group-hover:text-violet-300">
                          +91 8102985206
                        </p>
                      </div>
                    </a>
                  </div>
                </CardContent>
              </Card>
            </section>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] pt-6 text-xs text-zinc-500 sm:flex-row">
            <p>MockMate — AI Mock Interview Platform</p>
            <p className="font-medium text-zinc-300">
              Developed by{" "}
              <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
                Prashant Kumar
              </span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
