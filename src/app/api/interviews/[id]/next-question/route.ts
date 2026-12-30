import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { generateInterviewQuestionWithGemini } from "@/lib/gemini";
import {
  handleInterviewRouteError,
  serializeInterview,
  serializeInterviewQuestion,
} from "@/lib/interview-service";
import { Interview } from "@/models/Interview";
import { Resume } from "@/models/Resume";
import type { ResumeAnalysis } from "@/types";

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

    if (interview.status === "completed") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INTERVIEW_COMPLETED",
            message: "This interview session is already completed.",
          },
        },
        { status: 400 }
      );
    }

    if (interview.questions.length >= interview.totalQuestions) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "MAX_QUESTIONS_REACHED",
            message: "All planned questions for this session have been generated.",
          },
        },
        { status: 400 }
      );
    }

    let resumeAnalysis: ResumeAnalysis | undefined;
    if (interview.resumeId) {
      const resumeDoc = await Resume.findOne({
        _id: interview.resumeId,
        userId: session.user.id,
      }).lean();
      if (resumeDoc) {
        resumeAnalysis = resumeDoc.analysis;
      }
    }

    const nextOrder = interview.questions.length + 1;
    const generated = await generateInterviewQuestionWithGemini({
      targetRole: interview.targetRole,
      experienceLevel: interview.experienceLevel ?? "mid",
      difficulty: interview.difficulty,
      type: interview.type,
      questionNumber: nextOrder,
      totalQuestions: interview.totalQuestions,
      resumeAnalysis,
      jobDescription: interview.jobDescription,
      previousQuestions: interview.questions.map((q) => ({
        order: q.order,
        category: q.category,
        prompt: q.prompt,
        userAnswer: q.userAnswer,
      })),
    });

    const newQuestion = {
      order: nextOrder,
      category: generated.category,
      prompt: generated.prompt,
      expectedTopics: generated.expectedTopics,
    };

    interview.questions.push(newQuestion);
    await interview.save();

    return NextResponse.json({
      success: true,
      data: {
        question: serializeInterviewQuestion(newQuestion, false),
        interview: serializeInterview(interview),
      },
    });
  } catch (error) {
    return handleInterviewRouteError(
      error,
      "POST /api/interviews/[id]/next-question",
      "NEXT_QUESTION_FAILED",
      "Failed to generate the next interview question. Please try again."
    );
  }
}
