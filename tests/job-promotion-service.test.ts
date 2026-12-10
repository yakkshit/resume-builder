import { describe, it, expect, beforeEach } from "vitest";
import { JobService } from "@/lib/jobs/job-service";
import { GET as jobsGET, POST as jobsPOST } from "@/app/api/jobs/route";
import { POST as applyPOST } from "@/app/api/jobs/apply/route";
import { GET as appsGET, PATCH as appsPATCH } from "@/app/api/jobs/applications/route";
import { NextRequest } from "next/server";

describe("Phase 7: Job Promotion Business Layer & Recruiter Flow", () => {
  beforeEach(() => {
    JobService._reset();
  });

  describe("1. JobService Core Capabilities", () => {
    it("pins sponsored jobs to the top of the feed", async () => {
      const jobs = await JobService.getJobs();
      expect(jobs.length).toBeGreaterThanOrEqual(4);
      // The first two seeded jobs are sponsored
      expect(jobs[0].sponsored).toBe(true);
      expect(jobs[1].sponsored).toBe(true);
    });

    it("creates a recruiter job with optional sponsored pin ($29/wk)", async () => {
      const created = await JobService.createJob({
        companyId: "comp-test-1",
        companyName: "Cedz Innovations",
        title: "Lead AI Engineer",
        description: "Develop high-scale transformer evaluation harnesses with Next.js and PyTorch.",
        requirements: ["Next.js", "PyTorch", "TypeScript"],
        salary: { min: 180000, max: 250000, currency: "USD" },
        location: "Berlin, Germany",
        remote: true,
        sponsored: true,
        durationWeeks: 2,
      });

      expect(created.id).toBeDefined();
      expect(created.sponsored).toBe(true);
      expect(created.sponsoredUntil).toBeDefined();

      // Ensure newly created sponsored job appears at top
      const feed = await JobService.getJobs();
      expect(feed.some((j) => j.id === created.id && j.sponsored)).toBe(true);
    });

    it("scores candidate fit against jobs using local match evaluation", async () => {
      const resume = "Staff engineer experienced in Python, PyTorch, distributed consensus, and MCP systems.";
      const jobs = await JobService.getJobs({ candidateResumeText: resume });

      expect(jobs.length).toBeGreaterThan(0);
      for (const job of jobs) {
        expect(job.matchScore).toBeDefined();
        expect(job.matchScore).toBeGreaterThanOrEqual(0);
        expect(job.matchScore).toBeLessThanOrEqual(100);
      }
    }, 30000);

    it("applies candidate to job and records application with match score", async () => {
      const application = await JobService.applyToJob({
        userId: "candidate-user-123",
        candidateName: "Alex Morgan",
        candidateEmail: "alex@example.com",
        jobId: "job-sp-1",
        resumeData: "Experience in Python, PyTorch, and distributed agent systems",
      });

      expect(application.id).toBeDefined();
      expect(application.status).toBe("applied");
      expect(application.jobTitle).toBe("Staff Autonomous AI Systems Engineer");
      expect(application.matchScore).toBeGreaterThan(0);

      const userApps = await JobService.getUserApplications("candidate-user-123");
      expect(userApps.length).toBe(1);
      expect(userApps[0].id).toBe(application.id);

      const jobApplicants = await JobService.getJobApplicants("job-sp-1");
      expect(jobApplicants.length).toBe(1);
      expect(jobApplicants[0].userId).toBe("candidate-user-123");
    });

    it("allows recruiter to advance candidate status in hiring pipeline", async () => {
      const application = await JobService.applyToJob({
        userId: "candidate-user-advance",
        jobId: "job-sp-1",
      });

      const updated = await JobService.updateApplicationStatus(
        application.id,
        "interview",
        "Top fit from local classifier match"
      );

      expect(updated?.status).toBe("interview");
      expect(updated?.notes).toBe("Top fit from local classifier match");
    });
  });

  describe("2. REST API Endpoints", () => {
    it("handles GET /api/jobs with query filters and sponsored ordering", async () => {
      const req = new NextRequest("http://localhost:3000/api/jobs?remote=true");
      const res = await jobsGET(req);
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.jobs[0].sponsored).toBe(true);
    });

    it("handles POST /api/jobs to post new promoted job", async () => {
      const req = new NextRequest("http://localhost:3000/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: "Acme Corp",
          title: "Senior Product Designer",
          description: "Design Figma systems and responsive mobile components.",
          requirements: ["Figma", "Design Systems"],
          salary: { min: 120000, max: 160000, currency: "USD" },
          location: "Remote",
          remote: true,
          sponsored: true,
        }),
      });

      const res = await jobsPOST(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.job.sponsored).toBe(true);
    });

    it("handles POST /api/jobs/apply and records application", async () => {
      const req = new NextRequest("http://localhost:3000/api/jobs/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: "api-test-candidate",
          jobId: "job-sp-2",
          candidateName: "Jordan Lee",
        }),
      });

      const res = await applyPOST(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.application.jobId).toBe("job-sp-2");
      expect(data.application.status).toBe("applied");
    });

    it("handles GET & PATCH /api/jobs/applications for candidate and recruiter", async () => {
      await JobService.applyToJob({
        userId: "Jordan-candidate",
        jobId: "job-std-1",
      });

      // Candidate retrieves applications
      const getReq = new NextRequest("http://localhost:3000/api/jobs/applications?userId=Jordan-candidate");
      const getRes = await appsGET(getReq);
      expect(getRes.status).toBe(200);
      const getData = await getRes.json();
      expect(getData.applications.length).toBe(1);
      const appId = getData.applications[0].id;

      // Recruiter advances candidate
      const patchReq = new NextRequest("http://localhost:3000/api/jobs/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: appId,
          status: "screening",
        }),
      });
      const patchRes = await appsPATCH(patchReq);
      expect(patchRes.status).toBe(200);
      const patchData = await patchRes.json();
      expect(patchData.application.status).toBe("screening");
    });
  });
});
