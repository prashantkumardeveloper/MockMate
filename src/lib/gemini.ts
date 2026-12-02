import { GoogleGenAI, Type, type Schema } from "@google/genai";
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

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY environment variable is missing. Configure it in .env.local or your deployment settings."
    );
  }
  return new GoogleGenAI({ apiKey });
}

async function generateStructuredJson<T>(options: {
  prompt: string;
  schema: Schema;
  temperature: number;
  contextLabel: string;
  parse: (raw: unknown) => T;
}): Promise<T> {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

  const response = await ai.models.generateContent({
    model,
    contents: options.prompt,
    config: {
      temperature: options.temperature,
      responseMimeType: "application/json",
      responseSchema: options.schema,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error(
      `Gemini returned an empty response during ${options.contextLabel}.`
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new Error(
      `Gemini returned invalid JSON during ${options.contextLabel}.`
    );
  }

  return options.parse(parsedJson);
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
