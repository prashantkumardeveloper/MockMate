export type ExperienceLevel = "entry" | "mid" | "senior" | "lead";
export type AuthProviderType = "credentials" | "google" | "github";

export type InterviewDifficulty = "easy" | "medium" | "hard";
export type InterviewType =
  | "technical"
  | "hr"
  | "behavioral"
  | "system-design"
  | "mixed";
export type InterviewMode = "voice" | "text" | "mixed";
export type InterviewStatus = "in_progress" | "completed";
export type InterviewVerdict =
  | "Strong Hire"
  | "Hire"
  | "Borderline"
  | "Needs Practice";

export interface ResumeSkillGroups {
  technical: string[];
  tools: string[];
  soft: string[];
}

export interface ResumeExperienceItem {
  role: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface ResumeProjectItem {
  name: string;
  techStack: string[];
  description: string;
}

export interface ResumeEducationItem {
  degree: string;
  institution: string;
  year: string;
}

export interface ResumeAnalysis {
  summary: string;
  atsScore: number;
  skills: ResumeSkillGroups;
  experience: ResumeExperienceItem[];
  projects: ResumeProjectItem[];
  education: ResumeEducationItem[];
  strengths: string[];
  gaps: string[];
  recommendedRoles: string[];
}

export interface SerializedResume {
  id: string;
  fileName: string;
  fileSize: number;
  rawTextPreview: string;
  rawTextLength: number;
  analysis: ResumeAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface ClientInterviewQuestion {
  order: number;
  category: string;
  prompt: string;
  userAnswer?: string;
  answerMode?: "voice" | "text";
  durationSeconds?: number;
  answeredAt?: string;
  evaluation?: QuestionEvaluation;
}

export interface SerializedInterview {
  id: string;
  resumeId: string | null;
  title: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  jobDescription?: string;
  difficulty: InterviewDifficulty;
  type: InterviewType;
  mode: InterviewMode;
  status: InterviewStatus;
  totalQuestions: number;
  questions: ClientInterviewQuestion[];
  overallScore?: number;
  summaryFeedback?: InterviewSummaryFeedback;
  startedAt: string;
  completedAt?: string;
  createdAt: string;
}

export interface QuestionRubric {
  correctness: number;
  relevance: number;
  clarity: number;
  communication: number;
}

export interface QuestionEvaluation {
  score: number; // Out of 10 (0-10)
  rubric: QuestionRubric; // Each metric out of 10 (0-10)
  strengths: string[];
  weaknesses: string[];
  suggestedAnswer: string;
}

export interface InterviewQuestionItem {
  order: number;
  category: string;
  prompt: string;
  expectedTopics: string[];
  userAnswer?: string;
  answerMode?: "voice" | "text";
  durationSeconds?: number;
  answeredAt?: string;
  evaluation?: QuestionEvaluation;
}

export interface InterviewSummaryFeedback {
  verdict: InterviewVerdict;
  executiveSummary: string;
  topStrengths: string[];
  areasToImprove: string[];
  actionPlan: string[];
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
