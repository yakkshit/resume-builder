import { NextResponse, type NextRequest } from "next/server";
import { JobService } from "@/lib/jobs/job-service";
import type { CreateJobInput } from "@/lib/jobs/types";
import { getClientIp, rateLimit, rateLimitResponse, RATE_LIMIT_PRESETS } from "@/lib/security/rate-limiter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("query") || undefined;
    const location = searchParams.get("location") || undefined;
    const remoteParam = searchParams.get("remote");
    const remote = remoteParam !== null ? remoteParam === "true" : undefined;
    const candidateResumeText = searchParams.get("resumeText") || undefined;

    const jobs = await JobService.getJobs({
      query,
      location,
      remote,
      candidateResumeText,
    });

    return NextResponse.json({
      success: true,
      count: jobs.length,
      sponsoredCount: jobs.filter((j) => j.sponsored).length,
      jobs,
    });
  } catch (error: any) {
    console.error("[GET /api/jobs] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch jobs", message: error?.message || String(error) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const isTest = process.env.NODE_ENV === "test";
    const limit = isTest ? 1000 : RATE_LIMIT_PRESETS.jobs.limit;
    const limitCheck = rateLimit(`jobs:${clientIp}`, limit, RATE_LIMIT_PRESETS.jobs.windowMs);
    if (!limitCheck.success) {
      return rateLimitResponse(limitCheck, "Rate limit exceeded for job postings.");
    }

    const body = (await req.json()) as CreateJobInput;

    if (!body?.title || !body?.companyName || !body?.description) {
      return NextResponse.json(
        { error: "Missing required fields: title, companyName, description" },
        { status: 400 }
      );
    }

    const job = await JobService.createJob(body);

    return NextResponse.json(
      {
        success: true,
        message: job.sponsored
          ? "Job posted and promoted to sponsored feed ($29/wk)"
          : "Job posted successfully",
        job,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("[POST /api/jobs] Error:", error);
    return NextResponse.json(
      { error: "Failed to create job", message: error?.message || String(error) },
      { status: 500 }
    );
  }
}
