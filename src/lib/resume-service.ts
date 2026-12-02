import { analyzeResumeWithGemini } from "@/lib/gemini";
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
