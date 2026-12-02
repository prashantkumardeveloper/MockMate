import { NextResponse } from "next/server";
import { connectDB, getDbConnectionState } from "@/lib/db";

export async function GET() {
  const hasMongoUri = Boolean(process.env.MONGODB_URI);
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET);

  let dbStatus = "not_configured";

  if (hasMongoUri) {
    try {
      await connectDB();
      dbStatus = getDbConnectionState();
    } catch {
      dbStatus = "error";
    }
  }

  const healthy = !hasMongoUri || dbStatus === "connected";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "mockmate-api",
      timestamp: new Date().toISOString(),
      database: dbStatus,
      config: {
        mongodb: hasMongoUri,
        gemini: hasGeminiKey,
        auth: hasAuthSecret,
      },
    },
    { status: healthy ? 200 : 503 }
  );
}
