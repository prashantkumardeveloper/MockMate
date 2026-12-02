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
