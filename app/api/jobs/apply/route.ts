import { NextResponse, type NextRequest } from "next/server";
import { JobService } from "@/lib/jobs/job-service";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, jobId, candidateName, candidateEmail, resumeData, resumeVersion } = body || {};

    if (!userId || !jobId) {
      return NextResponse.json(
        { error: "Missing required fields: userId, jobId" },
        { status: 400 }
      );
    }

    const application = await JobService.applyToJob({
      userId,
      jobId,
      candidateName,
      candidateEmail,
      resumeData,
      resumeVersion,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Application submitted successfully",
        application,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("[POST /api/jobs/apply] Error:", error);
    return NextResponse.json(
      { error: "Failed to submit application", message: error?.message || String(error) },
      { status: 500 }
    );
  }
}
