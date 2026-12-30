import mongoose, { type Mongoose } from "mongoose";

interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.mongooseCache ?? {
  conn: null,
  promise: null,
};

if (!globalThis.mongooseCache) {
  globalThis.mongooseCache = cached;
}

export interface SafeDbDiagnostic {
  errorName: string;
  code?: string | number;
  topologyType?: string;
  hint: string;
  message: string;
}

export class DbConfigurationError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DbConfigurationError";
    this.code = code;
  }
}

/**
 * Normalize MONGODB_URI (trim whitespace and accidental surrounding quotes)
 * and validate structure without ever logging credentials.
 */
export function normalizeAndValidateMongoUri(rawUri: string): {
  uri: string;
  protocol: "mongodb+srv" | "mongodb";
  hasDatabaseName: boolean;
  isAtlasHost: boolean;
} {
  let uri = rawUri.trim();
  if (
    (uri.startsWith('"') && uri.endsWith('"')) ||
    (uri.startsWith("'") && uri.endsWith("'"))
  ) {
    uri = uri.slice(1, -1).trim();
  }

  if (
    !uri.startsWith("mongodb+srv://") &&
    !uri.startsWith("mongodb://")
  ) {
    throw new DbConfigurationError(
      "INVALID_URI_SCHEME",
      "MONGODB_URI must start with mongodb+srv:// or mongodb://."
    );
  }

  if (/<username>|<password>|<cluster>/i.test(uri)) {
    throw new DbConfigurationError(
      "PLACEHOLDER_URI",
      "MONGODB_URI still contains placeholder values."
    );
  }

  const schemeEnd = uri.indexOf("://") + 3;
  const pathStart = uri.indexOf("/", schemeEnd);
  const authority =
    pathStart === -1 ? uri.slice(schemeEnd) : uri.slice(schemeEnd, pathStart);

  // If authority contains more than one '@', password likely contains an unencoded '@'
  const atMatches = authority.match(/@/g);
  if (atMatches && atMatches.length > 1) {
    throw new DbConfigurationError(
      "UNENCODED_CREDENTIALS",
      "MONGODB_URI credentials contain an unencoded '@' character. URL-encode special characters in the password."
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(uri);
  } catch {
    throw new DbConfigurationError(
      "MALFORMED_URI",
      "MONGODB_URI is malformed. Check username/password URL encoding and hostname."
    );
  }

  if (!parsedUrl.hostname) {
    throw new DbConfigurationError(
      "MISSING_HOST",
      "MONGODB_URI is missing a valid cluster hostname."
    );
  }

  const dbPath = parsedUrl.pathname.replace(/^\//, "").trim();

  return {
    uri,
    protocol: uri.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb",
    hasDatabaseName: Boolean(dbPath),
    isAtlasHost: parsedUrl.hostname.toLowerCase().endsWith(".mongodb.net"),
  };
}

/**
 * Produce a sanitized diagnostic summary with all credentials and hosts stripped.
 */
export function getSafeDbErrorSummary(error: unknown): SafeDbDiagnostic {
  const errorName = error instanceof Error ? error.name : "UnknownDbError";
  const rawMessage =
    error instanceof Error ? error.message : "Database connection failed.";

  const sanitizedMessage = rawMessage
    .replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, "$1[REDACTED]@")
    .replace(/([?&](?:authSource|password|pass)=)[^&\s]+/gi, "$1[REDACTED]")
    .slice(0, 260);

  const errObj = error as {
    code?: string | number;
    reason?: { type?: string };
  };

  const topologyType = errObj?.reason?.type;

  let hint = "Verify MONGODB_URI and MongoDB Atlas cluster status.";
  if (error instanceof DbConfigurationError) {
    hint = error.message;
  } else if (
    errorName === "MongooseServerSelectionError" ||
    errorName === "MongoServerSelectionError"
  ) {
    hint =
      "Unable to reach MongoDB Atlas servers. Check Atlas Network Access (allow 0.0.0.0/0 for Vercel), ensure the cluster is not paused, and verify hostname/DNS SRV.";
  } else if (/bad auth|authentication failed|auth failed/i.test(rawMessage)) {
    hint =
      "MongoDB authentication failed. Verify database username, rotated password, and URL-encoding of special characters.";
  } else if (/ENOTFOUND|querySrv/i.test(rawMessage)) {
    hint =
      "Cluster hostname DNS lookup failed. Verify the Atlas cluster hostname in MONGODB_URI.";
  }

  return {
    errorName,
    ...(errObj?.code !== undefined ? { code: errObj.code } : {}),
    ...(topologyType ? { topologyType } : {}),
    hint,
    message: sanitizedMessage,
  };
}

/**
 * Connect to MongoDB Atlas using a global cache to avoid exhausting connections
 * across Next.js hot reloads and serverless invocations.
 */
export async function connectDB(): Promise<Mongoose> {
  const rawUri = process.env.MONGODB_URI;
  if (!rawUri || !rawUri.trim()) {
    throw new Error(
      "MONGODB_URI environment variable is missing. Configure it in .env.local or your deployment settings."
    );
  }

  // Reuse active connection only when Mongoose readyState is connected (1)
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (mongoose.connection.readyState !== 1 && mongoose.connection.readyState !== 2) {
    cached.conn = null;
  }

  const parsed = normalizeAndValidateMongoUri(rawUri);

  if (!cached.promise) {
    cached.promise = mongoose.connect(parsed.uri, {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      ...(parsed.hasDatabaseName ? {} : { dbName: "mockmate" }),
    });
  }

  try {
    cached.conn = await cached.promise;
    if (mongoose.connection.readyState !== 1) {
      cached.promise = null;
      cached.conn = null;
      cached.promise = mongoose.connect(parsed.uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        ...(parsed.hasDatabaseName ? {} : { dbName: "mockmate" }),
      });
      cached.conn = await cached.promise;
    }
  } catch (error) {
    cached.promise = null;
    cached.conn = null;
    const summary = getSafeDbErrorSummary(error);
    console.error("[MongoDB] Connection failed", {
      protocol: parsed.protocol,
      isAtlasHost: parsed.isAtlasHost,
      hasDatabaseName: parsed.hasDatabaseName,
      ...summary,
    });
    throw error;
  }

  return cached.conn;
}

/**
 * Return current Mongoose connection state label for health checks.
 */
export function getDbConnectionState(): string {
  const states: Record<number, string> = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return states[mongoose.connection.readyState] ?? "unknown";
}
