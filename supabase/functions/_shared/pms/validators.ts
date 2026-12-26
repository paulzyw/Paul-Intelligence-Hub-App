const UNSAFE_URL_SCHEME_REGEX = /^\s*(javascript|data|vbscript|file):/i;
const SCRIPT_TAG_REGEX = /<\s*\/?\s*(script|iframe|object|embed|style)\b[^>]*>/gi;
const INLINE_HANDLER_REGEX = /\bon[a-z]+\s*=/gi;

export const isSafeCtaRoute = (route: unknown): boolean => {
  if (route === null || route === undefined) return true;
  const trimmed = String(route).trim();
  // Blank string is explicitly permitted in V1 for pre-Paddle Paid/Elite CTA routes
  if (trimmed === "") return true;
  if (UNSAFE_URL_SCHEME_REGEX.test(trimmed)) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

export const sanitizePlainText = (raw: unknown, maxLength = 4000): string => {
  const str = String(raw ?? "")
    .replace(SCRIPT_TAG_REGEX, "")
    .replace(INLINE_HANDLER_REGEX, "")
    .trim();
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength);
};

export const sanitizeOptionalText = (raw: unknown, maxLength = 4000): string | null => {
  if (raw === null || raw === undefined) return null;
  const clean = sanitizePlainText(raw, maxLength);
  return clean === "" ? null : clean;
};

export const sanitizeContentBody = (
  contentType: string,
  body: unknown
): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (body === null || body === undefined) {
    return { ok: false, error: "content_body is required." };
  }

  if (contentType === "FAQ_LIST") {
    if (!Array.isArray(body)) {
      return { ok: false, error: "FAQ_LIST content_body must be an array of { question, answer } items." };
    }
    const cleaned = [];
    for (const item of body) {
      if (!item || typeof item !== "object") {
        return { ok: false, error: "Each FAQ item must be an object with question and answer." };
      }
      const question = sanitizePlainText((item as any).question, 500);
      const answer = sanitizePlainText((item as any).answer, 4000);
      if (!question || !answer) {
        return { ok: false, error: "Each FAQ item must contain non-empty question and answer." };
      }
      cleaned.push({ question, answer });
    }
    return { ok: true, value: cleaned };
  }

  if (contentType === "TEXT") {
    if (typeof body === "string") {
      const text = sanitizePlainText(body, 8000);
      if (!text) return { ok: false, error: "TEXT content_body cannot be empty." };
      return { ok: true, value: { text } };
    }
    if (typeof body === "object" && !Array.isArray(body)) {
      const text = sanitizePlainText((body as any).text, 8000);
      if (!text) return { ok: false, error: "TEXT content_body.text cannot be empty." };
      return { ok: true, value: { text } };
    }
    return { ok: false, error: "TEXT content_body must be an object with a text field." };
  }

  if (contentType === "JSON") {
    if (typeof body !== "object") {
      return { ok: false, error: "JSON content_body must be a JSON object or array." };
    }
    // Recursively sanitize string leaves cleanly
    const scrub = (val: unknown): unknown => {
      if (typeof val === "string") return sanitizePlainText(val, 8000);
      if (Array.isArray(val)) return val.map(scrub);
      if (val && typeof val === "object") {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          out[k] = scrub(v);
        }
        return out;
      }
      return val;
    };
    return { ok: true, value: scrub(body) };
  }

  return { ok: false, error: `Unsupported content_type "${contentType}".` };
};

export const isValidVersionCode = (raw: unknown): boolean => {
  const code = String(raw ?? "").trim();
  return /^[A-Za-z0-9._-]{2,64}$/.test(code);
};

export const checkOptimisticConcurrency = (params: {
  expectedRevisionNumber?: number | null;
  expectedUpdatedAt?: string | null;
  actualRevisionNumber: number;
  actualUpdatedAt: string;
}): { ok: boolean; error?: string } => {
  if (
    params.expectedRevisionNumber !== undefined &&
    params.expectedRevisionNumber !== null &&
    Number(params.expectedRevisionNumber) !== Number(params.actualRevisionNumber)
  ) {
    return {
      ok: false,
      error: `Concurrent modification detected: expected revision ${params.expectedRevisionNumber}, current revision is ${params.actualRevisionNumber}. Please refresh.`
    };
  }

  if (params.expectedUpdatedAt) {
    const expMs = new Date(params.expectedUpdatedAt).getTime();
    const actMs = new Date(params.actualUpdatedAt).getTime();
    if (Number.isFinite(expMs) && Number.isFinite(actMs) && expMs !== actMs) {
      return {
        ok: false,
        error: "Concurrent modification detected: record timestamp changed since last load. Please refresh."
      };
    }
  }

  return { ok: true };
};
