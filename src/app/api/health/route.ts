import { NextResponse } from "next/server";
import {
  connectDB,
  getDbConnectionState,
  getSafeDbErrorSummary,
  type SafeDbDiagnostic,
} from "@/lib/db";

export async function GET() {
  const hasMongoUri = Boolean(process.env.MONGODB_URI?.trim());
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET?.trim());

  let dbStatus = "not_configured";
  let dbDiagnostic: Pick<
    SafeDbDiagnostic,
    "errorName" | "topologyType" | "hint"
  > | null = null;

  if (hasMongoUri) {
    try {
      await connectDB();
      dbStatus = getDbConnectionState();
    } catch (error) {
      dbStatus = "error";
      const safe = getSafeDbErrorSummary(error);
      dbDiagnostic = {
        errorName: safe.errorName,
        ...(safe.topologyType ? { topologyType: safe.topologyType } : {}),
        hint: safe.hint,
      };
    }
  }

  const healthy = !hasMongoUri || dbStatus === "connected";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "mockmate-api",
      timestamp: new Date().toISOString(),
      database: dbStatus,
      ...(dbDiagnostic ? { dbDiagnostic } : {}),
      config: {
        mongodb: hasMongoUri,
        gemini: hasGeminiKey,
        auth: hasAuthSecret,
      },
    },
    { status: healthy ? 200 : 503 }
  );
}
