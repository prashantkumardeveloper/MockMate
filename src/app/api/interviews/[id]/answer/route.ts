import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  evaluateAnswerWithGemini,
  getSafeErrorSummary,
} from "@/lib/gemini";
import { serializeInterview } from "@/lib/interview-service";
import { submitAnswerSchema } from "@/lib/validators";
import { Interview } from "@/models/Interview";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  const parsed = submitAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please provide a valid answer before submitting.",
          details: parsed.error.flatten().fieldErrors,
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

    if (interview.status === "completed") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INTERVIEW_COMPLETED",
            message: "This interview session has already been completed.",
          },
        },
        { status: 400 }
      );
    }

    const question = interview.questions.find(
      (q) => q.order === parsed.data.questionOrder
    );

    if (!question) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "QUESTION_NOT_FOUND",
            message: "Question not found in this interview session.",
          },
        },
        { status: 404 }
      );
    }

    const answerChanged = question.userAnswer !== parsed.data.userAnswer;
    question.userAnswer = parsed.data.userAnswer;
    question.answerMode = parsed.data.answerMode;
    question.durationSeconds = parsed.data.durationSeconds;
    question.answeredAt = new Date();

    if (answerChanged) {
      question.evaluation = undefined;
    }

    await interview.save();

    // Evaluate server-side immediately so final completion stays fast;
    // serializeInterview keeps evaluation hidden until status === "completed".
    if (!question.evaluation) {
      try {
        question.evaluation = await evaluateAnswerWithGemini({
          targetRole: interview.targetRole,
          experienceLevel: interview.experienceLevel ?? "mid",
          difficulty: interview.difficulty,
          type: interview.type,
          category: question.category,
          prompt: question.prompt,
          expectedTopics: question.expectedTopics ?? [],
          userAnswer: parsed.data.userAnswer,
        });
        await interview.save();
      } catch (evalError) {
        // Answer is already persisted; /complete will retry evaluation if needed.
        console.warn(
          "Deferred answer evaluation to completion:",
          getSafeErrorSummary(evalError)
        );
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        interview: serializeInterview(interview),
      },
    });
  } catch (error) {
    console.error(
      "POST /api/interviews/[id]/answer error:",
      getSafeErrorSummary(error)
    );
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "ANSWER_SAVE_FAILED",
          message: "Unable to save your answer right now. Please try again.",
        },
      },
      { status: 500 }
    );
  }
}
