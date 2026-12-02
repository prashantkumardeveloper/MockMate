import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { getSafeErrorSummary } from "@/lib/gemini";
import { PdfValidationError } from "@/lib/pdf";
import {
  parseResumeFormData,
  processUploadedResumeFile,
  serializeResume,
} from "@/lib/resume-service";
import { Resume } from "@/models/Resume";

function unauthorizedResponse() {
  return NextResponse.json(
    {
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication required." },
    },
    { status: 401 }
  );
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return unauthorizedResponse();
  }

  try {
    await connectDB();

    const resumes = await Resume.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: resumes.map((doc) => serializeResume(doc)),
    });
  } catch (error) {
    console.error("Failed to fetch resumes:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "RESUME_FETCH_FAILED",
          message: "Unable to load your resumes right now.",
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

  try {
    const { file, replaceResumeId } = await parseResumeFormData(request);

    if (replaceResumeId && !mongoose.Types.ObjectId.isValid(replaceResumeId)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_RESUME_ID",
            message: "Invalid resume identifier for replacement.",
          },
        },
        { status: 400 }
      );
    }

    const processed = await processUploadedResumeFile(file);
    await connectDB();

    if (replaceResumeId) {
      const updated = await Resume.findOneAndUpdate(
        { _id: replaceResumeId, userId: session.user.id },
        {
          fileName: processed.fileName,
          fileSize: processed.fileSize,
          rawText: processed.rawText,
          analysis: processed.analysis,
        },
        { new: true }
      ).lean();

      if (!updated) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "RESUME_NOT_FOUND",
              message: "Resume not found or access denied.",
            },
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          data: {
            resume: serializeResume(updated),
            totalPages: processed.totalPages,
          },
        },
        { status: 200 }
      );
    }

    const created = await Resume.create({
      userId: session.user.id,
      fileName: processed.fileName,
      fileSize: processed.fileSize,
      rawText: processed.rawText,
      analysis: processed.analysis,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          resume: serializeResume(created),
          totalPages: processed.totalPages,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof PdfValidationError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: 400 }
      );
    }

    console.error("Resume upload/analysis error:", getSafeErrorSummary(error));
    const message =
      error instanceof Error && error.message.includes("GEMINI_API_KEY")
        ? "AI resume analysis is not configured. Missing GEMINI_API_KEY."
        : "Failed to parse and analyze your resume. Please try again.";

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "RESUME_PROCESS_FAILED",
          message,
        },
      },
      { status: 500 }
    );
  }
}
