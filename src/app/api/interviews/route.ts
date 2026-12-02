import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  generateInterviewQuestionWithGemini,
  getSafeErrorSummary,
} from "@/lib/gemini";
import { serializeInterview } from "@/lib/interview-service";
import { createInterviewSchema } from "@/lib/validators";
import { Interview } from "@/models/Interview";
import { Resume } from "@/models/Resume";
import type { ResumeAnalysis } from "@/types";

function unauthorizedResponse() {
  return NextResponse.json(
    {
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication required." },
    },
    { status: 401 }
  );
}

const typeLabelMap: Record<string, string> = {
  technical: "Technical",
  hr: "HR",
  behavioral: "Behavioral",
  "system-design": "System Design",
  mixed: "Mixed",
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return unauthorizedResponse();
  }

  try {
    await connectDB();

    const interviews = await Interview.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: interviews.map((doc) => serializeInterview(doc)),
    });
  } catch (error) {
    console.error("GET /api/interviews error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERVIEWS_FETCH_FAILED",
          message: "Unable to load interview sessions.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return unauthorizedResponse();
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

  const parsed = createInterviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your interview configuration.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const resumeId = input.resumeId || null;

  if (resumeId && !mongoose.Types.ObjectId.isValid(resumeId)) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_RESUME_ID",
          message: "Selected resume ID is invalid.",
        },
      },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    let resumeAnalysis: ResumeAnalysis | undefined;
    if (resumeId) {
      const resumeDoc = await Resume.findOne({
        _id: resumeId,
        userId: session.user.id,
      }).lean();

      if (!resumeDoc) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "RESUME_NOT_FOUND",
              message: "Selected resume was not found.",
            },
          },
          { status: 404 }
        );
      }
      resumeAnalysis = resumeDoc.analysis;
    }

    const firstQuestion = await generateInterviewQuestionWithGemini({
      targetRole: input.targetRole,
      experienceLevel: input.experienceLevel,
      difficulty: input.difficulty,
      type: input.type,
      questionNumber: 1,
      totalQuestions: input.questionCount,
      resumeAnalysis,
      jobDescription: input.jobDescription,
      previousQuestions: [],
    });

    const title = `${input.targetRole} · ${typeLabelMap[input.type] ?? input.type}`;

    const created = await Interview.create({
      userId: session.user.id,
      resumeId: resumeId ? new mongoose.Types.ObjectId(resumeId) : null,
      title,
      targetRole: input.targetRole,
      experienceLevel: input.experienceLevel,
      jobDescription: input.jobDescription || undefined,
      difficulty: input.difficulty,
      type: input.type,
      mode: input.mode,
      status: "in_progress",
      totalQuestions: input.questionCount,
      questions: [
        {
          order: 1,
          category: firstQuestion.category,
          prompt: firstQuestion.prompt,
          expectedTopics: firstQuestion.expectedTopics,
        },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          interview: serializeInterview(created),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/interviews error:", getSafeErrorSummary(error));
    const message =
      error instanceof Error && error.message.includes("GEMINI_API_KEY")
        ? "AI question generation is not configured. Missing GEMINI_API_KEY."
        : "Failed to generate your first interview question. Please try again.";

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERVIEW_CREATE_FAILED",
          message,
        },
      },
      { status: 500 }
    );
  }
}
