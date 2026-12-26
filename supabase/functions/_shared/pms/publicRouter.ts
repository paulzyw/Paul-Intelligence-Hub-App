import { getPublicPricingPayload } from "./publicPricingService.ts";
import {
  PMS_CORS_HEADERS,
  jsonErr,
  jsonOk,
  type PmsErrorCode,
  type SupabaseAdminLike
} from "./types.ts";

const buildPublicCacheControl = (params: {
  bypassCache: boolean;
  cacheTtlSeconds: number;
  liveSyncEnabled: boolean;
}): string => {
  if (params.bypassCache || params.cacheTtlSeconds <= 0) {
    return "no-store";
  }
  if (params.liveSyncEnabled) {
    // Allow brief CDN edge caching up to min(ttl, 30s) while keeping browser validation fresh so EFME matrix flips propagate rapidly
    const sMaxAge = Math.min(params.cacheTtlSeconds, 30);
    return `public, max-age=0, s-maxage=${sMaxAge}, must-revalidate`;
  }
  const swr = Math.min(params.cacheTtlSeconds * 2, 300);
  return `public, max-age=${params.cacheTtlSeconds}, stale-while-revalidate=${swr}`;
};

export const handlePublicPricingRequest = async (
  req: Request,
  adminSupabase: SupabaseAdminLike
): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: {
        ...PMS_CORS_HEADERS,
        "X-Content-Type-Options": "nosniff"
      }
    });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return jsonErr("PMS_INVALID_INPUT", "Only GET and POST requests are supported.", 405, [], {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
  }

  try {
    let currency: string | null = null;
    let locale: string | null = null;
    let include: string | null = null;
    let bypassCache = false;

    if (req.method === "GET") {
      const url = new URL(req.url);
      currency = url.searchParams.get("currency");
      locale = url.searchParams.get("locale");
      include = url.searchParams.get("include");
      bypassCache = url.searchParams.get("refresh") === "true";
    } else {
      const rawBody = await req.text();
      if (rawBody.trim()) {
        let body: any;
        try {
          body = JSON.parse(rawBody);
        } catch {
          return jsonErr("PMS_INVALID_INPUT", "Malformed JSON request body.", 400, [], {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
          });
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return jsonErr("PMS_INVALID_INPUT", "Request body must be a JSON object.", 400, [], {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
          });
        }
        currency = body.currency ?? null;
        locale = body.locale ?? null;
        include = body.include ?? null;
        bypassCache = Boolean(body.refresh);
      }
    }

    const result = await getPublicPricingPayload(adminSupabase, {
      currency,
      locale,
      include,
      bypass_cache: bypassCache
    });

    if (!result.ok) {
      return jsonErr(
        (result.code as PmsErrorCode) || "PMS_INTERNAL_ERROR",
        result.message,
        result.status,
        result.details || [],
        {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      );
    }

    const meta = result.httpMeta;
    const cacheControl = buildPublicCacheControl({
      bypassCache,
      cacheTtlSeconds: meta?.cacheTtlSeconds ?? 60,
      liveSyncEnabled: meta?.liveSyncEnabled ?? true
    });

    const responseHeaders: Record<string, string> = {
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
      Vary: "Accept-Encoding, Origin"
    };
    if (meta?.etag) {
      responseHeaders.ETag = meta.etag;
    }
    if (meta?.versionCode) {
      responseHeaders["X-PMS-Version"] = meta.versionCode;
    }

    const ifNoneMatch = req.headers.get("if-none-match");
    if (!bypassCache && meta?.etag && ifNoneMatch && ifNoneMatch.trim() === meta.etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...PMS_CORS_HEADERS,
          ...responseHeaders
        }
      });
    }

    return jsonOk(result.data, result.message, 200, responseHeaders);
  } catch (err: any) {
    return jsonErr(
      "PMS_INTERNAL_ERROR",
      err?.message ? "Unable to process public pricing request." : "Unexpected error loading public pricing.",
      500,
      [],
      {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    );
  }
};
