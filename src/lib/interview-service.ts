import { NextResponse } from "next/server";
import { DbConfigurationError, getSafeDbErrorSummary } from "@/lib/db";
import { GeminiRequestError, getSafeErrorSummary } from "@/lib/gemini";
import type { IInterview, IInterviewQuestion } from "@/models/Interview";
import type {
  ClientInterviewQuestion,
  SerializedInterview,
} from "@/types";

export function serializeInterviewQuestion(
  q: IInterviewQuestion,
  includeEvaluation: boolean
): ClientInterviewQuestion {
  return {
    order: q.order,
    category: q.category,
    prompt: q.prompt,
    userAnswer: q.userAnswer,
    answerMode: q.answerMode,
    durationSeconds: q.durationSeconds,
    answeredAt: q.answeredAt ? new Date(q.answeredAt).toISOString() : undefined,
    // Keep individual evaluations hidden until the interview is completed
    evaluation: includeEvaluation ? q.evaluation : undefined,
  };
}

export type InterviewDocumentLike = Pick<
  IInterview,
  | "_id"
  | "resumeId"
  | "title"
  | "targetRole"
  | "experienceLevel"
  | "jobDescription"
  | "difficulty"
  | "type"
  | "mode"
  | "status"
  | "totalQuestions"
  | "questions"
  | "overallScore"
  | "summaryFeedback"
  | "startedAt"
  | "completedAt"
  | "createdAt"
>;

/**
 * Serialize an Interview document safely for client consumption, hiding scores
 * and per-question evaluations while the session is still in progress.
 */
export function serializeInterview(
  doc: InterviewDocumentLike
): SerializedInterview {
  const isCompleted = doc.status === "completed";

  return {
    id: doc._id.toString(),
    resumeId: doc.resumeId ? doc.resumeId.toString() : null,
    title: doc.title,
    targetRole: doc.targetRole,
    experienceLevel: doc.experienceLevel ?? "mid",
    jobDescription: doc.jobDescription,
    difficulty: doc.difficulty,
    type: doc.type,
    mode: doc.mode,
    status: doc.status,
    totalQuestions: doc.totalQuestions ?? doc.questions.length,
    questions: doc.questions.map((q) =>
      serializeInterviewQuestion(q, isCompleted)
    ),
    overallScore: isCompleted ? doc.overallScore : undefined,
    summaryFeedback: isCompleted ? doc.summaryFeedback : undefined,
    startedAt: new Date(doc.startedAt).toISOString(),
    completedAt: doc.completedAt
      ? new Date(doc.completedAt).toISOString()
      : undefined,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

/**
 * Map Gemini AI and MongoDB errors into safe, actionable HTTP responses for interview routes.
 */
export function handleInterviewRouteError(
  error: unknown,
  logContext: string,
  fallbackCode: string,
  fallbackMessage: string
): NextResponse {
  if (error instanceof GeminiRequestError) {
    console.error(`${logContext} Gemini error:`, getSafeErrorSummary(error));
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.status }
    );
  }

  const dbSafe = getSafeDbErrorSummary(error);
  if (
    error instanceof DbConfigurationError ||
    dbSafe.errorName === "MongooseServerSelectionError" ||
    dbSafe.errorName === "MongoServerSelectionError"
  ) {
    console.error(`${logContext} DB error:`, dbSafe);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DB_UNAVAILABLE",
          message:
            "Database is temporarily unavailable. Please try again in a moment.",
        },
      },
      { status: 503 }
    );
  }

  console.error(`${logContext}:`, getSafeErrorSummary(error));
  return NextResponse.json(
    {
      success: false,
      error: {
        code: fallbackCode,
        message: fallbackMessage,
      },
    },
    { status: 500 }
  );
}
