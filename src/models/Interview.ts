import mongoose, { Schema, type Document, type Model } from "mongoose";
import type {
  ExperienceLevel,
  InterviewDifficulty,
  InterviewMode,
  InterviewStatus,
  InterviewSummaryFeedback,
  InterviewType,
  QuestionEvaluation,
} from "@/types";

export interface IInterviewQuestion {
  order: number;
  category: string;
  prompt: string;
  expectedTopics: string[];
  userAnswer?: string;
  answerMode?: "voice" | "text";
  durationSeconds?: number;
  answeredAt?: Date;
  evaluation?: QuestionEvaluation;
}

export interface IInterview extends Document {
  userId: mongoose.Types.ObjectId;
  resumeId?: mongoose.Types.ObjectId | null;
  title: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  jobDescription?: string;
  difficulty: InterviewDifficulty;
  type: InterviewType;
  mode: InterviewMode;
  status: InterviewStatus;
  totalQuestions: number;
  questions: IInterviewQuestion[];
  overallScore?: number;
  summaryFeedback?: InterviewSummaryFeedback;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionEvaluationSchema = new Schema<QuestionEvaluation>(
  {
    score: { type: Number, required: true, min: 0, max: 10 },
    rubric: {
      correctness: { type: Number, required: true, min: 0, max: 10 },
      relevance: { type: Number, required: true, min: 0, max: 10 },
      clarity: { type: Number, required: true, min: 0, max: 10 },
      communication: { type: Number, required: true, min: 0, max: 10 },
    },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    suggestedAnswer: { type: String, required: true },
  },
  { _id: false }
);

const InterviewQuestionSchema = new Schema<IInterviewQuestion>(
  {
    order: { type: Number, required: true },
    category: { type: String, required: true },
    prompt: { type: String, required: true },
    expectedTopics: { type: [String], default: [] },
    userAnswer: { type: String },
    answerMode: { type: String, enum: ["voice", "text"] },
    durationSeconds: { type: Number, min: 0 },
    answeredAt: { type: Date },
    evaluation: { type: QuestionEvaluationSchema },
  },
  { _id: false }
);

const InterviewSchema = new Schema<IInterview>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    resumeId: {
      type: Schema.Types.ObjectId,
      ref: "Resume",
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    targetRole: {
      type: String,
      required: true,
      trim: true,
    },
    experienceLevel: {
      type: String,
      enum: ["entry", "mid", "senior", "lead"],
      default: "mid",
    },
    jobDescription: {
      type: String,
      trim: true,
    },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      required: true,
    },
    type: {
      type: String,
      enum: ["technical", "hr", "behavioral", "system-design", "mixed"],
      required: true,
    },
    mode: {
      type: String,
      enum: ["voice", "text", "mixed"],
      required: true,
    },
    status: {
      type: String,
      enum: ["in_progress", "completed"],
      default: "in_progress",
      index: true,
    },
    totalQuestions: {
      type: Number,
      required: true,
      min: 1,
      max: 15,
      default: 5,
    },
    questions: {
      type: [InterviewQuestionSchema],
      default: [],
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
    },
    summaryFeedback: {
      verdict: {
        type: String,
        enum: ["Strong Hire", "Hire", "Borderline", "Needs Practice"],
      },
      executiveSummary: { type: String },
      topStrengths: { type: [String], default: [] },
      areasToImprove: { type: [String], default: [] },
      actionPlan: { type: [String], default: [] },
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

InterviewSchema.index({ userId: 1, createdAt: -1 });

export const Interview: Model<IInterview> =
  mongoose.models.Interview ||
  mongoose.model<IInterview>("Interview", InterviewSchema);
