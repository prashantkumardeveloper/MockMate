import { ApiError, GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  generatedQuestionSchema,
  interviewSummaryFeedbackSchema,
  questionEvaluationSchema,
  resumeAnalysisSchema,
} from "@/lib/validators";
import type {
  ExperienceLevel,
  InterviewDifficulty,
  InterviewSummaryFeedback,
  InterviewType,
  QuestionEvaluation,
  ResumeAnalysis,
} from "@/types";

/**
 * Verified active Gemini Flash models from @google/genai v3.6+ and ai.google.dev
 * (replacing retired gemini-2.5-* models which return 404 for newer keys).
 */
export const VERIFIED_GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
] as const;

const MODEL_CACHE_TTL_MS = 15 * 60 * 1000;
const PER_ATTEMPT_TIMEOUT_MS = 15000;
let cachedResolvedModel: { name: string; expiresAt: number } | null = null;

export class GeminiRequestError extends Error {
  code: string;
  status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = "GeminiRequestError";
    this.code = code;
    this.status = status;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiRequestError(
      "MISSING_API_KEY",
      500,
      "AI resume analysis is not configured. Missing GEMINI_API_KEY."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function getSafeErrorSummary(error: unknown): {
  name: string;
  status?: number;
  message: string;
} {
  const rawName = error instanceof Error ? error.name : "UnknownError";
  const rawStatus =
    error instanceof ApiError
      ? error.status
      : typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status
        : undefined;
  const rawMessage =
    error instanceof Error ? error.message : "Unexpected error";

  // Redact any API key or query token before logging
  const sanitized = rawMessage
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_KEY]")
    .replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .slice(0, 300);

  return {
    name: rawName,
    ...(rawStatus !== undefined ? { status: rawStatus } : {}),
    message: sanitized,
  };
}

function getErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) {
    return error.status;
  }
  const status = (error as { status?: unknown })?.status;
  return typeof status === "number" ? status : undefined;
}

function isModelNotFoundError(error: unknown): boolean {
  if (getErrorStatus(error) === 404) {
    return true;
  }
  if (error instanceof Error) {
    return /\b404\b|not found|no longer available/i.test(error.message);
  }
  return false;
}

function isAuthError(error: unknown): boolean {
  const status = getErrorStatus(error);
  return status === 401 || status === 403;
}

function isRateLimitError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 429) return true;
  return (
    error instanceof Error &&
    /\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(error.message)
  );
}

function isTransientOrOverloadError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 500 || status === 502 || status === 503 || status === 504 || status === 408) {
    return true;
  }
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return true;
    }
    return /UNAVAILABLE|high demand|overloaded|timed out|timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
      error.message
    );
  }
  return false;
}

function toUserFacingGeminiError(
  error: unknown,
  contextLabel: string
): GeminiRequestError {
  if (error instanceof GeminiRequestError) {
    return error;
  }
  if (isAuthError(error)) {
    return new GeminiRequestError(
      "AI_AUTH_ERROR",
      502,
      "AI service authentication failed. Please verify the Gemini API key."
    );
  }
  if (isRateLimitError(error)) {
    return new GeminiRequestError(
      "AI_RATE_LIMITED",
      429,
      "AI service rate limit reached. Please wait a moment and try again."
    );
  }
  if (isTransientOrOverloadError(error)) {
    return new GeminiRequestError(
      "AI_TEMPORARILY_UNAVAILABLE",
      503,
      "AI models are currently experiencing high demand. Please try again in a few seconds."
    );
  }
  return new GeminiRequestError(
    "AI_GENERATION_FAILED",
    502,
    `AI failed during ${contextLabel}. Please try again.`
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeModelId(name: string): string {
  return name.replace(/^models\//, "").trim();
}

function isEligibleTextJsonModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  if (!lower.startsWith("gemini-")) return false;
  if (lower.startsWith("gemini-1.")) {
    return false;
  }
  const blockedFragments = [
    "-tts",
    "-image",
    "-transcribe",
    "-live",
    "-robotics",
    "embedding",
    "lyria",
    "imagen",
    "veo",
  ];
  return !blockedFragments.some((frag) => lower.includes(frag));
}

async function discoverCompatibleModels(ai: GoogleGenAI): Promise<string[]> {
  const discovered: string[] = [];
  try {
    const pager = await ai.models.list();
    for await (const entry of pager) {
      if (!entry.name) continue;
      const modelId = normalizeModelId(entry.name);
      const supportsGenerate =
        !entry.supportedActions ||
        entry.supportedActions.includes("generateContent");
      if (supportsGenerate && isEligibleTextJsonModel(modelId)) {
        discovered.push(modelId);
      }
    }
  } catch (listError) {
    console.warn("[Gemini] Model discovery failed:", getSafeErrorSummary(listError));
    return [];
  }

  // Prefer stable Flash models over preview/pro variants
  const priorityOrder = [
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
  ];

  return discovered.sort((a, b) => {
    const idxA = priorityOrder.indexOf(a);
    const idxB = priorityOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    const aFlash = a.includes("flash") ? 0 : 1;
    const bFlash = b.includes("flash") ? 0 : 1;
    return aFlash - bFlash;
  });
}

function getInitialCandidateModels(): string[] {
  const candidates: string[] = [];
  const envModel = process.env.GEMINI_MODEL?.trim();
  if (envModel) {
    candidates.push(normalizeModelId(envModel));
  }
  if (cachedResolvedModel && cachedResolvedModel.expiresAt > Date.now()) {
    candidates.push(cachedResolvedModel.name);
  }
  for (const model of VERIFIED_GEMINI_MODELS) {
    candidates.push(model);
  }
  return Array.from(new Set(candidates));
}

async function generateStructuredJson<T>(options: {
  prompt: string;
  schema: Schema;
  temperature: number;
  contextLabel: string;
  parse: (raw: unknown) => T;
}): Promise<T> {
  const ai = getGeminiClient();
  const tried = new Set<string>();
  let lastError: unknown = null;

  const tryModels = async (modelList: string[]): Promise<T | null> => {
    for (const model of modelList) {
      if (tried.has(model)) continue;
      tried.add(model);

      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.prompt,
          config: {
            temperature: options.temperature,
            responseMimeType: "application/json",
            responseSchema: options.schema,
            abortSignal: AbortSignal.timeout(PER_ATTEMPT_TIMEOUT_MS),
          },
        });

        const text = response.text;
        if (!text) {
          throw new GeminiRequestError(
            "AI_EMPTY_RESPONSE",
            502,
            `AI returned an empty response during ${options.contextLabel}.`
          );
        }

        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(text);
        } catch {
          throw new GeminiRequestError(
            "AI_INVALID_JSON",
            502,
            `AI returned malformed JSON during ${options.contextLabel}.`
          );
        }

        const result = options.parse(parsedJson);
        cachedResolvedModel = {
          name: model,
          expiresAt: Date.now() + MODEL_CACHE_TTL_MS,
        };
        return result;
      } catch (error) {
        lastError = error;
        const safe = getSafeErrorSummary(error);
        console.error("[Gemini] generateContent failed", {
          context: options.contextLabel,
          model,
          status: safe.status,
          errorName: safe.name,
          message: safe.message,
        });

        // Auth errors won't recover on another model
        if (isAuthError(error)) {
          throw toUserFacingGeminiError(error, options.contextLabel);
        }

        // Fall back to next verified model on 404, 503 overload, timeout, or 429 rate-limit
        if (
          isModelNotFoundError(error) ||
          isTransientOrOverloadError(error) ||
          isRateLimitError(error)
        ) {
          if (cachedResolvedModel?.name === model) {
            cachedResolvedModel = null;
          }
          await sleep(200);
          continue;
        }

        throw toUserFacingGeminiError(error, options.contextLabel);
      }
    }
    return null;
  };

  // 1. Try configured / cached / verified current Gemini models
  const initialResult = await tryModels(getInitialCandidateModels());
  if (initialResult !== null) {
    return initialResult;
  }

  // 2. If initial candidates failed (e.g. 404 or 503), discover active models for this API key
  const discoveredModels = await discoverCompatibleModels(ai);
  if (discoveredModels.length > 0) {
    const discoveredResult = await tryModels(discoveredModels);
    if (discoveredResult !== null) {
      return discoveredResult;
    }
  }

  throw toUserFacingGeminiError(lastError, options.contextLabel);
}

const resumeResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description:
        "2-3 sentence professional summary of the candidate's profile and seniority.",
    },
    atsScore: {
      type: Type.INTEGER,
      description:
        "Resume quality and ATS readiness score from 0 to 100 based on clarity, impact metrics, and structure.",
    },
    skills: {
      type: Type.OBJECT,
      properties: {
        technical: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Programming languages, frameworks, and core technical skills.",
        },
        tools: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Platforms, databases, cloud services, and developer tools.",
        },
        soft: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Leadership, communication, and collaboration skills evidenced.",
        },
      },
      required: ["technical", "tools", "soft"],
    },
    experience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          company: { type: Type.STRING },
          duration: { type: Type.STRING },
          highlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["role", "company", "duration", "highlights"],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          techStack: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          description: { type: Type.STRING },
        },
        required: ["name", "techStack", "description"],
      },
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          degree: { type: Type.STRING },
          institution: { type: Type.STRING },
          year: { type: Type.STRING },
        },
        required: ["degree", "institution", "year"],
      },
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 strongest signals from the resume.",
    },
    gaps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 constructive improvements or missing impact details.",
    },
    recommendedRoles: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-4 target job titles suited for this candidate.",
    },
  },
  required: [
    "summary",
    "atsScore",
    "skills",
    "experience",
    "projects",
    "education",
    "strengths",
    "gaps",
    "recommendedRoles",
  ],
};

/**
 * Analyze extracted resume text using Google Gemini and return validated structured insights.
 */
export async function analyzeResumeWithGemini(
  rawText: string
): Promise<ResumeAnalysis> {
  const prompt = [
    "You are an expert technical recruiter and ATS resume analyzer.",
    "Analyze the candidate resume text below and extract structured information accurately.",
    "Do not invent employers, degrees, or projects that are not present in the resume text.",
    "Keep each highlight concise and specific.",
    "",
    "RESUME TEXT:",
    rawText.slice(0, 20000),
  ].join("\n");

  return generateStructuredJson({
    prompt,
    schema: resumeResponseSchema,
    temperature: 0.2,
    contextLabel: "resume analysis",
    parse: (raw) => resumeAnalysisSchema.parse(raw),
  });
}

const singleQuestionResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    category: {
      type: Type.STRING,
      description:
        "Short topic label, e.g. 'React State Management', 'Behavioral / Ownership', 'HR / Career Motivation', or 'System Design'.",
    },
    prompt: {
      type: Type.STRING,
      description:
        "Clear, realistic, single interview question to ask the candidate directly.",
    },
    expectedTopics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "3-5 key concepts, signals, or STAR elements a strong answer should cover.",
    },
  },
  required: ["category", "prompt", "expectedTopics"],
};

export interface GenerateQuestionInput {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  difficulty: InterviewDifficulty;
  type: InterviewType;
  questionNumber: number;
  totalQuestions: number;
  resumeAnalysis?: ResumeAnalysis;
  jobDescription?: string;
  previousQuestions: Array<{
    order: number;
    category: string;
    prompt: string;
    userAnswer?: string;
  }>;
}

const typeInstructions: Record<InterviewType, string> = {
  technical:
    "Ask a focused Technical interview question assessing core engineering fundamentals, debugging, architecture, or practical trade-offs relevant to the role and candidate skills.",
  hr: "Ask an HR interview question assessing cultural alignment, motivation for the role, work style, adaptability, communication, or career goals.",
  behavioral:
    "Ask a Behavioral interview question designed for a STAR-method response (conflict resolution, ownership, failure recovery, teamwork, or stakeholder communication).",
  "system-design":
    "Ask a System Design question covering scalability, data modeling, APIs, caching, reliability, or trade-offs appropriate for the candidate's seniority.",
  mixed:
    "Balance the interview across Technical, Behavioral, and HR dimensions depending on what has already been asked in previous questions.",
};

/**
 * Generate a single personalized interview question using Google Gemini.
 */
export async function generateInterviewQuestionWithGemini(
  input: GenerateQuestionInput
): Promise<{
  category: string;
  prompt: string;
  expectedTopics: string[];
}> {
  const resumeSection = input.resumeAnalysis
    ? [
        "PARSED CANDIDATE RESUME DATA:",
        `Summary: ${input.resumeAnalysis.summary}`,
        `Technical Skills: ${input.resumeAnalysis.skills.technical.join(", ") || "N/A"}`,
        `Tools: ${input.resumeAnalysis.skills.tools.join(", ") || "N/A"}`,
        `Soft Skills: ${input.resumeAnalysis.skills.soft.join(", ") || "N/A"}`,
        `Experience: ${input.resumeAnalysis.experience
          .slice(0, 4)
          .map((e) => `${e.role} at ${e.company} (${e.duration}): ${e.highlights.slice(0, 2).join("; ")}`)
          .join(" | ") || "N/A"}`,
        `Projects: ${input.resumeAnalysis.projects
          .slice(0, 4)
          .map((p) => `${p.name} [${p.techStack.join(", ")}]: ${p.description}`)
          .join(" | ") || "N/A"}`,
        `Education: ${input.resumeAnalysis.education
          .slice(0, 2)
          .map((ed) => `${ed.degree} - ${ed.institution}`)
          .join(" | ") || "N/A"}`,
      ].join("\n")
    : "PARSED CANDIDATE RESUME DATA: None provided (tailor strictly to role, experience level, and job description).";

  const previousSection =
    input.previousQuestions.length > 0
      ? [
          "ALREADY ASKED QUESTIONS (DO NOT REPEAT OR CLOSELY PARAPHRASE):",
          ...input.previousQuestions.map(
            (q) =>
              `Q${q.order} [${q.category}]: ${q.prompt}${
                q.userAnswer
                  ? ` | Candidate brief answer: ${q.userAnswer.slice(0, 300)}`
                  : ""
              }`
          ),
        ].join("\n")
      : "ALREADY ASKED QUESTIONS: None (this is the opening question).";

  const prompt = [
    "You are a senior interviewer conducting a realistic mock interview.",
    `Target Job Role: ${input.targetRole}`,
    `Candidate Experience Level: ${input.experienceLevel}`,
    `Difficulty Level: ${input.difficulty}`,
    `Interview Type: ${input.type}`,
    `Question Progress: Question ${input.questionNumber} of ${input.totalQuestions}`,
    "",
    `INTERVIEW TYPE GUIDANCE: ${typeInstructions[input.type]}`,
    input.jobDescription
      ? `JOB DESCRIPTION CONTEXT:\n${input.jobDescription.slice(0, 2500)}`
      : "",
    "",
    resumeSection,
    "",
    previousSection,
    "",
    "INSTRUCTIONS:",
    "- Generate ONLY ONE clear, specific, natural-sounding interview question.",
    "- Personalize the question to the candidate's resume projects, skills, or background when resume data is present.",
    "- Calibrate complexity strictly to the selected difficulty (easy, medium, hard) and experience level.",
    "- Do not include answer hints or numbering inside the prompt text.",
  ]
    .filter(Boolean)
    .join("\n");

  return generateStructuredJson({
    prompt,
    schema: singleQuestionResponseSchema,
    temperature: 0.55,
    contextLabel: "question generation",
    parse: (raw) => generatedQuestionSchema.parse(raw),
  });
}

const evaluationResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    score: {
      type: Type.NUMBER,
      description: "Overall answer score out of 10 (e.g. 7.5 or 8).",
    },
    rubric: {
      type: Type.OBJECT,
      properties: {
        correctness: {
          type: Type.NUMBER,
          description: "Technical/factual correctness score out of 10.",
        },
        relevance: {
          type: Type.NUMBER,
          description: "Relevance to the question asked out of 10.",
        },
        clarity: {
          type: Type.NUMBER,
          description: "Structure and clarity (e.g. STAR / logical flow) out of 10.",
        },
        communication: {
          type: Type.NUMBER,
          description: "Professional communication quality out of 10.",
        },
      },
      required: ["correctness", "relevance", "clarity", "communication"],
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-4 specific strengths in the candidate's answer.",
    },
    weaknesses: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-4 specific weaknesses, missing concepts, or gaps.",
    },
    suggestedAnswer: {
      type: Type.STRING,
      description:
        "A high-scoring sample answer tailored to the role and difficulty level.",
    },
  },
  required: [
    "score",
    "rubric",
    "strengths",
    "weaknesses",
    "suggestedAnswer",
  ],
};

export interface EvaluateAnswerInput {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  difficulty: InterviewDifficulty;
  type: InterviewType;
  category: string;
  prompt: string;
  expectedTopics: string[];
  userAnswer: string;
}

/**
 * Evaluate a single candidate answer using Gemini structured JSON output.
 */
export async function evaluateAnswerWithGemini(
  input: EvaluateAnswerInput
): Promise<QuestionEvaluation> {
  const prompt = [
    "You are an objective, thorough senior hiring panel evaluator.",
    `Target Role: ${input.targetRole}`,
    `Experience Level: ${input.experienceLevel}`,
    `Difficulty: ${input.difficulty}`,
    `Interview Type: ${input.type}`,
    `Question Category: ${input.category}`,
    "",
    `INTERVIEW QUESTION: ${input.prompt}`,
    input.expectedTopics.length > 0
      ? `EXPECTED KEY POINTS: ${input.expectedTopics.join(", ")}`
      : "",
    "",
    `CANDIDATE ANSWER:\n${input.userAnswer.slice(0, 8000)}`,
    "",
    "SCORING INSTRUCTIONS:",
    "- Score out of 10 (0 = completely off-topic/empty, 5 = basic/incomplete, 7-8 = solid, 9-10 = exemplary).",
    "- Grade correctness, relevance, clarity, and communication each out of 10.",
    "- Be fair if the answer is a spoken transcript (ignore minor speech-to-text punctuation quirks; focus on substance and clarity).",
    "- Provide concrete strengths, specific weaknesses/gaps, and a concise improved sample answer.",
  ]
    .filter(Boolean)
    .join("\n");

  return generateStructuredJson({
    prompt,
    schema: evaluationResponseSchema,
    temperature: 0.25,
    contextLabel: "answer evaluation",
    parse: (raw) => questionEvaluationSchema.parse(raw),
  });
}

const reportResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    verdict: {
      type: Type.STRING,
      enum: ["Strong Hire", "Hire", "Borderline", "Needs Practice"],
    },
    executiveSummary: {
      type: Type.STRING,
      description: "3-4 sentence holistic summary of interview performance.",
    },
    topStrengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 recurring strengths observed across the interview.",
    },
    areasToImprove: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 key weaknesses or recurring improvement areas.",
    },
    actionPlan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 concrete next steps for the candidate to practice.",
    },
  },
  required: [
    "verdict",
    "executiveSummary",
    "topStrengths",
    "areasToImprove",
    "actionPlan",
  ],
};

export interface GenerateReportInput {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  difficulty: InterviewDifficulty;
  type: InterviewType;
  overallScore: number;
  questions: Array<{
    order: number;
    category: string;
    prompt: string;
    userAnswer?: string;
    evaluation?: QuestionEvaluation;
  }>;
}

/**
 * Generate a final holistic interview performance report from evaluated answers.
 */
export async function generateInterviewReportWithGemini(
  input: GenerateReportInput
): Promise<InterviewSummaryFeedback> {
  const questionSummaries = input.questions
    .filter((q) => q.userAnswer?.trim() && q.evaluation)
    .map((q) => {
      const ev = q.evaluation!;
      return [
        `Q${q.order} [${q.category}] — Score: ${ev.score}/10 (Correctness ${ev.rubric.correctness}/10, Relevance ${ev.rubric.relevance}/10, Clarity ${ev.rubric.clarity}/10, Communication ${ev.rubric.communication}/10)`,
        `Question: ${q.prompt}`,
        `Strengths: ${ev.strengths.join("; ")}`,
        `Weaknesses: ${ev.weaknesses.join("; ")}`,
      ].join("\n");
    })
    .join("\n\n");

  const prompt = [
    "You are an executive interview coach summarizing a candidate's completed mock interview.",
    `Target Role: ${input.targetRole}`,
    `Experience Level: ${input.experienceLevel}`,
    `Difficulty: ${input.difficulty}`,
    `Interview Type: ${input.type}`,
    `Overall Interview Score: ${input.overallScore}/100 (${(input.overallScore / 10).toFixed(1)}/10)`,
    "",
    "QUESTION-WISE EVALUATIONS:",
    questionSummaries,
    "",
    "INSTRUCTIONS:",
    "- Assign a fair verdict matching the overall score and question evidence ('Strong Hire' >= 85, 'Hire' 70-84, 'Borderline' 55-69, 'Needs Practice' < 55).",
    "- Synthesize top strengths, key weaknesses/areas to improve, and a practical 3-5 step action plan.",
  ].join("\n");

  return generateStructuredJson({
    prompt,
    schema: reportResponseSchema,
    temperature: 0.3,
    contextLabel: "final report generation",
    parse: (raw) => interviewSummaryFeedbackSchema.parse(raw),
  });
}
