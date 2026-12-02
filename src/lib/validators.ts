import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name cannot exceed 80 characters."),
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password cannot exceed 72 characters."),
  targetRole: z.string().trim().max(100).optional(),
  experienceLevel: z.enum(["entry", "mid", "senior", "lead"]).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

export const createInterviewSchema = z.object({
  resumeId: z.string().trim().optional().nullable(),
  targetRole: z
    .string()
    .trim()
    .min(2, "Target role is required.")
    .max(120, "Target role is too long."),
  experienceLevel: z.enum(["entry", "mid", "senior", "lead"]).default("mid"),
  jobDescription: z.string().trim().max(5000).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  type: z.enum(["technical", "hr", "behavioral", "system-design", "mixed"]),
  mode: z.enum(["voice", "text", "mixed"]).default("mixed"),
  questionCount: z.number().int().min(3).max(10).default(5),
});

export const generatedQuestionSchema = z.object({
  category: z.string().trim().min(2).max(80),
  prompt: z.string().trim().min(10).max(1000),
  expectedTopics: z.array(z.string().trim().min(1)).min(1).max(8),
});

const clampTen = (val: number) => Math.round(Math.max(0, Math.min(10, val)) * 10) / 10;

export const questionEvaluationSchema = z.object({
  score: z.number().transform(clampTen),
  rubric: z.object({
    correctness: z.number().transform(clampTen),
    relevance: z.number().transform(clampTen),
    clarity: z.number().transform(clampTen),
    communication: z.number().transform(clampTen),
  }),
  strengths: z.array(z.string().trim().min(1)).default([]),
  weaknesses: z.array(z.string().trim().min(1)).default([]),
  suggestedAnswer: z.string().trim().min(1),
});

export const interviewSummaryFeedbackSchema = z.object({
  verdict: z.enum(["Strong Hire", "Hire", "Borderline", "Needs Practice"]),
  executiveSummary: z.string().trim().min(1),
  topStrengths: z.array(z.string().trim().min(1)).default([]),
  areasToImprove: z.array(z.string().trim().min(1)).default([]),
  actionPlan: z.array(z.string().trim().min(1)).default([]),
});

export const submitAnswerSchema = z.object({
  questionOrder: z.number().int().min(1),
  userAnswer: z
    .string()
    .trim()
    .min(1, "Answer cannot be empty.")
    .max(10000, "Answer is too long."),
  answerMode: z.enum(["voice", "text"]),
  durationSeconds: z.number().int().min(0).max(3600).default(0),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  targetRole: z.string().trim().max(100).optional(),
  experienceLevel: z.enum(["entry", "mid", "senior", "lead"]).optional(),
});

export const resumeAnalysisSchema = z.object({
  summary: z.string().trim().min(1),
  atsScore: z.number().min(0).max(100).transform((n) => Math.round(n)),
  skills: z.object({
    technical: z.array(z.string()).default([]),
    tools: z.array(z.string()).default([]),
    soft: z.array(z.string()).default([]),
  }),
  experience: z
    .array(
      z.object({
        role: z.string(),
        company: z.string(),
        duration: z.string().default(""),
        highlights: z.array(z.string()).default([]),
      })
    )
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string(),
        techStack: z.array(z.string()).default([]),
        description: z.string().default(""),
      })
    )
    .default([]),
  education: z
    .array(
      z.object({
        degree: z.string(),
        institution: z.string(),
        year: z.string().default(""),
      })
    )
    .default([]),
  strengths: z.array(z.string()).default([]),
  gaps: z.array(z.string()).default([]),
  recommendedRoles: z.array(z.string()).default([]),
});
