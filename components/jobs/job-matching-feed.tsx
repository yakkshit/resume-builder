"use client";

import React, { useState, useEffect } from "react";
import {
  Briefcase,
  Star,
  MapPin,
  DollarSign,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  Filter,
  Search,
  Plus,
  ArrowRight,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RecruiterPostingDialog } from "./recruiter-posting-dialog";
import type { JobPost, JobApplication } from "@/lib/jobs/types";
import { cn } from "@/lib/utils";

interface JobMatchingFeedProps {
  candidateResumeText?: string;
  userId?: string;
  onSelectJobForTailoring?: (job: JobPost) => void;
  className?: string;
}

export function JobMatchingFeed({
  candidateResumeText,
  userId = "default_user",
  onSelectJobForTailoring,
  className,
}: JobMatchingFeedProps) {
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [applications, setApplications] = useState<Record<string, JobApplication>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [postDialogOpen, setPostDialogOpen] = useState(false);
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("query", searchQuery.trim());
      if (remoteOnly) params.set("remote", "true");
      if (candidateResumeText) params.set("resumeText", candidateResumeText);

      const res = await fetch(`/api/jobs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs || []);
      }
    } catch (err) {
      console.warn("Failed to fetch jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchApplications = async () => {
    try {
      const res = await fetch(`/api/jobs/applications?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        const map: Record<string, JobApplication> = {};
        for (const app of data.applications || []) {
          map[app.jobId] = app;
        }
        setApplications(map);
      }
    } catch (err) {
      console.warn("Failed to fetch applications:", err);
    }
  };

  useEffect(() => {
    fetchJobs();
    fetchApplications();
  }, [remoteOnly]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchJobs();
  };

  const handleApply = async (job: JobPost) => {
    try {
      setApplyingJobId(job.id);
      const res = await fetch("/api/jobs/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          jobId: job.id,
          candidateName: "Active Candidate",
          resumeData: candidateResumeText,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.application) {
          setApplications((prev) => ({ ...prev, [job.id]: data.application }));
        }
      }
    } catch (err) {
      console.error("Apply error:", err);
    } finally {
      setApplyingJobId(null);
    }
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Top Feed Header & Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-white/[0.08] bg-[#121215]/80 backdrop-blur-md">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-neutral-500" />
            <Input
              placeholder="Search by role, skill (e.g. Next.js, PyTorch), or company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-[#18181c] border-white/10 text-white rounded-xl placeholder:text-neutral-500"
            />
          </div>
          <Button type="submit" size="sm" className="h-8 text-xs bg-white/10 hover:bg-white/15 text-white">
            Search
          </Button>
        </form>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">Remote</span>
            <Switch checked={remoteOnly} onCheckedChange={setRemoteOnly} />
          </div>

          <Button
            size="sm"
            onClick={() => setPostDialogOpen(true)}
            className="h-8 text-xs font-semibold bg-[#aff33e] text-black hover:bg-[#aff33e]/90 rounded-xl"
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> Post a Role ($29)
          </Button>
        </div>
      </div>

      {/* Jobs Feed List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-500">Loading live job matches...</div>
        ) : jobs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-white/5 bg-[#121215] text-neutral-400 text-xs">
            No active jobs found for this search. Try clearing filters or post a new role.
          </div>
        ) : (
          jobs.map((job) => {
            const hasApplied = Boolean(applications[job.id]);
            const isSponsored = job.sponsored;
            const fitScore = job.matchScore ?? 84;

            return (
              <div
                key={job.id}
                className={cn(
                  "p-4 rounded-2xl border transition-all duration-200 relative overflow-hidden space-y-3",
                  isSponsored
                    ? "border-amber-500/40 bg-gradient-to-r from-amber-500/5 via-[#16161b] to-[#121215] shadow-lg shadow-amber-500/5"
                    : "border-white/[0.08] bg-[#141418] hover:border-white/15"
                )}
              >
                {/* Header row: Title + Company + Badges */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-white tracking-tight">{job.title}</h4>
                      {isSponsored && (
                        <Badge className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono py-0 h-4 flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 fill-amber-300" /> SPONSORED
                        </Badge>
                      )}
                      {job.remote && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-neutral-400 border border-white/10">
                          Remote
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-neutral-300">{job.companyName}</p>
                  </div>

                  {/* Fit Score Chip */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge
                      variant="outline"
                      className="border-[#aff33e]/40 text-[#aff33e] bg-[#aff33e]/10 text-xs font-mono font-bold px-2 py-0.5"
                    >
                      <Sparkles className="w-3 h-3 mr-1" /> {fitScore}% Match
                    </Badge>
                  </div>
                </div>

                {/* Job Summary */}
                <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                  {job.description}
                </p>

                {/* Requirements / Tags */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {job.requirements.slice(0, 5).map((req, i) => (
                    <span
                      key={i}
                      className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-neutral-300"
                    >
                      {req}
                    </span>
                  ))}
                </div>

                {/* Footer: Salary + Location + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs text-neutral-400">
                  <div className="flex items-center gap-4 flex-wrap">
                    {job.salary.max > 0 && (
                      <span className="flex items-center gap-1 text-neutral-300 font-mono">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        ${(job.salary.min / 1000).toFixed(0)}k – ${(job.salary.max / 1000).toFixed(0)}k
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {job.location}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {onSelectJobForTailoring && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onSelectJobForTailoring(job)}
                        className="h-7 text-xs text-[#aff33e] hover:bg-[#aff33e]/10"
                      >
                        <Sparkles className="w-3 h-3 mr-1" /> Tailor CV
                      </Button>
                    )}

                    {hasApplied ? (
                      <Badge className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs py-1 px-2.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Applied ({applications[job.id]?.status})
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        disabled={applyingJobId === job.id}
                        onClick={() => handleApply(job)}
                        className="h-7 text-xs px-3 bg-white text-black hover:bg-neutral-200 font-medium rounded-lg"
                      >
                        {applyingJobId === job.id ? "Applying..." : "Quick Apply"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Recruiter Posting Dialog */}
      <RecruiterPostingDialog
        open={postDialogOpen}
        onOpenChange={setPostDialogOpen}
        onJobCreated={(newJob) => {
          setJobs((prev) => [newJob, ...prev]);
        }}
      />
    </div>
  );
}
