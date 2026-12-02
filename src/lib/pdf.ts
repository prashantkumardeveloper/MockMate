import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (fits within Vercel 4.5 MB body limit)
export const MAX_EXTRACTED_TEXT_CHARS = 25000;
const MIN_EXTRACTED_TEXT_CHARS = 40;

export class PdfValidationError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "PdfValidationError";
    this.code = code;
  }
}

/**
 * Sanitize uploaded filenames so only safe basename characters are stored.
 */
export function sanitizePdfFileName(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "resume.pdf";
  const cleaned = baseName
    .replace(/[^\w.\-() ]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return "resume.pdf";
  }

  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

/**
 * Validate uploaded File metadata before reading bytes into memory.
 */
export function validatePdfMetadata(file: {
  name: string;
  type: string;
  size: number;
}): void {
  const lowerName = file.name.toLowerCase();
  const hasPdfExtension = lowerName.endsWith(".pdf");
  const hasPdfMime =
    file.type === "application/pdf" || file.type === "application/x-pdf";

  if (!hasPdfExtension && !hasPdfMime) {
    throw new PdfValidationError(
      "INVALID_FILE_TYPE",
      "Only PDF files (.pdf) are supported."
    );
  }

  if (file.type && !hasPdfMime && !hasPdfExtension) {
    throw new PdfValidationError(
      "INVALID_FILE_TYPE",
      "Uploaded file must be a valid PDF document."
    );
  }

  if (file.size <= 0) {
    throw new PdfValidationError(
      "EMPTY_FILE",
      "The selected PDF file is empty."
    );
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new PdfValidationError(
      "FILE_TOO_LARGE",
      "PDF file size must be 4 MB or less."
    );
  }
}

/**
 * Verify PDF magic bytes and extract normalized text in-memory without writing to disk.
 */
export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<{
  text: string;
  totalPages: number;
}> {
  if (buffer.byteLength <= 0) {
    throw new PdfValidationError(
      "EMPTY_FILE",
      "The uploaded PDF file is empty."
    );
  }

  if (buffer.byteLength > MAX_PDF_SIZE_BYTES) {
    throw new PdfValidationError(
      "FILE_TOO_LARGE",
      "PDF file size must be 4 MB or less."
    );
  }

  const header = buffer.subarray(0, 5).toString("ascii");
  if (header !== "%PDF-") {
    throw new PdfValidationError(
      "INVALID_PDF_SIGNATURE",
      "Invalid PDF file content. Please upload a genuine PDF document."
    );
  }

  let totalPages = 0;
  let extracted = "";

  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(pdf, { mergePages: true });
    totalPages = result.totalPages;
    extracted = typeof result.text === "string" ? result.text : "";
  } catch {
    throw new PdfValidationError(
      "PDF_PARSE_ERROR",
      "Could not read this PDF. Make sure it is not password-protected or corrupted."
    );
  }

  const normalized = extracted
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (normalized.length < MIN_EXTRACTED_TEXT_CHARS) {
    throw new PdfValidationError(
      "NO_TEXT_CONTENT",
      "No readable text was found in this PDF. Please upload a text-based PDF rather than a scanned image."
    );
  }

  return {
    text: normalized.slice(0, MAX_EXTRACTED_TEXT_CHARS),
    totalPages,
  };
}
