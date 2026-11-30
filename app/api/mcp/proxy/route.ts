import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimit, rateLimitResponse, RATE_LIMIT_PRESETS } from "@/lib/security/rate-limiter";

export const runtime = 'nodejs';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, x-user-id",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset",
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}

function jsonWithCors(data: any, init?: { status?: number; headers?: Record<string, string> }): NextResponse {
  const status = init?.status ?? 200;
  const mergedHeaders = {
    ...corsHeaders,
    ...(init?.headers || {}),
  };
  return NextResponse.json(data, { status, headers: mergedHeaders });
}

export async function POST(req: NextRequest) {
  try {
    // 1. Rate limiting check
    const clientIp = getClientIp(req);
    const limitCheck = rateLimit(
      `mcp-proxy:${clientIp}`,
      RATE_LIMIT_PRESETS.mcpProxy.limit,
      RATE_LIMIT_PRESETS.mcpProxy.windowMs
    );

    if (!limitCheck.success) {
      const resp = rateLimitResponse(limitCheck, "MCP Proxy rate limit exceeded");
      Object.entries(corsHeaders).forEach(([k, v]) => resp.headers.set(k, v));
      return resp;
    }

    const body = await req.json().catch(() => ({}));
    const { url, headers: customHeaders, payload } = body;

    if (!url) {
      return jsonWithCors(
        { error: { message: "Missing target URL for MCP proxy" } },
        { status: 400 }
      );
    }

    // Construct headers for the external request
    const fetchHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      ...(customHeaders || {}),
    };

    // Forward the JSON-RPC payload to the external MCP server
    const response = await fetch(url, {
      method: "POST",
      headers: fetchHeaders,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let errText = await response.text().catch(() => "");
      return jsonWithCors(
        { error: { message: `MCP server returned ${response.status}: ${errText}` } },
        { status: response.status }
      );
    }

    // Attempt to parse response as JSON
    const data = await response.json().catch(() => null);
    if (!data) {
      return jsonWithCors(
        { error: { message: "Invalid JSON response from MCP server" } },
        { status: 500 }
      );
    }

    const res = jsonWithCors(data);
    res.headers.set("X-RateLimit-Limit", String(limitCheck.limit));
    res.headers.set("X-RateLimit-Remaining", String(limitCheck.remaining));
    res.headers.set("X-RateLimit-Reset", String(Math.ceil(limitCheck.resetTime / 1000)));
    return res;
  } catch (err: any) {
    console.error("MCP Proxy error:", err);
    return jsonWithCors(
      { error: { message: err.message || "Failed to proxy request to MCP server" } },
      { status: 500 }
    );
  }
}
