import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB, getSafeDbErrorSummary } from "@/lib/db";
import { registerSchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function POST(request: Request) {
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

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your registration details.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    const existingUser = await User.findOne({ email: parsed.data.email }).lean();
    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "EMAIL_EXISTS",
            message: "An account with this email already exists.",
          },
        },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const createdUser = await User.create({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      provider: "credentials",
      targetRole: parsed.data.targetRole || undefined,
      experienceLevel: parsed.data.experienceLevel ?? "mid",
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: createdUser._id.toString(),
          name: createdUser.name,
          email: createdUser.email,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const safe = getSafeDbErrorSummary(error);
    console.error("Registration error:", safe);
    const isConnectionIssue =
      safe.errorName === "MongooseServerSelectionError" ||
      safe.errorName === "MongoServerSelectionError" ||
      safe.errorName === "DbConfigurationError";

    return NextResponse.json(
      {
        success: false,
        error: {
          code: isConnectionIssue ? "DB_UNAVAILABLE" : "REGISTRATION_FAILED",
          message:
            "Unable to create your account right now. Verify database configuration and try again.",
        },
      },
      { status: isConnectionIssue ? 503 : 500 }
    );
  }
}
