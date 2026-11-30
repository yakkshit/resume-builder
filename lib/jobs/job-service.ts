import { JobPost, JobApplication, CreateJobInput, ApplicationStatus } from "./types";
import { runInstantJdMatch } from "@/lib/classifier/job-detection";

// In-memory backing store for jobs and applications
const jobsStore = new Map<string, JobPost>();
const applicationsStore = new Map<string, JobApplication>();

// Seed initial high-quality jobs
const INITIAL_JOBS: JobPost[] = [
  {
    id: "job-sp-1",
    companyId: "comp-deepmind",
    companyName: "Google DeepMind",
    title: "Staff Autonomous AI Systems Engineer",
    description: "Architect and scale distributed agentic reasoning systems, tool-use evaluation harnesses, and reinforcement learning pipelines. Requirements include Python, PyTorch, Model Context Protocol (MCP), distributed consensus, and Rust.",
    requirements: ["Python", "PyTorch", "MCP", "Distributed Systems", "TypeScript"],
    salary: { min: 220000, max: 320000, currency: "USD" },
    location: "London, UK / Remote",
    remote: true,
    sponsored: true, // Recruiter paid for top placement
    sponsoredUntil: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    applyUrl: "https://careers.google.com",
  },
  {
    id: "job-sp-2",
    companyId: "comp-anthropic",
    companyName: "Anthropic",
    title: "Senior Full-Stack TypeScript & AI Infrastructure Engineer",
    description: "Lead product development for interactive developer platforms and model steering tools. Deep knowledge of Next.js, React, Node.js, WebSockets, and zero-knowledge encryption architectures required.",
    requirements: ["TypeScript", "Next.js", "React", "Node.js", "Encryption", "Tailwind CSS"],
    salary: { min: 195000, max: 275000, currency: "USD" },
    location: "San Francisco, CA / Hybrid",
    remote: true,
    sponsored: true,
    sponsoredUntil: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 25 * 24 * 3600 * 1000).toISOString(),
    applyUrl: "https://anthropic.com/careers",
  },
  {
    id: "job-std-1",
    companyId: "comp-linear",
    companyName: "Linear",
    title: "Senior Product Engineer (Frontend & Desktop)",
    description: "Craft high-performance, keyboard-first issue tracking and project management interfaces with 60fps animations and offline-first SQLite sync.",
    requirements: ["TypeScript", "React", "WebAssembly", "Performance", "CSS"],
    salary: { min: 170000, max: 230000, currency: "USD" },
    location: "San Francisco, CA / Remote",
    remote: true,
    sponsored: false,
    createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString(),
    applyUrl: "https://linear.app/careers",
  },
  {
    id: "job-std-2",
    companyId: "comp-mistral",
    companyName: "Mistral AI",
    title: "Applied AI Research Engineer",
    description: "Deploy fine-tuned and distilled models for high-throughput edge deployment and enterprise on-prem solutions. Requires C++, CUDA, ONNX, and PyTorch.",
    requirements: ["Python", "C++", "CUDA", "ONNX", "PyTorch"],
    salary: { min: 180000, max: 240000, currency: "EUR" },
    location: "Paris, France / Remote",
    remote: true,
    sponsored: false,
    createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 15 * 24 * 3600 * 1000).toISOString(),
    applyUrl: "https://mistral.ai/jobs",
  },
];

// Initialize in-memory seed
for (const job of INITIAL_JOBS) {
  jobsStore.set(job.id, job);
}

export class JobService {
  /**
   * Query active jobs with sponsored pin priority and candidate match scoring
   */
  static async getJobs(options?: {
    query?: string;
    location?: string;
    remote?: boolean;
    candidateResumeText?: string;
  }): Promise<JobPost[]> {
    let list = Array.from(jobsStore.values());

    // 1. Text & location filtering
    if (options?.query && options.query.trim()) {
      const q = options.query.toLowerCase();
      list = list.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.companyName.toLowerCase().includes(q) ||
          j.description.toLowerCase().includes(q) ||
          j.requirements.some((r) => r.toLowerCase().includes(q))
      );
    }

    if (options?.location && options.location.trim()) {
      const loc = options.location.toLowerCase();
      list = list.filter((j) => j.location.toLowerCase().includes(loc));
    }

    if (options?.remote !== undefined) {
      list = list.filter((j) => j.remote === options.remote);
    }

    // 2. Score jobs against candidate resume text (if provided)
    if (options?.candidateResumeText) {
      const scoredList = await Promise.all(
        list.map(async (job) => {
          try {
            const fit = await runInstantJdMatch(job.description, options.candidateResumeText);
            return { ...job, matchScore: fit.matchScore };
          } catch {
            return { ...job, matchScore: 75 };
          }
        })
      );
      list = scoredList;
    }

    // 3. Sort: Active Sponsored Jobs ALWAYS pinned to top, then by matchScore (or date)
    const now = Date.now();
    return list.sort((a, b) => {
      const isASponsored = a.sponsored && a.sponsoredUntil && new Date(a.sponsoredUntil).getTime() > now;
      const isBSponsored = b.sponsored && b.sponsoredUntil && new Date(b.sponsoredUntil).getTime() > now;

      if (isASponsored && !isBSponsored) return -1;
      if (!isASponsored && isBSponsored) return 1;

      // If candidate match score exists, order by highest fit
      if (a.matchScore !== undefined && b.matchScore !== undefined) {
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      }

      // Otherwise order by newest creation
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  /**
   * Recruiter creates a job with optional $29/week sponsored slot
   */
  static async createJob(input: CreateJobInput): Promise<JobPost> {
    const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date();
    const durationWeeks = input.durationWeeks || 1;
    const expiresAt = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();
    const sponsoredUntil = input.sponsored
      ? new Date(now.getTime() + durationWeeks * 7 * 24 * 3600 * 1000).toISOString()
      : undefined;

    const job: JobPost = {
      id,
      companyId: input.companyId || "recruiter_anon",
      companyName: input.companyName,
      title: input.title,
      description: input.description,
      requirements: input.requirements || [],
      salary: input.salary,
      location: input.location,
      remote: Boolean(input.remote),
      sponsored: Boolean(input.sponsored),
      sponsoredUntil,
      createdAt: now.toISOString(),
      expiresAt,
      applyUrl: input.applyUrl,
    };

    jobsStore.set(id, job);
    return job;
  }

  /**
   * Upgrade an existing job to sponsored status
   */
  static async sponsorJob(jobId: string, durationWeeks = 1): Promise<JobPost | null> {
    const job = jobsStore.get(jobId);
    if (!job) return null;

    const now = Date.now();
    const currentSponsoredUntil = job.sponsoredUntil ? new Date(job.sponsoredUntil).getTime() : now;
    const baseTime = currentSponsoredUntil > now ? currentSponsoredUntil : now;
    const newSponsoredUntil = new Date(baseTime + durationWeeks * 7 * 24 * 3600 * 1000).toISOString();

    const updated: JobPost = {
      ...job,
      sponsored: true,
      sponsoredUntil: newSponsoredUntil,
    };

    jobsStore.set(jobId, updated);
    return updated;
  }

  /**
   * Apply to a job with instant match evaluation
   */
  static async applyToJob(params: {
    userId: string;
    jobId: string;
    candidateName?: string;
    candidateEmail?: string;
    resumeData?: any;
    resumeVersion?: string;
  }): Promise<JobApplication> {
    const job = jobsStore.get(params.jobId);
    if (!job) {
      throw new Error(`Job not found: ${params.jobId}`);
    }

    let matchScore = 80;
    try {
      const match = await runInstantJdMatch(job.description, params.resumeData || "");
      matchScore = match.matchScore;
    } catch {
      matchScore = 75;
    }

    const id = `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const application: JobApplication = {
      id,
      userId: params.userId,
      candidateName: params.candidateName || "Candidate",
      candidateEmail: params.candidateEmail,
      jobId: job.id,
      jobTitle: job.title,
      companyName: job.companyName,
      matchScore,
      status: "applied",
      appliedAt: new Date().toISOString(),
      resumeVersion: params.resumeVersion || "1.0",
    };

    applicationsStore.set(id, application);
    return application;
  }

  /**
   * Get applications for a specific user
   */
  static async getUserApplications(userId: string): Promise<JobApplication[]> {
    return Array.from(applicationsStore.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime());
  }

  /**
   * Recruiter gets applicants for their job, sorted by matchScore DESC
   */
  static async getJobApplicants(jobId: string): Promise<JobApplication[]> {
    return Array.from(applicationsStore.values())
      .filter((a) => a.jobId === jobId)
      .sort((a, b) => b.matchScore - a.matchScore);
  }

  /**
   * Advance or change an application's pipeline status
   */
  static async updateApplicationStatus(
    appId: string,
    status: ApplicationStatus,
    notes?: string
  ): Promise<JobApplication | null> {
    const app = applicationsStore.get(appId);
    if (!app) return null;

    const updated: JobApplication = {
      ...app,
      status,
      notes: notes !== undefined ? notes : app.notes,
    };

    applicationsStore.set(appId, updated);
    return updated;
  }

  /**
   * Clear test data helper
   */
  static _reset(): void {
    jobsStore.clear();
    applicationsStore.clear();
    for (const job of INITIAL_JOBS) {
      jobsStore.set(job.id, job);
    }
  }
}
