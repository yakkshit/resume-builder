export interface JobSalary {
  min: number;
  max: number;
  currency: string;
}

export interface JobPost {
  id: string;
  companyId: string;
  companyName: string;
  companyLogo?: string;
  title: string;
  description: string;
  requirements: string[];
  salary: JobSalary;
  location: string;
  remote: boolean;
  sponsored: boolean; // $29/week promoted slot
  sponsoredUntil?: string;
  createdAt: string;
  expiresAt: string;
  applyUrl?: string;
  matchScore?: number; // Dynamic fit score if candidate profile provided
}

export type ApplicationStatus = "applied" | "screening" | "interview" | "offer" | "rejected";

export interface JobApplication {
  id: string;
  userId: string;
  candidateName?: string;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  matchScore: number; // 0 - 100
  status: ApplicationStatus;
  appliedAt: string;
  resumeVersion?: string;
  notes?: string;
}

export interface CreateJobInput {
  companyId: string;
  companyName: string;
  title: string;
  description: string;
  requirements: string[];
  salary: JobSalary;
  location: string;
  remote: boolean;
  sponsored?: boolean;
  durationWeeks?: number;
  applyUrl?: string;
}
