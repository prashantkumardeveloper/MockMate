import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeInterview } from "@/lib/interview-service";
import { Interview } from "@/models/Interview";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function validateAccessAndId(
  userId: string | undefined,
  id: string
): NextResponse | null {
  if (!userId) {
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
        error: {
          code: "INVALID_ID",
          message: "Invalid interview identifier.",
        },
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

    const interview = await Interview.findOne({
      _id: id,
      userId: session!.user.id,
    }).lean();

    if (!interview) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Interview session not found." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: serializeInterview(interview),
    });
  } catch (error) {
    console.error("GET /api/interviews/[id] error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "FETCH_FAILED",
          message: "Unable to load interview session.",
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

    const deleted = await Interview.findOneAndDelete({
      _id: id,
      userId: session!.user.id,
    }).lean();

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Interview session not found." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    console.error("DELETE /api/interviews/[id] error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DELETE_FAILED",
          message: "Unable to delete interview session.",
        },
      },
      { status: 500 }
    );
  }
}
