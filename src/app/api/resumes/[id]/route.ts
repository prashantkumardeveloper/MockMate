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
import { Interview } from "@/models/Interview";
import { Resume } from "@/models/Resume";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function validateAccessAndId(
  sessionUserId: string | undefined,
  id: string
): NextResponse | null {
  if (!sessionUserId) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required." },
      },
      { status: 401 }
    );
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "INVALID_ID", message: "Invalid resume identifier." },
      },
      { status: 400 }
    );
  }

  return null;
}

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  const { id } = await context.params;
  const guardError = validateAccessAndId(session?.user?.id, id);
  if (guardError) return guardError;

  try {
    await connectDB();
    const resume = await Resume.findOne({
      _id: id,
      userId: session!.user.id,
    }).lean();

    if (!resume) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Resume not found." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: serializeResume(resume),
    });
  } catch (error) {
    console.error("GET /api/resumes/[id] error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "FETCH_FAILED",
          message: "Unable to load resume details.",
        },
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const session = await auth();
  const { id } = await context.params;
  const guardError = validateAccessAndId(session?.user?.id, id);
  if (guardError) return guardError;

  try {
    const { file } = await parseResumeFormData(request);
    await connectDB();

    const existing = await Resume.findOne({
      _id: id,
      userId: session!.user.id,
    }).lean();

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Resume not found." },
        },
        { status: 404 }
      );
    }

    const processed = await processUploadedResumeFile(file);

    const updated = await Resume.findOneAndUpdate(
      { _id: id, userId: session!.user.id },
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
          error: { code: "NOT_FOUND", message: "Resume not found." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        resume: serializeResume(updated),
        totalPages: processed.totalPages,
      },
    });
  } catch (error) {
    if (error instanceof PdfValidationError) {
      return NextResponse.json(
        {
          success: false,
          error: { code: error.code, message: error.message },
        },
        { status: 400 }
      );
    }

    console.error("PUT /api/resumes/[id] error:", getSafeErrorSummary(error));
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "REPLACE_FAILED",
          message: "Unable to replace and re-analyze this resume.",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  const { id } = await context.params;
  const guardError = validateAccessAndId(session?.user?.id, id);
  if (guardError) return guardError;

  try {
    await connectDB();

    const deleted = await Resume.findOneAndDelete({
      _id: id,
      userId: session!.user.id,
    }).lean();

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Resume not found." },
        },
        { status: 404 }
      );
    }

    // Preserve interview history while clearing dangling reference
    await Interview.updateMany(
      { userId: session!.user.id, resumeId: deleted._id },
      { $set: { resumeId: null } }
    );

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    console.error("DELETE /api/resumes/[id] error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DELETE_FAILED",
          message: "Unable to delete this resume.",
        },
      },
      { status: 500 }
    );
  }
}
