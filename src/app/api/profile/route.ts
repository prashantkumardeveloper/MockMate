import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { updateProfileSchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function PATCH(request: Request) {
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

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your profile details.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const updated = await User.findByIdAndUpdate(
      session.user.id,
      {
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.targetRole !== undefined
          ? { targetRole: parsed.data.targetRole || undefined }
          : {}),
        ...(parsed.data.experienceLevel
          ? { experienceLevel: parsed.data.experienceLevel }
          : {}),
      },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "User not found." },
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        name: updated.name,
        email: updated.email,
        targetRole: updated.targetRole ?? "",
        experienceLevel: updated.experienceLevel ?? "mid",
      },
    });
  } catch (error) {
    console.error("PATCH /api/profile error:", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "PROFILE_UPDATE_FAILED",
          message: "Unable to update profile settings.",
        },
      },
      { status: 500 }
    );
  }
}
