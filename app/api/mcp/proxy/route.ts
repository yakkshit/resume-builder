import { NextRequest, NextResponse } from "next/server";

export const runtime = 'nodejs';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, x-user-id",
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

    return jsonWithCors(data);
  } catch (err: any) {
    console.error("MCP Proxy error:", err);
    return jsonWithCors(
      { error: { message: err.message || "Failed to proxy request to MCP server" } },
      { status: 500 }
    );
  }
}
