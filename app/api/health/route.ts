import { NextResponse } from "next/server";
import { TinyHRClassifier } from "@/lib/classifier/tiny-hr-classifier";

export const runtime = "nodejs";

const START_TIME = Date.now();

export async function GET() {
  const uptimeSeconds = Math.floor((Date.now() - START_TIME) / 1000);
  const isClassifierReady = TinyHRClassifier.isModelInstalled();

  return NextResponse.json(
    {
      status: "healthy",
      timestamp: new Date().toISOString(),
      version: "2.14.0",
      uptime: uptimeSeconds,
      services: {
        api: "ok",
        classifier: isClassifierReady ? "ready" : "heuristic",
        sync: "operational",
        vault: "zero-knowledge-encrypted",
      },
      environment: process.env.NODE_ENV || "production",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Type": "application/json",
      },
    }
  );
}

export async function HEAD() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
