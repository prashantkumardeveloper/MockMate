import { NextResponse } from "next/server";
import { DbConfigurationError, getSafeDbErrorSummary } from "@/lib/db";
import {
  analyzeResumeWithGemini,
  GeminiRequestError,
  getSafeErrorSummary,
} from "@/lib/gemini";
import {
  extractTextFromPdfBuffer,
  PdfValidationError,
  sanitizePdfFileName,
  validatePdfMetadata,
} from "@/lib/pdf";
import type { ResumeAnalysis, SerializedResume } from "@/types";

export interface ProcessedResumePayload {
  fileName: string;
  fileSize: number;
  rawText: string;
  analysis: ResumeAnalysis;
  totalPages: number;
}

/**
 * Validate, extract text in-memory, and analyze an uploaded PDF resume.
 * Original binary buffers are never persisted to disk or database.
 */
export async function processUploadedResumeFile(
  file: File
): Promise<ProcessedResumePayload> {
  validatePdfMetadata({
    name: file.name,
    type: file.type,
    size: file.size,
  });

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { text, totalPages } = await extractTextFromPdfBuffer(buffer);
  const analysis = await analyzeResumeWithGemini(text);

  return {
    fileName: sanitizePdfFileName(file.name),
    fileSize: file.size,
    rawText: text,
    analysis,
    totalPages,
  };
}

/**
 * Extract and validate a PDF File entry from multipart form data.
 */
export async function parseResumeFormData(request: Request): Promise<{
  file: File;
  replaceResumeId?: string;
}> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new PdfValidationError(
      "INVALID_MULTIPART",
      "Request must be multipart/form-data containing a PDF file."
    );
  }

  const entry = formData.get("file");
  if (!entry || !(entry instanceof File)) {
    throw new PdfValidationError(
      "MISSING_FILE",
      "Please attach a PDF resume file."
    );
  }

  const replaceEntry = formData.get("replaceResumeId");
  const replaceResumeId =
    typeof replaceEntry === "string" && replaceEntry.trim()
      ? replaceEntry.trim()
      : undefined;

  return { file: entry, replaceResumeId };
}

/**
 * Serialize a MongoDB Resume document into a safe client DTO.
 */
export function serializeResume(doc: {
  _id: { toString(): string };
  fileName: string;
  fileSize: number;
  rawText: string;
  analysis: ResumeAnalysis;
  createdAt: Date;
  updatedAt: Date;
}): SerializedResume {
  const cleanPreview = doc.rawText.slice(0, 600);
  return {
    id: doc._id.toString(),
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    rawTextPreview:
      doc.rawText.length > 600 ? `${cleanPreview}...` : cleanPreview,
    rawTextLength: doc.rawText.length,
    analysis: doc.analysis,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

/**
 * Map PDF, Gemini AI, and MongoDB errors into safe, actionable HTTP responses.
 */
export function handleResumeRouteError(
  error: unknown,
  logContext: string
): NextResponse {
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

  if (error instanceof GeminiRequestError) {
    console.error(`${logContext} Gemini error:`, getSafeErrorSummary(error));
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.status }
    );
  }

  const dbSafe = getSafeDbErrorSummary(error);
  if (
    error instanceof DbConfigurationError ||
    dbSafe.errorName === "MongooseServerSelectionError" ||
    dbSafe.errorName === "MongoServerSelectionError"
  ) {
    console.error(`${logContext} DB error:`, dbSafe);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DB_UNAVAILABLE",
          message:
            "Database is temporarily unavailable while saving your resume. Please try again.",
        },
      },
      { status: 503 }
    );
  }

  console.error(`${logContext}:`, getSafeErrorSummary(error));
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "RESUME_PROCESS_FAILED",
        message: "Failed to parse and analyze your resume. Please try again.",
      },
    },
    { status: 500 }
  );
}
