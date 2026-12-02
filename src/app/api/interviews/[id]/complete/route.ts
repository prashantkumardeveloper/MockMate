import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  evaluateAnswerWithGemini,
  generateInterviewReportWithGemini,
  getSafeErrorSummary,
} from "@/lib/gemini";
import { serializeInterview } from "@/lib/interview-service";
import { Interview } from "@/models/Interview";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required." },
      },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_ID",
          message: "Invalid interview identifier.",
        },
      },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const interview = await Interview.findOne({
      _id: id,
      userId: session.user.id,
    });

    if (!interview) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Interview session not found." },
        },
        { status: 404 }
      );
    }

    if (
      interview.status === "completed" &&
      typeof interview.overallScore === "number" &&
      interview.summaryFeedback?.executiveSummary
    ) {
      return NextResponse.json({
        success: true,
        data: {
          interview: serializeInterview(interview),
        },
      });
    }

    const answeredQuestions = interview.questions.filter((q) =>
      Boolean(q.userAnswer && q.userAnswer.trim().length > 0)
    );

    if (answeredQuestions.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NO_ANSWERS_SUBMITTED",
            message: "Submit at least one answer before completing the interview.",
          },
        },
        { status: 400 }
      );
    }

    // Evaluate any answered questions that haven't been evaluated yet
    const missingEvaluations = answeredQuestions.filter((q) => !q.evaluation);
    if (missingEvaluations.length > 0) {
      const results = await Promise.all(
        missingEvaluations.map((q) =>
          evaluateAnswerWithGemini({
            targetRole: interview.targetRole,
            experienceLevel: interview.experienceLevel ?? "mid",
            difficulty: interview.difficulty,
            type: interview.type,
            category: q.category,
            prompt: q.prompt,
            expectedTopics: q.expectedTopics ?? [],
            userAnswer: q.userAnswer!,
          })
        )
      );

      missingEvaluations.forEach((q, idx) => {
        q.evaluation = results[idx];
      });
    }

    // Compute overall interview score (0-100) from per-question /10 scores
    const totalScoreOutOfTen = answeredQuestions.reduce(
      (sum, q) => sum + (q.evaluation?.score ?? 0),
      0
    );
    const overallScore = Math.round(
      (totalScoreOutOfTen / answeredQuestions.length) * 10
    );

    const summaryFeedback = await generateInterviewReportWithGemini({
      targetRole: interview.targetRole,
      experienceLevel: interview.experienceLevel ?? "mid",
      difficulty: interview.difficulty,
      type: interview.type,
      overallScore,
      questions: interview.questions.map((q) => ({
        order: q.order,
        category: q.category,
        prompt: q.prompt,
        userAnswer: q.userAnswer,
        evaluation: q.evaluation,
      })),
    });

    interview.overallScore = overallScore;
    interview.summaryFeedback = summaryFeedback;
    interview.status = "completed";
    interview.completedAt = interview.completedAt ?? new Date();

    await interview.save();

    return NextResponse.json({
      success: true,
      data: {
        interview: serializeInterview(interview),
      },
    });
  } catch (error) {
    console.error(
      "POST /api/interviews/[id]/complete error:",
      getSafeErrorSummary(error)
    );
    const message =
      error instanceof Error && error.message.includes("GEMINI_API_KEY")
        ? "AI evaluation is not configured. Missing GEMINI_API_KEY."
        : "Failed to evaluate answers and generate your performance report. Please try again.";

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "COMPLETE_FAILED",
          message,
        },
      },
      { status: 500 }
    );
  }
}
